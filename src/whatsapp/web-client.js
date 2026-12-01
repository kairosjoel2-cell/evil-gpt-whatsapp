import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import whatsappWeb from "whatsapp-web.js";
const { Client, LocalAuth } = whatsappWeb;
import QRCode from "qrcode";

const MIME_TYPES = {
  image: new Set(["image/jpeg", "image/png", "image/webp"]),
  audio: new Set(["audio/ogg", "audio/mpeg", "audio/mp4", "audio/wav", "audio/webm", "audio/flac"]),
  pdf: new Set(["application/pdf"]),
};

export function createWhatsAppClient({ authPath, clientId = "kairos", onMessage = () => {} }) {
  const resolvedAuthPath = path.resolve(authPath);
  const pairingToken = randomBytes(24).toString("hex");
  let qr = null;
  let state = "starting";
  let ready = false;
  const publicBaseUrl = process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 3000}`;
  const normalizedBaseUrl = publicBaseUrl.endsWith("/") ? publicBaseUrl.slice(0, -1) : publicBaseUrl;

  const client = new Client({
    authStrategy: new LocalAuth({ clientId, dataPath: resolvedAuthPath }),
    puppeteer: {
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    },
    takeoverOnConflict: true,
    takeoverTimeoutMs: 0,
  });

  client.on("qr", (value) => {
    qr = value;
    state = "qr";
    console.log("[WHATSAPP] QR code ready. Open the protected pairing URL printed at startup.");
  });
  client.on("authenticated", () => {
    state = "authenticated";
    qr = null;
    console.log("[WHATSAPP] Session authenticated.");
  });
  client.on("ready", () => {
    ready = true;
    state = "connected";
    qr = null;
    console.log("[WHATSAPP] Client is ready.");
  });
  client.on("auth_failure", (message) => {
    ready = false;
    state = "auth_failure";
    console.error("[WHATSAPP] Authentication failed:", String(message).slice(0, 300));
  });
  client.on("disconnected", (reason) => {
    ready = false;
    state = "disconnected";
    qr = null;
    console.error("[WHATSAPP] Client disconnected:", String(reason).slice(0, 200));
  });
  client.on("change_state", (nextState) => {
    if (!ready) state = String(nextState).toLowerCase();
  });
  client.on("message", async (message) => {
    try {
      if (message.fromMe || !message.from || message.from === "status@broadcast" || message.from.endsWith("@g.us")) return;
      const contact = await message.getContact().catch(() => null);
      const from = String(contact?.number || message.from.split("@")[0]).replace(/\D/g, "");
      if (!/^\d{7,15}$/.test(from)) return;

      const type = message.type === "chat" || message.type === "text" ? "text"
        : message.type === "image" ? "image"
        : message.type === "audio" || message.type === "ptt" ? "audio"
        : message.type === "document" ? "document"
        : null;
      if (!type) return;

      await onMessage({
        id: message.id?._serialized || `${message.from}:${message.timestamp || Date.now()}`,
        from,
        chatId: message.from,
        type,
        text: type === "text" ? String(message.body || "").trim() : "",
        caption: String(message.body || "").trim(),
        filename: message.filename || "document.pdf",
        rawMessage: message,
      });
    } catch (error) {
      console.error("[WHATSAPP] Incoming message handler failed:", error.message);
    }
  });

  return {
    pairingToken,
    pairingUrl: `${normalizedBaseUrl}/pairing?token=${pairingToken}`,
    get ready() { return ready; },
    get state() { return state; },
    async initialize() {
      await mkdir(resolvedAuthPath, { recursive: true });
      await client.initialize();
    },
    async sendText(chatId, text) {
      if (!ready) throw new Error("WhatsApp is not connected.");
      return client.sendMessage(chatId, { text: String(text).slice(0, 4000) });
    },
    async downloadMedia(message, { kind, maxBytes }) {
      if (!message?.hasMedia || !MIME_TYPES[kind]) throw new Error("Unsupported or missing WhatsApp media.");
      const media = await message.downloadMedia();
      if (!media?.data || !media.mimetype) throw new Error("WhatsApp media could not be downloaded.");
      const mimeType = media.mimetype.split(";")[0].trim().toLowerCase();
      if (!MIME_TYPES[kind].has(mimeType)) {
        throw new Error(kind === "image" ? "Unsupported image. Send JPG, PNG or WebP."
          : kind === "pdf" ? "I can currently read PDF documents only."
          : "Unsupported voice-note format.");
      }
      const bytes = Buffer.from(media.data, "base64");
      if (bytes.length > maxBytes) throw new Error("That file is too large. Please send a smaller file.");
      return kind === "image"
        ? { mimeType, dataUrl: `data:${mimeType};base64,${bytes.toString("base64")}` }
        : { mimeType, bytes };
    },
    async getPairingQr() {
      if (!qr) return { qr: null, status: ready ? "WhatsApp is already connected." : "Waiting for a WhatsApp QR code. Refresh in a few seconds." };
      return { qr: await QRCode.toDataURL(qr, { margin: 2, width: 300 }), status: "Scan this code from WhatsApp → Linked devices → Link a device." };
    },
    async destroy() {
      ready = false;
      try { await client.destroy(); } catch (error) { console.error("[WHATSAPP] Shutdown error:", error.message); }
    },
  };
}
