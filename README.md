# KAIROS MD

Advanced modular WhatsApp assistant built with Node.js and Baileys.

## Features
- Multi-device WhatsApp pairing via QR or phone-number pairing code
- Modular prefix command registry
- Per-chat prefix and welcome settings persisted in a local JSON store
- Bot health endpoint at `/health`
- QR endpoint at `/qr`
- Group information and admin listing
- Runtime, ping, owner and status commands
- Owner/admin/group command guards

## Setup
1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and configure `OWNER_NUMBER`.
4. Run `npm start`.
5. Open the server URL on port 3000 and link WhatsApp.

## Commands
Default prefix is `.`. Send `.menu` to see commands.

## Important
Run this as a persistent Node.js service or VPS process. Standard Vercel serverless deployments are not suitable for a persistent WhatsApp socket. Keep `auth_info/` private and persistent; never commit session credentials. Use the bot only with accounts and groups where you have permission. Avoid unsolicited bulk messaging.

## Add a command
Add a command in `src/commands/index.js` using the existing `add(["command"], { run: async (context) => {} })` pattern. Add permission guards for group or owner operations.
