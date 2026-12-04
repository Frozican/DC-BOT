import "dotenv/config";
import { REST, Routes, SlashCommandBuilder, PermissionFlagsBits, ChannelType } from "discord.js";

const commands = [
  new SlashCommandBuilder().setName("ping").setDescription("Check the bot's response time."),
  new SlashCommandBuilder().setName("help").setDescription("Show the available bot commands."),
  new SlashCommandBuilder().setName("warn").setDescription("Warn a server member.")
    .addUserOption(option => option.setName("user").setDescription("The member to warn.").setRequired(true))
    .addStringOption(option => option.setName("reason").setDescription("Reason for the warning.").setMaxLength(500)),
  new SlashCommandBuilder().setName("timeout").setDescription("Temporarily timeout a member.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option => option.setName("user").setDescription("The member to timeout.").setRequired(true))
    .addIntegerOption(option => option.setName("minutes").setDescription("Timeout duration in minutes (1-40320).").setMinValue(1).setMaxValue(40320).setRequired(true))
    .addStringOption(option => option.setName("reason").setDescription("Reason for the timeout.").setMaxLength(500)),
  new SlashCommandBuilder().setName("kick").setDescription("Kick a member from the server.")
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(option => option.setName("user").setDescription("The member to kick.").setRequired(true))
    .addStringOption(option => option.setName("reason").setDescription("Reason for the kick.").setMaxLength(500)),
  new SlashCommandBuilder().setName("ban").setDescription("Ban a member from the server.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(option => option.setName("user").setDescription("The member to ban.").setRequired(true))
    .addStringOption(option => option.setName("reason").setDescription("Reason for the ban.").setMaxLength(500)),
  new SlashCommandBuilder().setName("clear").setDescription("Delete recent messages from this channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(option => option.setName("amount").setDescription("Number of messages (1-100).").setMinValue(1).setMaxValue(100).setRequired(true))
].map(command => command.toJSON());

if (!process.env.DISCORD_TOKEN || !process.env.DISCORD_CLIENT_ID) {
  throw new Error("Set DISCORD_TOKEN and DISCORD_CLIENT_ID before registering commands.");
}

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
const route = process.env.DEV_GUILD_ID
  ? Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.DEV_GUILD_ID)
  : Routes.applicationCommands(process.env.DISCORD_CLIENT_ID);

await rest.put(route, { body: commands });
console.log(`Registered ${commands.length} slash commands ${process.env.DEV_GUILD_ID ? "for the development server" : "globally"}.`);
