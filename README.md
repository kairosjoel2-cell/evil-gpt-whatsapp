# KAIROS — WhatsApp Personal AI Assistant

KAIROS is a private WhatsApp AI assistant built on the official WhatsApp Business Platform (Cloud API). It uses Vercel AI Gateway as a unified route to models from multiple providers, with ordered model fallback.

## Current capabilities

- Official WhatsApp Cloud API webhook and outbound messaging
- HMAC-SHA256 webhook signature verification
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

The original Baileys-based implementation is preserved on the repository's `main` branch. The KAIROS branch uses the official Cloud API integration.

## WhatsApp setup guide

For the Meta app, phone number, credentials, webhook, and hosting environment setup, follow [META_SETUP.md](./META_SETUP.md). Keep all real credentials in the hosting provider's encrypted environment settings; never commit them to GitHub.

## Requirements

- Node.js 22.13+
- A Meta app with WhatsApp Cloud API configured
- A Vercel AI Gateway API key and at least one currently available model ID
- At least one configured model that supports image input to use image understanding
- A supported AI Gateway transcription model (default: `openai/gpt-transcribe`) for voice notes
- PDFs must contain selectable text; scanned PDFs need OCR and are not processed yet
- Optional Telegram bot created with BotFather
- Optional Supabase project for opt-in conversation memory

## Local setup

1. Copy `.env.example` to `.env`.
2. Fill in the Meta WhatsApp credentials and webhook settings.
3. Create an AI Gateway key and set `KAIROS_MODELS` to current model IDs from the [AI Gateway model catalogue](https://vercel.com/ai-gateway/models). Put the preferred model first and fallback models after it.
4. Set `ALLOWED_PHONE_NUMBERS` to the owner's WhatsApp number(s), digits only with country code.
5. Install dependencies with `npm install`.
6. Start with `npm start`.

Do not commit `.env`, access tokens, app secrets, or Supabase service-role keys.

## Meta WhatsApp webhook

Configure the callback URL as:

`https://YOUR_PUBLIC_HOST/webhook`

Use the exact `WHATSAPP_VERIFY_TOKEN` value as the Meta webhook verify token. Subscribe the WhatsApp product to the `messages` webhook field. Set `META_APP_SECRET` to the app secret so POST requests are signature-verified.

The configured Graph API version must be a version currently supported by Meta. Set it explicitly in the deployment environment rather than relying on a hard-coded version.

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

Deploy as a persistent Node.js web service (for example, Render). Set all required environment variables in the host dashboard, use `npm install` as the install command and `npm start` as the start command. Configure webhooks only after the service is reachable over HTTPS.

Do not deploy until the required credentials, webhook subscriptions, allowlist, model IDs, automated checks, and live test messages have been verified.
