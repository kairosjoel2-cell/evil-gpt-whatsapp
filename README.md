# KAIROS MD

Advanced modular multi-device WhatsApp assistant built with Node.js and Baileys.

## Current features
- QR and phone-number pairing page with health status endpoint
- Modular command registry and per-chat command prefixes
- AI assistant command: `.ai`
- Dictionary lookup: `.define`
- Live city weather: `.weather`
- Language translation: `.translate en | fr | text`
- Safe arithmetic calculator: `.calc (12 + 8) * 3`
- QR image generation: `.qr text-or-link`
- WhatsApp polls: `.poll Question? | Option A | Option B`
- Random picker, UUID generator and original quote command
- Image-to-sticker and sticker-to-PNG conversion
- Group information, admin listing and configurable welcome messages
- Runtime, ping, owner contact and status commands

## Setup
1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and configure `OWNER_NUMBER`.
4. Run `npm start`.
5. Open the server URL on port 3000 and link WhatsApp.

## Commands
Default prefix is `.`. Send `.menu` to see all commands. Some commands require an image or sticker reply; group settings require group-admin permissions.

## Hosting and security
Run this as a persistent Node.js service or VPS process. Standard Vercel serverless deployments are not suitable for a persistent WhatsApp socket. Keep `auth_info/` and `.env` private; never commit session credentials or API keys. Use only accounts and groups where you have permission. Avoid unsolicited bulk messaging.

## Add a command
Add a command in `src/commands/index.js` using the existing `add(["command"], { run: async (context) => {} })` pattern. Add permission guards for group or owner operations.
