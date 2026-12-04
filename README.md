# DC-BOT

An English-language all-in-one Discord bot with a web dashboard. The bot and dashboard API run together as a Node.js service on Pella; the static dashboard is published through GitHub Pages.

## Included in this first release

- Discord OAuth2 dashboard with server selection and access checks
- Slash commands: `/ping`, `/help`, `/warn`, `/timeout`, `/kick`, `/ban`, `/clear`
- Welcome messages, moderation log channel and basic AutoMod
- Encrypted HTTP-only dashboard session cookie
- GitHub Actions workflow for automatic GitHub Pages deployment

## 1. Create the Discord application

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Add a bot user and copy its token.
3. Under **Bot → Privileged Gateway Intents**, enable **Server Members Intent** and **Message Content Intent**.
4. Under **OAuth2**, add this exact redirect URL: `https://YOUR-PELLA-APP-DOMAIN/api/auth/callback`.
5. Keep the bot token and client secret private. Never put them in dashboard files.

Invite the bot with the `bot` and `applications.commands` scopes. Recommended permissions: View Channels, Send Messages, Embed Links, Read Message History, Manage Messages, Moderate Members, Kick Members and Ban Members.

## 2. Deploy on Pella

Create a Node.js application on Pella and connect this repository.

- Runtime: Node.js 20+
- Install command: `npm install`
- Start command: `npm start`
- Register slash commands once: `npm run register`

Set these environment variables in Pella:

| Variable | Value |
| --- | --- |
| `DISCORD_TOKEN` | Discord bot token |
| `DISCORD_CLIENT_ID` | Discord application ID |
| `DISCORD_CLIENT_SECRET` | Discord OAuth2 client secret |
| `API_BASE_URL` | Public Pella app URL, without trailing slash |
| `DASHBOARD_ORIGIN` | `https://frozican.github.io` |
| `SESSION_SECRET` | Random secret, at least 32 characters |
| `PORT` | Use Pella's provided port, if automatic |
| `DEV_GUILD_ID` | Optional test server ID for instant command updates |

Pella must keep the Node.js process running and expose its HTTP port. The `data/` directory needs persistent storage. If the hosting plan has an ephemeral filesystem, configure a persistent volume or move settings to a database before relying on dashboard settings.

## 3. Configure GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Select **GitHub Actions** as the deployment source.
3. Edit `dashboard/config.js` and replace `https://YOUR-PELLA-APP-DOMAIN` with the public Pella URL.
4. Push the change. GitHub Actions deploys the `dashboard/` folder automatically.

Dashboard URL: `https://frozican.github.io/DC-BOT/`

## 4. Register slash commands

Set the environment variables in Pella, then run `npm run register` from its console. If `DEV_GUILD_ID` is set, commands are registered to that server; otherwise they are registered globally and can take a little while to appear.

## Notes

- The dashboard only lists servers where the signed-in user has Manage Server or Administrator permission and DC-BOT is installed.
- Settings are stored in `data/guild-config.json`. Back up this directory.
- Test AutoMod in a private test server before enabling it in a large community.
- Never commit `.env`, Discord tokens, OAuth client secrets or session secrets.
