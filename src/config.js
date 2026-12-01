const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const csv = (value = "") => value.split(",").map((item) => item.trim()).filter(Boolean);
const digitsOnly = (value) => value.split("").filter((char) => char >= "0" && char <= "9").join("");
const stripTrailingSlash = (value) => value?.endsWith("/") ? value.slice(0, -1) : value;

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
    systemPrompt: process.env.KAIROS_SYSTEM_PROMPT ||
      "You are KAIROS, a thoughtful, capable personal AI assistant. Be accurate, clear, respectful, and concise. If you are unsure, say so. Never claim to have performed an action you did not perform.",
  },
  allowedNumbers: csv(required("ALLOWED_PHONE_NUMBERS")).map(digitsOnly),
  memory: {
    enabled: process.env.MEMORY_FEATURE_ENABLED === "true",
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
if (config.allowedNumbers.some((number) => !/^\d{10,15}$/.test(number))) {
  throw new Error("ALLOWED_PHONE_NUMBERS must contain valid international numbers using digits only.");
}
if (config.memory.enabled && (!config.memory.supabaseUrl || !config.memory.serviceRoleKey)) {
  throw new Error("Memory is enabled but SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.");
}

export default config;
