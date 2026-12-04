import "dotenv/config";
import { Client, GatewayIntentBits, Partials, Events, EmbedBuilder, PermissionFlagsBits, MessageFlags } from "discord.js";
import api, { setBotGuildProvider } from "./dashboard-api.js";
import { getGuildConfig } from "./store.js";

const required = ["DISCORD_TOKEN", "DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "SESSION_SECRET", "API_BASE_URL"];
const missing = required.filter(key => !process.env[key]);
if (missing.length) { console.error("Missing environment variables:", missing.join(", ")); process.exit(1); }

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember]
});
const recentMessages = new Map();

async function sendLog(guild, embed) {
  const config = await getGuildConfig(guild.id);
  if (!config.logChannelId) return;
  const channel = await guild.channels.fetch(config.logChannelId).catch(() => null);
  if (channel?.isTextBased()) await channel.send({ embeds: [embed] }).catch(() => {});
}

client.once(Events.ClientReady, readyClient => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  readyClient.user.setActivity("your server | /help");
});
client.on(Events.GuildMemberAdd, async member => {
  const config = await getGuildConfig(member.guild.id);
  if (!config.welcomeEnabled || !config.welcomeChannelId) return;
  const channel = await member.guild.channels.fetch(config.welcomeChannelId).catch(() => null);
  if (channel?.isTextBased()) await channel.send(`Welcome ${member} to **${member.guild.name}**! You are member #${member.guild.memberCount}.`).catch(() => {});
});
client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot || !message.member) return;
  const config = await getGuildConfig(message.guild.id);
  if (config.automodEnabled && message.member.permissions.has(PermissionFlagsBits.ManageMessages)) return;
  if (config.automodEnabled && config.blockedWords.some(word => word && message.content.toLowerCase().includes(word))) {
    await message.delete().catch(() => {});
    await message.channel.send(`${message.author}, that message was removed by AutoMod.`)
      .then(msg => setTimeout(() => msg.delete().catch(() => {}), 5000)).catch(() => {});
    await sendLog(message.guild, new EmbedBuilder().setColor(0xED4245).setTitle("AutoMod: blocked word")
      .setDescription(`A message from ${message.author.tag} was removed in ${message.channel}.`).setTimestamp());
    return;
  }
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const timestamps = (recentMessages.get(key) || []).filter(time => now - time < 7000);
  timestamps.push(now);
  recentMessages.set(key, timestamps);
  if (config.automodEnabled && timestamps.length >= 6) {
    await message.member.timeout(60_000, "AutoMod: message spam").catch(() => {});
    recentMessages.delete(key);
    await sendLog(message.guild, new EmbedBuilder().setColor(0xED4245).setTitle("AutoMod: spam timeout")
      .setDescription(`${message.author.tag} was timed out for 1 minute.`).setTimestamp());
  }
});
client.on(Events.MessageDelete, async message => {
  if (!message.guild || message.author?.bot) return;
  await sendLog(message.guild, new EmbedBuilder().setColor(0xFEE75C).setTitle("Message deleted")
    .setDescription(`A message by ${message.author?.tag || "an unknown user"} was deleted in ${message.channel}.`)
    .addFields({ name: "Content", value: (message.content || "No cached message content.").slice(0, 1000) }).setTimestamp());
});
client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  const { commandName } = interaction;
  try {
    if (commandName === "ping") return interaction.reply({ content: `Pong! WebSocket: ${client.ws.ping}ms.`, flags: MessageFlags.Ephemeral });
    if (commandName === "help") {
      const embed = new EmbedBuilder().setColor(0x5865F2).setTitle("DC-BOT | Commands").setDescription("Here are the commands currently available.")
        .addFields(
          { name: "General", value: "`/ping` — Check bot latency\n`/help` — Show this help message" },
          { name: "Moderation", value: "`/warn` — Warn a member\n`/timeout` — Timeout a member\n`/kick` — Kick a member\n`/ban` — Ban a member\n`/clear` — Delete recent messages" }
        ).setFooter({ text: "Configure welcome messages, logs and AutoMod in the web dashboard." });
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }
    if (commandName === "clear") {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) return interaction.reply({ content: "You need the Manage Messages permission to use this command.", flags: MessageFlags.Ephemeral });
      const amount = interaction.options.getInteger("amount", true);
      const deleted = await interaction.channel.bulkDelete(amount, true);
      return interaction.reply({ content: `Deleted ${deleted.size} messages. Messages older than 14 days cannot be bulk-deleted.`, flags: MessageFlags.Ephemeral });
    }
    const target = interaction.options.getUser("user", true);
    const reason = interaction.options.getString("reason") || "No reason provided.";
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: "That member could not be found in this server.", flags: MessageFlags.Ephemeral });
    if (commandName === "warn") {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) return interaction.reply({ content: "You need the Moderate Members permission to use this command.", flags: MessageFlags.Ephemeral });
      await interaction.reply({ content: `⚠️ **${target.tag}** has been warned. Reason: ${reason}`, flags: MessageFlags.Ephemeral });
      await sendLog(interaction.guild, new EmbedBuilder().setColor(0xFEE75C).setTitle("Member warned").setDescription(`**Member:** ${target.tag}\n**Moderator:** ${interaction.user.tag}\n**Reason:** ${reason}`).setTimestamp());
    } else if (commandName === "timeout") {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) return interaction.reply({ content: "You need the Moderate Members permission to use this command.", flags: MessageFlags.Ephemeral });
      const minutes = interaction.options.getInteger("minutes", true);
      await member.timeout(minutes * 60_000, reason);
      await interaction.reply({ content: `Timed out **${target.tag}** for ${minutes} minute(s). Reason: ${reason}`, flags: MessageFlags.Ephemeral });
      await sendLog(interaction.guild, new EmbedBuilder().setColor(0xED4245).setTitle("Member timed out").setDescription(`**Member:** ${target.tag}\n**Duration:** ${minutes} minute(s)\n**Moderator:** ${interaction.user.tag}\n**Reason:** ${reason}`).setTimestamp());
    } else if (commandName === "kick") {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.KickMembers)) return interaction.reply({ content: "You need the Kick Members permission to use this command.", flags: MessageFlags.Ephemeral });
      await member.kick(reason);
      await interaction.reply({ content: `Kicked **${target.tag}**. Reason: ${reason}`, flags: MessageFlags.Ephemeral });
      await sendLog(interaction.guild, new EmbedBuilder().setColor(0xED4245).setTitle("Member kicked").setDescription(`**Member:** ${target.tag}\n**Moderator:** ${interaction.user.tag}\n**Reason:** ${reason}`).setTimestamp());
    } else if (commandName === "ban") {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) return interaction.reply({ content: "You need the Ban Members permission to use this command.", flags: MessageFlags.Ephemeral });
      await member.ban({ reason });
      await interaction.reply({ content: `Banned **${target.tag}**. Reason: ${reason}`, flags: MessageFlags.Ephemeral });
      await sendLog(interaction.guild, new EmbedBuilder().setColor(0xED4245).setTitle("Member banned").setDescription(`**Member:** ${target.tag}\n**Moderator:** ${interaction.user.tag}\n**Reason:** ${reason}`).setTimestamp());
    }
  } catch (error) {
    console.error(`Command ${commandName} failed:`, error);
    const response = { content: "The command failed. Check the bot's permissions and role hierarchy.", flags: MessageFlags.Ephemeral };
    if (interaction.replied || interaction.deferred) await interaction.followUp(response).catch(() => {});
    else await interaction.reply(response).catch(() => {});
  }
});

setBotGuildProvider(() => new Set(client.guilds.cache.keys()));
const port = Number(process.env.PORT || 3000);
api.listen(port, "0.0.0.0", () => console.log(`Dashboard API listening on port ${port}`));
client.login(process.env.DISCORD_TOKEN).catch(error => { console.error("Discord login failed:", error); process.exit(1); });
