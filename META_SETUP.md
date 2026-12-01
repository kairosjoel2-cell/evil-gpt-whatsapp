# KAIROS WhatsApp Cloud API setup

This guide connects the KAIROS service to a WhatsApp number. Keep this repository free of real credentials.

## Before starting

- Use a Meta account and business assets that you are authorised to manage. Follow Meta's age and business eligibility requirements; do not use someone else's identity.
- Choose a phone number you control and are allowed to register for the WhatsApp Business Platform. Check Meta's current number-migration and eligibility rules before moving a number already used with WhatsApp.
- Have the KAIROS service deployed to a public HTTPS host before configuring the webhook. Do not publish the service until its environment variables and checks are ready.

## 1. Create the Meta app

1. Open the [Meta for Developers dashboard](https://developers.facebook.com/apps/).
2. Create an app and select the WhatsApp / business messaging use case.
3. Connect or create the appropriate Meta business portfolio and WhatsApp Business Account (WABA).
4. Open the app's WhatsApp API setup / quickstart page.

Meta's screens can change. Follow the current dashboard prompts and official [WhatsApp Cloud API documentation](https://developers.facebook.com/docs/whatsapp/cloud-api/).

## 2. Add the WhatsApp phone number

1. In the app's WhatsApp API setup, choose the option to add or connect a phone number.
2. Complete the business profile and number verification steps shown by Meta.
3. Record the **Phone Number ID** shown in the API setup panel. KAIROS needs this ID, not just the visible phone number.
4. Keep the actual number in international format for the KAIROS allowlist: Nigeria example format is 234 followed by the number, without a plus sign or leading zero.

Use a dedicated business number where possible. Do not register a number you cannot verify or manage.

## 3. Collect the Meta credentials

KAIROS requires these values:

- `WHATSAPP_PHONE_NUMBER_ID`: the Phone Number ID from the API setup panel.
- `WHATSAPP_ACCESS_TOKEN`: an access token authorised for the WhatsApp Business Account and required messaging permissions. For ongoing use, configure an appropriately scoped, managed token rather than relying on a short-lived quickstart token.
- `META_APP_SECRET`: the App Secret from the Meta app's App Settings > Basic.
- `WHATSAPP_VERIFY_TOKEN`: a long, unique secret string that you create. Use the exact same value in KAIROS and in the Meta webhook form.
- `WHATSAPP_GRAPH_API_VERSION`: currently set to `v27.0` in this example. Recheck Meta's versioning page when setting up or upgrading.

Never paste tokens, app secrets, or verification secrets into this repository, screenshots, or chat messages. Store them only in the hosting provider's encrypted environment-variable settings.

## 4. Configure the webhook

After the service is deployed to a public HTTPS address:

1. In the Meta app, open WhatsApp > Configuration (or the equivalent Configuration section in the current dashboard).
2. Set the callback URL to `https://YOUR-HOST/webhook`.
3. Enter the exact `WHATSAPP_VERIFY_TOKEN` stored in the host environment.
4. Select Verify and Save.
5. Subscribe the WhatsApp webhook to the `messages` field.

KAIROS handles Meta's GET verification challenge and verifies POST webhook signatures using `META_APP_SECRET`.

## 5. Configure KAIROS environment variables

Set these in the hosting provider's server-side environment settings. Do not add them to GitHub:

Required:
- `NODE_ENV=production`
- `PORT` (use the value supplied by the host, if required)
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_VERIFY_TOKEN`
- `META_APP_SECRET`
- `WHATSAPP_GRAPH_API_VERSION=v27.0`
- `AI_GATEWAY_API_KEY`
- `KAIROS_MODELS` (comma-separated, exact current Vercel AI Gateway model IDs)
- `ALLOWED_PHONE_NUMBERS` (your authorised WhatsApp number, digits only, including country code)
- `RATE_LIMIT_PER_MINUTE=10`

Optional:
- `KAIROS_TRANSCRIPTION_MODEL`
- `KAIROS_SYSTEM_PROMPT`
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for persistent model settings and optional memory
- `MEMORY_FEATURE_ENABLED=false` unless you intentionally configure memory
- Telegram admin variables, only if you intend to use Telegram admin

Use the host's Node.js runtime compatible with Node.js 22.13+ and the repository's `npm start` command. If using Render, set the service's build command to `npm install` and start command to `npm start`.

## Final verification checklist

- [ ] The host reports the service healthy at `/health`.
- [ ] Meta accepts the webhook verification.
- [ ] The `messages` webhook field is subscribed.
- [ ] The allowed sender number is correct.
- [ ] The configured AI Gateway key and model IDs work.
- [ ] A permitted test message receives a reply.
- [ ] Logs contain no leaked secrets or unexpected errors.

Do not treat a passing automated test suite as proof of live WhatsApp connectivity. Live verification requires the real Meta account, registered number, valid credentials, reachable HTTPS host, and an authorised test sender.
