const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const csv = (value = "") => value.split(",").map((item) => item.trim()).filter(Boolean);
const digitsOnly = (value) => value.split("").filter((char) => char >= "0" && char <= "9").join("");
const stripTrailingSlash = (value) => value?.endsWith("/") ? value.slice(0, -1) : value;

const telegramValues = {
  botToken: process.env.TELEGRAM_BOT_TOKEN?.trim(),
  adminChatId: process.env.TELEGRAM_ADMIN_CHAT_ID?.trim(),
  webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET?.trim(),
};
const telegramValuesProvided = Object.values(telegramValues).some(Boolean);
if (telegramValuesProvided && Object.values(telegramValues).some((value) => !value)) {
  throw new Error("Telegram admin requires TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_ID and TELEGRAM_WEBHOOK_SECRET together.");
}

const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || "development",
  whatsapp: {
    accessToken: required("WHATSAPP_ACCESS_TOKEN"),
    phoneNumberId: required("WHATSAPP_PHONE_NUMBER_ID"),
    verifyToken: required("WHATSAPP_VERIFY_TOKEN"),
    appSecret: required("META_APP_SECRET"),
    graphApiVersion: required("WHATSAPP_GRAPH_API_VERSION"),
  },
  ai: {
    apiKey: required("AI_GATEWAY_API_KEY"),
    models: csv(required("KAIROS_MODELS")),
    transcriptionModel: process.env.KAIROS_TRANSCRIPTION_MODEL?.trim() || "openai/gpt-transcribe",
    systemPrompt: process.env.KAIROS_SYSTEM_PROMPT ||
      "You are KAIROS, a thoughtful, capable personal AI assistant. Be accurate, clear, respectful, and concise. If you are unsure, say so. Never claim to have performed an action you did not perform.",
  },
  telegram: {
    enabled: telegramValuesProvided,
    ...telegramValues,
  },
  allowedNumbers: csv(required("ALLOWED_PHONE_NUMBERS")).map(digitsOnly),
  memory: {
    enabled: process.env.MEMORY_FEATURE_ENABLED === "true",
    supabaseUrl: stripTrailingSlash(process.env.SUPABASE_URL),
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  },
  settings: {
    supabaseUrl: stripTrailingSlash(process.env.SUPABASE_URL),
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  },
  rateLimitPerMinute: Number(process.env.RATE_LIMIT_PER_MINUTE || 10),
};

if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
  throw new Error("PORT must be a valid TCP port.");
}
if (!Number.isInteger(config.rateLimitPerMinute) || config.rateLimitPerMinute < 1) {
  throw new Error("RATE_LIMIT_PER_MINUTE must be a positive integer.");
}
if (!config.ai.models.length) throw new Error("KAIROS_MODELS must contain at least one model ID.");
if (config.allowedNumbers.some((number) => !/^\d{10,15}$/.test(number))) {
  throw new Error("ALLOWED_PHONE_NUMBERS must contain valid international numbers using digits only.");
}
if (config.memory.enabled && (!config.memory.supabaseUrl || !config.memory.serviceRoleKey)) {
  throw new Error("Memory is enabled but SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.");
}

export default config;
