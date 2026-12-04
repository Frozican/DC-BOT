# DC-BOT

An English-language all-in-one Discord bot with a web dashboard. The Node.js bot and API run on Pella. The static dashboard is deployed to GitHub Pages. Supabase stores persistent server configuration.

## Features

- Discord OAuth2 dashboard with server selection and access checks
- Slash commands: `/ping`, `/help`, `/warn`, `/timeout`, `/kick`, `/ban`, `/clear`
- Welcome messages, moderation log channel and basic AutoMod
- Supabase-backed persistent guild settings
- Encrypted HTTP-only dashboard session cookie
- GitHub Actions deployment for GitHub Pages

## Discord application

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Add a bot user and copy its token.
3. Enable **Server Members Intent** and **Message Content Intent** under Bot → Privileged Gateway Intents.
4. Add this OAuth2 redirect URL: `https://YOUR-PELLA-APP-DOMAIN/api/auth/callback`.
5. Invite the bot with `bot` and `applications.commands` scopes and only the permissions it needs.

## Supabase

Create a dedicated Supabase project for DC-BOT. Do not reuse an unrelated project.

1. Open the new project's SQL Editor.
2. Run the SQL in `supabase/schema.sql`.
3. Copy the project URL and a server-side Secret API key from the project's Connect/API Keys page.
4. Add them to Pella as `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.

The database table has Row Level Security enabled and no access for browser roles. Only the trusted bot backend uses the Supabase secret key. Never put that key in `dashboard/`, GitHub Pages, or a public environment variable.

## Pella deployment

Create a Node.js service and connect this repository.

- Runtime: Node.js 22+
- Install command: `npm install`
- Start command: `npm start`
- Register slash commands once: `npm run register`

Set these environment variables in Pella:

| Variable | Value |
| --- | --- |
| `DISCORD_TOKEN` | Discord bot token |
| `DISCORD_CLIENT_ID` | Discord application ID |
| `DISCORD_CLIENT_SECRET` | Discord OAuth2 client secret |
| `API_BASE_URL` | Public Pella app URL, no trailing slash |
| `DASHBOARD_ORIGIN` | `https://frozican.github.io` |
| `SESSION_SECRET` | Random secret, at least 32 characters |
| `SUPABASE_URL` | Dedicated DC-BOT Supabase project URL |
| `SUPABASE_SECRET_KEY` | Supabase server-side secret API key |
| `DEV_GUILD_ID` | Optional test server ID |
| `PORT` | Pella-provided port, if automatic |

Pella must keep the Node.js process running and expose its HTTP port. Persistent local disk is not required for guild settings because they are stored in Supabase.

## GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Select **GitHub Actions** as the deployment source if it is not already selected.
3. Replace the placeholder in `dashboard/config.js` with the public Pella app URL.
4. Push a dashboard change or run the workflow manually.

Dashboard URL: `https://frozican.github.io/DC-BOT/`

## Slash commands

After setting Discord variables in Pella, run `npm run register` once from its console. If `DEV_GUILD_ID` is set, commands are registered to that server; otherwise they are registered globally and can take a little while to appear.

## Security

Never commit `.env`, Discord tokens, OAuth client secrets or Supabase secret keys. Test moderation and AutoMod in a private test server before enabling them in a larger community.
