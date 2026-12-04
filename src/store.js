import fs from "node:fs";
import path from "node:path";

const dataDir = path.resolve(process.env.DATA_DIR || "data");
const configFile = path.join(dataDir, "guild-config.json");

function ensureStore() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(configFile)) fs.writeFileSync(configFile, "{}\n", "utf8");
}

export function readAllConfigs() {
  ensureStore();
  try {
    return JSON.parse(fs.readFileSync(configFile, "utf8"));
  } catch (error) {
    console.error("Could not read the configuration store:", error);
    return {};
  }
}

export function getGuildConfig(guildId) {
  const all = readAllConfigs();
  return {
    welcomeEnabled: false,
    welcomeChannelId: "",
    logChannelId: "",
    automodEnabled: false,
    blockedWords: [],
    ...all[guildId]
  };
}

export function saveGuildConfig(guildId, config) {
  const all = readAllConfigs();
  all[guildId] = {
    welcomeEnabled: Boolean(config.welcomeEnabled),
    welcomeChannelId: String(config.welcomeChannelId || ""),
    logChannelId: String(config.logChannelId || ""),
    automodEnabled: Boolean(config.automodEnabled),
    blockedWords: Array.isArray(config.blockedWords)
      ? config.blockedWords.map(word => String(word).trim().toLowerCase()).filter(Boolean).slice(0, 100)
      : []
  };
  ensureStore();
  fs.writeFileSync(configFile, JSON.stringify(all, null, 2) + "\n", "utf8");
  return all[guildId];
}
