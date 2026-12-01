function apiBase(graphApiVersion) {
  return `https://graph.facebook.com/${graphApiVersion}`;
}

export async function sendWhatsAppText({ accessToken, phoneNumberId, graphApiVersion, to, text }) {
  const response = await fetch(`${apiBase(graphApiVersion)}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body: String(text).slice(0, 4000) },
    }),
    signal: AbortSignal.timeout(15000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `WhatsApp API returned HTTP ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

async function downloadWhatsAppMedia({
  accessToken,
  graphApiVersion,
  mediaId,
  allowedTypes,
  maxBytes,
  kind,
  fetchImpl = fetch,
}) {
  const metadataResponse = await fetchImpl(`${apiBase(graphApiVersion)}/${encodeURIComponent(mediaId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  const metadata = await metadataResponse.json().catch(() => ({}));
  if (!metadataResponse.ok || !metadata.url) {
    throw new Error(metadata?.error?.message || `Unable to retrieve WhatsApp ${kind} metadata.`);
  }

  const mimeType = String(metadata.mime_type || "").split(";")[0].trim().toLowerCase();
  if (!allowedTypes.has(mimeType)) {
    const message = kind === "image"
      ? "Unsupported image format. Please send a JPG, PNG or WebP image."
      : kind === "PDF document"
        ? "I can currently read PDF documents only."
        : "Unsupported voice-note format. Please send an OGG, MP3, MP4, WAV or WebM audio file.";
    throw new Error(message);
  }
  if (Number(metadata.file_size) > maxBytes) {
    throw new Error(`That ${kind} is too large. Please send a smaller file.`);
  }

  let mediaUrl;
  try {
    mediaUrl = new URL(metadata.url);
  } catch {
    throw new Error(`Invalid WhatsApp ${kind} download URL.`);
  }
  const trustedHost = mediaUrl.protocol === "https:" &&
    (mediaUrl.hostname === "lookaside.fbsbx.com" ||
      mediaUrl.hostname.endsWith(".fbsbx.com") ||
      mediaUrl.hostname.endsWith(".fbcdn.net"));
  if (!trustedHost) throw new Error(`Untrusted WhatsApp ${kind} download host.`);

  const mediaResponse = await fetchImpl(mediaUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!mediaResponse.ok) throw new Error(`Unable to download the WhatsApp ${kind}.`);
  const bytes = Buffer.from(await mediaResponse.arrayBuffer());
  if (bytes.length > maxBytes) throw new Error(`That ${kind} is too large. Please send a smaller file.`);

  return { mimeType, bytes };
}

export async function downloadWhatsAppImage(options) {
  const result = await downloadWhatsAppMedia({
    ...options,
    allowedTypes: new Set(["image/jpeg", "image/png", "image/webp"]),
    maxBytes: options.maxBytes || 5 * 1024 * 1024,
    kind: "image",
  });
  return {
    mimeType: result.mimeType,
    dataUrl: `data:${result.mimeType};base64,${result.bytes.toString("base64")}`,
  };
}

export async function downloadWhatsAppAudio(options) {
  return downloadWhatsAppMedia({
    ...options,
    allowedTypes: new Set([
      "audio/ogg",
      "audio/mpeg",
      "audio/mp4",
      "audio/mpga",
      "audio/wav",
      "audio/webm",
      "audio/flac",
    ]),
    maxBytes: options.maxBytes || 10 * 1024 * 1024,
    kind: "voice note",
  });
}

export async function downloadWhatsAppPdf(options) {
  return downloadWhatsAppMedia({
    ...options,
    allowedTypes: new Set(["application/pdf"]),
    maxBytes: options.maxBytes || 10 * 1024 * 1024,
    kind: "PDF document",
  });
}
