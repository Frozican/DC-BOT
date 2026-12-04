import express from "express";
import helmet from "helmet";
import crypto from "node:crypto";
import { getGuildConfig, saveGuildConfig } from "./store.js";

const app = express();
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "32kb" }));
const API_BASE_URL = (process.env.API_BASE_URL || "").replace(/\/$/, "");
const DASHBOARD_ORIGIN = (process.env.DASHBOARD_ORIGIN || "https://frozican.github.io").replace(/\/$/, "");
const COOKIE_NAME = "dc_session";
const STATE_COOKIE = "dc_oauth_state";
let getBotGuildIds = () => new Set();
export function setBotGuildProvider(provider) { getBotGuildIds = provider; }

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin === DASHBOARD_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET,PUT,POST,OPTIONS");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
function secretKey() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters.");
  return crypto.createHash("sha256").update(process.env.SESSION_SECRET).digest();
}
function seal(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}
function unseal(value) {
  try {
    const data = Buffer.from(value, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", secretKey(), data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(12, 28));
    const decrypted = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
    const session = JSON.parse(decrypted.toString("utf8"));
    return session.expiresAt > Date.now() ? session : null;
  } catch { return null; }
}
function readCookie(req, name) {
  const item = (req.headers.cookie || "").split(";").map(part => part.trim()).find(part => part.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}
function setCookie(res, name, value, maxAge) {
  res.append("Set-Cookie", `${name}=${encodeURIComponent(value)}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${maxAge}`);
}
function clearCookie(res, name) {
  res.append("Set-Cookie", `${name}=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0`);
}
async function discordRequest(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error_description || body.message || "Discord API request failed.");
  return body;
}
function requireSession(req, res, next) {
  const session = unseal(readCookie(req, COOKIE_NAME));
  if (!session) return res.status(401).json({ error: "Please sign in with Discord." });
  req.session = session;
  next();
}
function canManageGuild(guild) {
  const permissions = BigInt(guild.permissions || "0");
  return (permissions & 0x8n) === 0x8n || (permissions & 0x20n) === 0x20n;
}
app.get("/api/health", (_req, res) => res.json({ ok: true, service: "DC-BOT API" }));
app.get("/api/auth/login", (_req, res) => {
  const state = crypto.randomBytes(24).toString("hex");
  setCookie(res, STATE_COOKIE, state, 600);
  const params = new URLSearchParams({ client_id: process.env.DISCORD_CLIENT_ID || "", redirect_uri: `${API_BASE_URL}/api/auth/callback`, response_type: "code", scope: "identify guilds" });
  res.redirect(`https://discord.com/oauth2/authorize?${params}&state=${state}`);
});
app.get("/api/auth/callback", async (req, res) => {
  try {
    const expectedState = readCookie(req, STATE_COOKIE);
    clearCookie(res, STATE_COOKIE);
    if (!req.query.code || !expectedState || req.query.state !== expectedState) return res.redirect(`${DASHBOARD_ORIGIN}/DC-BOT/?auth=failed`);
    const form = new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID || "", client_secret: process.env.DISCORD_CLIENT_SECRET || "",
      grant_type: "authorization_code", code: String(req.query.code), redirect_uri: `${API_BASE_URL}/api/auth/callback`
    });
    const token = await discordRequest("https://discord.com/api/oauth2/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
    const headers = { Authorization: `Bearer ${token.access_token}` };
    const [user, guilds] = await Promise.all([
      discordRequest("https://discord.com/api/users/@me", { headers }),
      discordRequest("https://discord.com/api/users/@me/guilds", { headers })
    ]);
    const maxAge = Math.min(token.expires_in || 604800, 604800);
    setCookie(res, COOKIE_NAME, seal({
      user: { id: user.id, username: user.username, global_name: user.global_name, avatar: user.avatar },
      guilds: guilds.filter(canManageGuild).map(guild => ({ id: guild.id, name: guild.name, icon: guild.icon })),
      expiresAt: Date.now() + maxAge * 1000
    }), maxAge);
    res.redirect(`${DASHBOARD_ORIGIN}/DC-BOT/?auth=success`);
  } catch (error) {
    console.error("Discord OAuth callback failed:", error);
    res.redirect(`${DASHBOARD_ORIGIN}/DC-BOT/?auth=failed`);
  }
});
app.post("/api/auth/logout", (_req, res) => { clearCookie(res, COOKIE_NAME); res.json({ ok: true }); });
app.get("/api/me", requireSession, (req, res) => res.json({ user: req.session.user }));
app.get("/api/guilds", requireSession, async (req, res) => {
  try {
    const botIds = getBotGuildIds();
    const guilds = await Promise.all(req.session.guilds
      .filter(guild => botIds.has(guild.id))
      .map(async guild => ({ ...guild, config: await getGuildConfig(guild.id) })));
    res.json({ guilds });
  } catch (error) {
    console.error("Could not load guild settings:", error);
    res.status(503).json({ error: "The settings database is unavailable." });
  }
});
app.get("/api/guilds/:guildId/config", requireSession, async (req, res) => {
  if (!req.session.guilds.some(guild => guild.id === req.params.guildId) || !getBotGuildIds().has(req.params.guildId)) return res.sendStatus(403);
  try {
    res.json({ config: await getGuildConfig(req.params.guildId) });
  } catch (error) {
    console.error("Could not load server config:", error);
    res.status(503).json({ error: "The settings database is unavailable." });
  }
});
app.put("/api/guilds/:guildId/config", requireSession, async (req, res) => {
  if (!req.session.guilds.some(guild => guild.id === req.params.guildId) || !getBotGuildIds().has(req.params.guildId)) return res.sendStatus(403);
  const input = req.body || {};
  try {
    const config = await saveGuildConfig(req.params.guildId, {
      welcomeEnabled: input.welcomeEnabled, welcomeChannelId: input.welcomeChannelId,
      logChannelId: input.logChannelId, automodEnabled: input.automodEnabled, blockedWords: input.blockedWords
    });
    res.json({ config });
  } catch (error) {
    console.error("Could not save server config:", error);
    res.status(503).json({ error: "The settings database is unavailable." });
  }
});
export default app;
