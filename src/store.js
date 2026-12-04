import { createClient } from "@supabase/supabase-js";

let client;
function getDatabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY in Pella.");
  if (!client) {
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  }
  return client;
}

const defaults = {
  welcomeEnabled: false,
  welcomeChannelId: "",
  logChannelId: "",
  automodEnabled: false,
  blockedWords: []
};

export async function getGuildConfig(guildId) {
  const { data, error } = await getDatabase()
    .from("guild_configs")
    .select("config")
    .eq("guild_id", guildId)
    .maybeSingle();
  if (error) throw new Error(`Supabase read failed: ${error.message}`);
  return { ...defaults, ...(data?.config || {}) };
}

export async function saveGuildConfig(guildId, config) {
  const normalized = {
    welcomeEnabled: Boolean(config.welcomeEnabled),
    welcomeChannelId: String(config.welcomeChannelId || "").trim(),
    logChannelId: String(config.logChannelId || "").trim(),
    automodEnabled: Boolean(config.automodEnabled),
    blockedWords: Array.isArray(config.blockedWords)
      ? [...new Set(config.blockedWords.map(word => String(word).trim().toLowerCase()).filter(Boolean))].slice(0, 100)
      : []
  };
  const { data, error } = await getDatabase()
    .from("guild_configs")
    .upsert({ guild_id: guildId, config: normalized, updated_at: new Date().toISOString() }, { onConflict: "guild_id" })
    .select("config")
    .single();
  if (error) throw new Error(`Supabase write failed: ${error.message}`);
  return { ...defaults, ...(data?.config || normalized) };
}
