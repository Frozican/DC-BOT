const API = (window.DC_BOT_API_BASE || "").replace(/\/$/, "");
const $ = selector => document.querySelector(selector);
let selectedGuild = null;
let guilds = [];

function notice(message) {
  const el = $("#notice");
  el.textContent = message;
  el.classList.remove("hidden");
}
function clearNotice() { $("#notice").classList.add("hidden"); }
async function api(path, options = {}) {
  if (!API || API.includes("YOUR-PELLA-APP-DOMAIN")) throw new Error("Set the Pella app URL in dashboard/config.js first.");
  const response = await fetch(API + path, { credentials: "include", ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed.");
  return body;
}
function login() { window.location.href = API + "/api/auth/login"; }
$("#login-button").addEventListener("click", login);
$("#hero-login").addEventListener("click", login);
document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));

function showView(view) {
  document.querySelectorAll(".view").forEach(section => section.classList.add("hidden"));
  $("#view-" + view).classList.remove("hidden");
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  $("#page-title").textContent = view === "servers" ? "My servers" : "Overview";
  if (view === "servers") loadGuilds();
}

async function loadAccount() {
  try {
    const { user } = await api("/api/me");
    $("#account-area").innerHTML = `<span class="muted">${escapeHtml(user.global_name || user.username)}</span> <button class="secondary" id="logout-button">Log out</button>`;
    $("#logout-button").addEventListener("click", async () => { await api("/api/auth/logout", { method: "POST" }); location.reload(); });
  } catch {
    $("#account-area").innerHTML = '<button class="primary" id="login-button">Connect Discord</button>';
    $("#login-button").addEventListener("click", login);
  }
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}
async function loadGuilds() {
  try {
    const result = await api("/api/guilds");
    guilds = result.guilds;
    const list = $("#server-list");
    if (!guilds.length) {
      list.innerHTML = '<div class="empty">No manageable servers with DC-BOT installed were found. Invite the bot and make sure you have Manage Server permission.</div>';
      return;
    }
    list.innerHTML = guilds.map(guild => `<button class="server-card" data-guild="${guild.id}">
      ${guild.icon ? `<img src="https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=96" alt="">` : `<span class="server-icon">${escapeHtml(guild.name.slice(0,1).toUpperCase())}</span>`}
      <span><strong>${escapeHtml(guild.name)}</strong><small>Open server settings</small></span></button>`).join("");
    list.querySelectorAll("[data-guild]").forEach(button => button.addEventListener("click", () => openGuild(button.dataset.guild)));
  } catch (error) { notice(error.message); }
}
async function openGuild(id) {
  selectedGuild = guilds.find(guild => guild.id === id);
  if (!selectedGuild) return;
  const { config } = await api("/api/guilds/" + id + "/config");
  const panel = $("#settings-panel");
  panel.classList.remove("hidden");
  panel.innerHTML = `<div class="eyebrow">SERVER SETTINGS</div><h3>${escapeHtml(selectedGuild.name)}</h3>
    <div class="setting-row"><div><strong>Welcome messages</strong><p>Send a welcome message when a new member joins.</p></div><input class="toggle" type="checkbox" id="welcomeEnabled" ${config.welcomeEnabled ? "checked" : ""}></div>
    <div class="setting-row"><div><strong>Welcome channel ID</strong><p>Right-click a Discord channel and choose Copy Channel ID.</p></div><input class="field" id="welcomeChannelId" placeholder="Channel ID" value="${escapeHtml(config.welcomeChannelId)}"></div>
    <div class="setting-row"><div><strong>Moderation log channel ID</strong><p>Warnings, moderation actions and AutoMod events are sent here.</p></div><input class="field" id="logChannelId" placeholder="Channel ID" value="${escapeHtml(config.logChannelId)}"></div>
    <div class="setting-row"><div><strong>AutoMod</strong><p>Remove blocked words and detect rapid message spam.</p></div><input class="toggle" type="checkbox" id="automodEnabled" ${config.automodEnabled ? "checked" : ""}></div>
    <div class="setting-row"><div><strong>Blocked words</strong><p>Separate words with commas. Matching is case-insensitive.</p></div><input class="field" id="blockedWords" placeholder="word1, word2" value="${escapeHtml((config.blockedWords || []).join(", "))}"></div>
    <div class="actions"><button class="secondary" id="close-settings">Close</button><button class="primary" id="save-settings">Save changes</button></div>`;
  $("#close-settings").addEventListener("click", () => panel.classList.add("hidden"));
  $("#save-settings").addEventListener("click", saveSettings);
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}
async function saveSettings() {
  const button = $("#save-settings");
  button.disabled = true; button.textContent = "Saving…";
  try {
    await api("/api/guilds/" + selectedGuild.id + "/config", {
      method: "PUT",
      body: JSON.stringify({
        welcomeEnabled: $("#welcomeEnabled").checked,
        welcomeChannelId: $("#welcomeChannelId").value.trim(),
        logChannelId: $("#logChannelId").value.trim(),
        automodEnabled: $("#automodEnabled").checked,
        blockedWords: $("#blockedWords").value.split(",").map(word => word.trim()).filter(Boolean)
      })
    });
    notice("Settings saved for " + selectedGuild.name + ".");
  } catch (error) { notice(error.message); }
  finally { button.disabled = false; button.textContent = "Save changes"; }
}
const params = new URLSearchParams(location.search);
if (params.get("auth") === "failed") notice("Discord sign-in failed. Please try again.");
if (params.has("auth")) history.replaceState({}, "", location.pathname);
loadAccount();
