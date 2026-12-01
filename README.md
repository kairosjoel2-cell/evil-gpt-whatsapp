# KAIROS — WhatsApp Personal AI Assistant

KAIROS is a WhatsApp AI assistant connected through a locally authenticated WhatsApp Web session using whatsapp-web.js. This is an unofficial integration and is not affiliated with or endorsed by WhatsApp. It uses Vercel AI Gateway as a unified route to models from multiple providers, with ordered model fallback.

## Current capabilities

- WhatsApp Web session connection with QR pairing and local session persistence (unofficial)
- Configurable multi-model fallback chain
- Owner-number allowlist and per-number rate limiting
- Text conversations and image understanding (JPG, PNG, WebP; maximum 5 MB)
- WhatsApp voice-note transcription (maximum 10 MB)
- Selectable-text PDF reading (maximum 10 MB, 40 pages, and 60,000 extracted characters)
- Optional Telegram owner admin with a secret-verified webhook
- Telegram commands: `/status`, `/models`, `/fallbacks`, `/use 2`, `/resetmodels`, `/help`
- Optional Supabase conversation history, disabled by default
- Persistent Telegram model preferences in Supabase (when Supabase credentials are configured)
- Explicit memory opt-in with `/memory on`
- Memory opt-out and history deletion with `/memory off`
- Manual history deletion with `/clear`
- WhatsApp model list command `/models`
- Health endpoint at `/health`

The `main` branch remains untouched. The `kairos-v1` branch uses whatsapp-web.js with a persistent local authentication directory.

## WhatsApp connection

1. Install dependencies and start KAIROS with `npm start`.
2. Open the protected pairing URL printed in the server logs.
3. Scan the QR code using the dedicated WhatsApp account you want KAIROS to use: WhatsApp → Linked devices → Link a device.
4. Keep the `.wwebjs_auth` session directory on persistent storage so the connection survives restarts.

The pairing URL contains a private token. Do not share it. The QR code can link the WhatsApp account to this service, so only open it yourself.

## Requirements

- Node.js 22.13+
- A WhatsApp account you control and are authorised to link
- A Vercel AI Gateway API key and at least one currently available model ID
- At least one configured model that supports image input to use image understanding
- A supported AI Gateway transcription model (default: `openai/gpt-transcribe`) for voice notes
- PDFs must contain selectable text; scanned PDFs need OCR and are not processed yet
- Optional Telegram bot created with BotFather
- Optional Supabase project for opt-in conversation memory

## Local setup

1. Copy `.env.example` to `.env`.
2. Set `AI_GATEWAY_API_KEY`, `KAIROS_MODELS`, and `ALLOWED_PHONE_NUMBERS`.
3. Install dependencies with `npm install`.
4. Start with `npm start` and open the protected pairing URL printed in the logs.
5. Scan the QR code from the WhatsApp account you control and want to connect.

Do not commit `.env`, access tokens, app secrets, or Supabase service-role keys.

## AI model routing

Set `AI_GATEWAY_API_KEY` and a comma-separated `KAIROS_MODELS` list, for example:

`KAIROS_MODELS=provider/preferred-model,provider/fallback-model`

Use exact current IDs from the model catalogue. KAIROS tries each configured model in order and sends the first successful response. For image understanding, ensure the primary model and at least one fallback support image input. Set `KAIROS_TRANSCRIPTION_MODEL` to a supported AI Gateway transcription model if you want to change the voice-note transcription model. PDF messages are text-extracted locally with PDF.js, capped at 40 pages and 60,000 characters before being sent to the selected chat model.

Gateway documentation: https://vercel.com/docs/ai-gateway

## Telegram admin (optional)

Create a Telegram bot using BotFather. Set all three values in the host environment:
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_ADMIN_CHAT_ID` — your numeric Telegram user/chat ID
- `TELEGRAM_WEBHOOK_SECRET` — a random secret string

Set the Telegram webhook to `https://YOUR_PUBLIC_HOST/telegram/webhook` and configure the same secret using Telegram's `secret_token` webhook option. The handler checks both the sender ID and chat ID against the configured admin ID.

Commands:
- `/status` — admin connection and current primary model
- `/models` — show the model fallback order
- `/use 2` — move the second listed model to primary
- `/fallbacks` — alias for `/models`
- `/resetmodels` — restore the environment model order
- `/help` — show commands

Model order changes are saved in `kairos_settings` and restored after restarts when Supabase credentials are configured. Run the updated `supabase/schema.sql` once to create the settings table. Without Supabase settings storage, model changes last only until restart. `/resetmodels` restores the environment default order.

## Optional Supabase memory

1. Run `supabase/schema.sql` in the Supabase SQL editor.
2. Set `MEMORY_FEATURE_ENABLED=true`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
3. The service-role key must only exist in server-side environment variables. The same Supabase URL and service-role key also enable persistent Telegram model preferences; this does not require conversation memory to be enabled.
4. Each allowed user must explicitly send `/memory on` before their conversation history is stored.

Commands:
- `/memory on` — enable conversation history for this number
- `/memory off` — disable memory and delete that number's saved history
- `/clear` — delete saved history
- `/models` — show configured model order
- `/help` — show commands

## Deployment

Run as a persistent Node.js service with a writable persistent disk for `.wwebjs_auth`. A serverless deployment or ephemeral filesystem will lose the linked session. The browser automation requires a compatible Chromium runtime and additional memory. Do not deploy until local pairing, reconnect behaviour, AI replies, media handling, and automated checks have been verified.
