const os = require("os");
const crypto = require("crypto");
const axios = require("axios");
const QRCode = require("qrcode");
const sharp = require("sharp");
const { downloadMediaMessage, getContentType } = require("@whiskeysockets/baileys");
const pino = require("pino");
const { version } = require("../../package.json");
const API_URL = process.env.API_URL || "https://evil-engine-ui.vercel.app/api/generate";
const commands = {};

function mediaTarget(msg) {
  let message = msg.message || {};
  if (message.ephemeralMessage?.message) message = message.ephemeralMessage.message;
  if (message.imageMessage || message.stickerMessage) {
    return { message, key: msg.key };
  }
  const type = getContentType(message);
  const context = message[type]?.contextInfo;
  let quoted = context?.quotedMessage;
  if (!quoted) return null;
  if (quoted.ephemeralMessage?.message) quoted = quoted.ephemeralMessage.message;
  return {
    message: quoted,
    key: {
      remoteJid: msg.key.remoteJid,
      id: context.stanzaId,
      participant: context.participant,
      fromMe: false
    }
  };
}

async function downloadTarget(sock, target) {
  if (!target?.message) throw new Error("Reply to an image or sticker first.");
  return downloadMediaMessage(
    { key: target.key, message: target.message },
    "buffer",
    {},
    { logger: pino({ level: "silent" }), reuploadRequest: sock.updateMediaMessage }
  );
}

const add = (names, config) => names.forEach(name => commands[name] = config);

function calculate(expression) {
  if (!expression || expression.length > 90) throw new Error("Enter a calculation under 90 characters.");
  const tokens = expression.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[()+\-*/%^]/gi) || [];
  if (tokens.join("") !== expression.replace(/\s+/g, "")) throw new Error("Only numbers, brackets and + - * / % ^ are supported.");
  let i = 0;
  const peek = () => tokens[i];
  const take = () => tokens[i++];
  function primary() {
    const t = take();
    if (t === "(") {
      const value = sum();
      if (take() !== ")") throw new Error("Missing closing bracket.");
      return value;
    }
    const n = Number(t);
    if (!Number.isFinite(n)) throw new Error("Invalid number.");
    return n;
  }
  function power() {
    let left = primary();
    if (peek() === "^") { take(); left = left ** unary(); }
    return left;
  }
  function unary() {
    if (peek() === "+") { take(); return unary(); }
    if (peek() === "-") { take(); return -unary(); }
    return power();
  }
  function product() {
    let value = unary();
    while (["*", "/", "%"].includes(peek())) {
      const op = take(), right = unary();
      if ((op === "/" || op === "%") && right === 0) throw new Error("Cannot divide by zero.");
      value = op === "*" ? value * right : op === "/" ? value / right : value % right;
    }
    return value;
  }
  function sum() {
    let value = product();
    while (peek() === "+" || peek() === "-") {
      const op = take(), right = product();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }
  const result = sum();
  if (i !== tokens.length || !Number.isFinite(result)) throw new Error("Invalid or out-of-range calculation.");
  return result;
}

add(["menu", "help"], { description: "Show command menu", run: async ({ sock, jid, prefix }) => {
  const groups = {
    "BOT": ["menu — command list", "alive — bot status", "ping — response speed", "runtime — uptime and memory", "owner — owner contact"],
    "SMART TOOLS": ["calc <expression> — safe calculator", "define <word> — dictionary lookup", "weather <city> — live weather", "qr <text> — create a QR code", "uuid — generate a unique ID", "choose A | B | C — random picker", "quote — original motivation"],
    "AI & LANGUAGE": ["ai <question> — ask the AI assistant", "translate from|to|text — translate text"],
    "MEDIA": ["sticker — turn a replied image into a sticker", "toimg — convert a replied sticker to PNG"],
    "GROUP": ["groupinfo — group details", "admins — list group admins", "poll question | option 1 | option 2 — create a poll"],
    "SETTINGS": ["prefix <symbol> — change this chat prefix", "welcome on|off — toggle group welcomes"]
  };
  const body = Object.entries(groups).map(([title, items]) => `*━━ ${title} ━━*\n${items.map(x => prefix + x).join("\n")}`).join("\n\n");
  await sock.sendMessage(jid, { text: `╭━━━〔 *KAIROS MD* 〕━━━╮\n│ Advanced WhatsApp assistant\n╰━━━━━━━━━━━━━━━━━━╯\n\n${body}\n\n_Prefix: ${prefix}_\n_Build: ${version}_` });
}});
add(["alive"], { description: "Check bot status", run: async ({ sock, jid }) => sock.sendMessage(jid, { text: "KAIROS MD is online and ready. 💙" }) });
add(["ping"], { description: "Check response time", run: async ({ sock, jid, msg }) => {
  const start = Date.now();
  const sent = await sock.sendMessage(jid, { text: "Pinging..." }, { quoted: msg });
  await sock.sendMessage(jid, { text: `Pong! ${Date.now() - start}ms` }, { quoted: sent });
}});
add(["runtime"], { description: "Show uptime and system usage", run: async ({ sock, jid }) => {
  const uptime = process.uptime();
  const fmt = n => `${Math.floor(n / 3600)}h ${Math.floor(n % 3600 / 60)}m ${Math.floor(n % 60)}s`;
  await sock.sendMessage(jid, { text: `*KAIROS MD SYSTEM*\nUptime: ${fmt(uptime)}\nNode: ${process.version}\nPlatform: ${os.platform()}\nMemory: ${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB` });
}});
add(["owner"], { description: "Show owner contact", run: async ({ sock, jid }) => {
  const number = process.env.OWNER_NUMBER;
  await sock.sendMessage(jid, { text: number ? `Bot owner: https://wa.me/${number.replace(/\D/g, "")}` : "Owner contact has not been configured yet." });
}});
add(["groupinfo"], { description: "Show group details", groupOnly: true, run: async ({ sock, jid, metadata }) => {
  const admins = metadata?.participants?.filter(p => p.admin).length || 0;
  await sock.sendMessage(jid, { text: `*GROUP INFORMATION*\nName: ${metadata?.subject || "Unknown"}\nMembers: ${metadata?.participants?.length || 0}\nAdmins: ${admins}\nID: ${jid}` });
}});
add(["admins"], { description: "List group admins", groupOnly: true, run: async ({ sock, jid, metadata }) => {
  const admins = metadata?.participants?.filter(p => p.admin) || [];
  await sock.sendMessage(jid, { text: `*GROUP ADMINS*\n${admins.map((p, i) => `${i + 1}. @${p.id.split("@")[0]}`).join("\n") || "No admins found."}`, mentions: admins.map(p => p.id) });
}});
add(["prefix"], { description: "Change chat command prefix", adminOnly: true, run: async ({ sock, jid, args, updateChat }) => {
  const next = args[0];
  if (!next || next.length > 2 || /\s/.test(next)) return sock.sendMessage(jid, { text: "Usage: .prefix !" });
  await updateChat(jid, { prefix: next });
  await sock.sendMessage(jid, { text: `Command prefix changed to ${next}` });
}});
add(["welcome"], { description: "Toggle group welcome messages", groupOnly: true, adminOnly: true, run: async ({ sock, jid, args, updateChat }) => {
  const value = (args[0] || "").toLowerCase();
  if (!["on", "off"].includes(value)) return sock.sendMessage(jid, { text: "Usage: .welcome on|off" });
  await updateChat(jid, { welcome: value === "on" });
  await sock.sendMessage(jid, { text: `Welcome messages: ${value}` });
}});
add(["calc", "calculate"], { description: "Evaluate a safe arithmetic expression", run: async ({ sock, jid, args }) => {
  try {
    const result = calculate(args.join(""));
    await sock.sendMessage(jid, { text: `🧮 ${args.join(" ")} = *${Number(result.toPrecision(12))}*` });
  } catch (error) { await sock.sendMessage(jid, { text: error.message }); }
}});
add(["qr"], { description: "Generate a QR code", run: async ({ sock, jid, args }) => {
  const value = args.join(" ").trim();
  if (!value || value.length > 1800) return sock.sendMessage(jid, { text: "Usage: .qr text-or-link (maximum 1800 characters)" });
  const data = await QRCode.toBuffer(value, { type: "png", width: 640, margin: 2 });
  await sock.sendMessage(jid, { image: data, caption: "Your KAIROS MD QR code." });
}});
add(["uuid"], { description: "Generate a unique identifier", run: async ({ sock, jid }) => {
  await sock.sendMessage(jid, { text: `*UUID*\n${crypto.randomUUID()}` });
}});
add(["choose", "pick"], { description: "Choose randomly from options", run: async ({ sock, jid, args }) => {
  const choices = args.join(" ").split("|").map(x => x.trim()).filter(Boolean).slice(0, 30);
  if (choices.length < 2) return sock.sendMessage(jid, { text: "Usage: .choose rice | pasta | yam" });
  const chosen = choices[crypto.randomInt(choices.length)];
  await sock.sendMessage(jid, { text: `🎯 I choose: *${chosen}*` });
}});
add(["define", "meaning"], { description: "Look up a word in the dictionary", run: async ({ sock, jid, args }) => {
  const word = args.join(" ").trim();
  if (!/^[a-zA-Z -]{1,50}$/.test(word)) return sock.sendMessage(jid, { text: "Usage: .define word" });
  try {
    const { data } = await axios.get(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, { timeout: 9000 });
    const entry = data[0];
    const meanings = (entry.meanings || []).slice(0, 2).map(m => {
      const definition = m.definitions?.[0]?.definition || "No definition available";
      return `* ${m.partOfSpeech}*\n${definition}`;
    });
    await sock.sendMessage(jid, { text: `📖 *${entry.word}*\n${meanings.join("\n\n") || "No definition found."}` });
  } catch {
    await sock.sendMessage(jid, { text: "I couldn't find that word. Check the spelling and try again." });
  }
}});
add(["weather"], { description: "Get current weather by city", run: async ({ sock, jid, args }) => {
  const city = args.join(" ").trim();
  if (!city || city.length > 80) return sock.sendMessage(jid, { text: "Usage: .weather Lagos" });
  try {
    const geo = await axios.get("https://geocoding-api.open-meteo.com/v1/search", { params: { name: city, count: 1, language: "en", format: "json" }, timeout: 9000 });
    const place = geo.data.results?.[0];
    if (!place) return sock.sendMessage(jid, { text: `I couldn't find "${city}". Try a nearby city name.` });
    const forecast = await axios.get("https://api.open-meteo.com/v1/forecast", { params: { latitude: place.latitude, longitude: place.longitude, current: "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m", timezone: "auto" }, timeout: 9000 });
    const current = forecast.data.current;
    const descriptions = {0:"Clear sky",1:"Mainly clear",2:"Partly cloudy",3:"Overcast",45:"Fog",48:"Depositing rime fog",51:"Light drizzle",53:"Drizzle",55:"Dense drizzle",61:"Slight rain",63:"Moderate rain",65:"Heavy rain",71:"Slight snow",73:"Moderate snow",75:"Heavy snow",80:"Rain showers",81:"Moderate rain showers",82:"Violent rain showers",95:"Thunderstorm"};
    await sock.sendMessage(jid, { text: `🌦️ *WEATHER — ${place.name}, ${place.country}*\nCondition: ${descriptions[current.weather_code] || "Current conditions"}\nTemperature: ${current.temperature_2m}°C\nFeels like: ${current.apparent_temperature}°C\nHumidity: ${current.relative_humidity_2m}%\nWind: ${current.wind_speed_10m} km/h\nRain: ${current.precipitation} mm` });
  } catch {
    await sock.sendMessage(jid, { text: "Weather service is unavailable right now. Try again shortly." });
  }
}});
add(["poll"], { description: "Create a WhatsApp poll", run: async ({ sock, jid, args }) => {
  const parts = args.join(" ").split("|").map(x => x.trim()).filter(Boolean);
  const question = parts.shift();
  if (!question || parts.length < 2 || parts.length > 12) return sock.sendMessage(jid, { text: "Usage: .poll Best day? | Monday | Wednesday | Friday" });
  if (question.length > 200 || parts.some(x => x.length > 100)) return sock.sendMessage(jid, { text: "Keep the question under 200 characters and each option under 100." });
  await sock.sendMessage(jid, { poll: { name: question, values: parts, selectableCount: 1 } });
}});
add(["quote"], { description: "Send an original motivational line", run: async ({ sock, jid }) => {
  const quotes = [
    "Small steps, repeated consistently, can change the direction of a life.",
    "Build quietly. Let the quality of your work introduce you.",
    "Discipline is choosing what matters over what is easiest right now.",
    "You do not need a perfect start. You need an honest one.",
    "Progress becomes visible after patience has done its work."
  ];
  await sock.sendMessage(jid, { text: `✦ ${quotes[crypto.randomInt(quotes.length)]}\n\n— KAIROS MD` });
}});

add(["sticker", "s"], { description: "Convert a replied image to a sticker", run: async ({ sock, jid, msg }) => {
  const target = mediaTarget(msg);
  if (!target || !target.message.imageMessage) return sock.sendMessage(jid, { text: "Reply to an image with .sticker. Image stickers are supported in this build." }, { quoted: msg });
  const input = await downloadTarget(sock, target);
  const sticker = await sharp(input).rotate().resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 82 }).toBuffer();
  await sock.sendMessage(jid, { sticker }, { quoted: msg });
}});
add(["sprem"], { description: "Create an enhanced premium-style sticker", run: async ({ sock, jid, msg }) => {
  const target = mediaTarget(msg);
  if (!target || !target.message.imageMessage) {
    return sock.sendMessage(jid, { text: "Reply to an image with .sprem to create a premium-style sticker." }, { quoted: msg });
  }
  const input = await downloadTarget(sock, target);
  if (input.length > 12 * 1024 * 1024) {
    return sock.sendMessage(jid, { text: "That image is too large. Please use an image under 12 MB." }, { quoted: msg });
  }
  const sticker = await sharp(input)
    .rotate()
    .resize(512, 512, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      withoutEnlargement: false
    })
    .modulate({ saturation: 1.08 })
    .normalise()
    .sharpen({ sigma: 0.8 })
    .webp({ quality: 92, effort: 6 })
    .toBuffer();
  await sock.sendMessage(jid, { sticker }, { quoted: msg });
}});

add(["toimg", "toimage"], { description: "Convert a replied sticker to PNG", run: async ({ sock, jid, msg }) => {
  const target = mediaTarget(msg);
  if (!target || !target.message.stickerMessage) return sock.sendMessage(jid, { text: "Reply to a sticker with .toimg." }, { quoted: msg });
  const input = await downloadTarget(sock, target);
  const image = await sharp(input).png().toBuffer();
  await sock.sendMessage(jid, { image, caption: "Converted to PNG by KAIROS MD." }, { quoted: msg });
}});


add(["ai", "ask"], { description: "Ask the configured AI assistant", run: async ({ sock, jid, args }) => {
  const prompt = args.join(" ").trim();
  if (!prompt || prompt.length > 1500) return sock.sendMessage(jid, { text: "Usage: .ai your question (maximum 1500 characters)" });
  try {
    const { data } = await axios.post(API_URL, { prompt }, { timeout: 25000 });
    const answer = String(data.response || data.answer || "").trim();
    if (!answer) throw new Error("Empty AI response");
    await sock.sendMessage(jid, { text: answer.slice(0, 3800) });
  } catch {
    await sock.sendMessage(jid, { text: "The AI service is unavailable or returned an empty response. Try again later." });
  }
}});
add(["translate", "tr"], { description: "Translate text between languages", run: async ({ sock, jid, args }) => {
  const parts = args.join(" ").split("|").map(x => x.trim());
  if (parts.length < 3 || !/^[a-z]{2,5}$/i.test(parts[0]) || !/^[a-z]{2,5}$/i.test(parts[1]) || !parts.slice(2).join(" | ").trim()) {
    return sock.sendMessage(jid, { text: "Usage: .translate en | fr | Good morning" });
  }
  const [from, to] = parts;
  const source = parts.slice(2).join(" | ");
  if (source.length > 800) return sock.sendMessage(jid, { text: "Please keep text under 800 characters." });
  try {
    const { data } = await axios.get("https://api.mymemory.translated.net/get", { params: { q: source, langpair: from + "|" + to }, timeout: 12000 });
    const translated = data.responseData?.translatedText;
    if (!translated) throw new Error("No translation");
    await sock.sendMessage(jid, { text: "🌐 *" + from.toUpperCase() + " → " + to.toUpperCase() + "*\n" + translated });
  } catch {
    await sock.sendMessage(jid, { text: "Translation failed. Check the language codes and try again." });
  }
}});

module.exports = commands;
