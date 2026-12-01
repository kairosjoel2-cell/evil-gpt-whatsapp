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

export async function downloadWhatsAppImage({ accessToken, graphApiVersion, mediaId, maxBytes = 5 * 1024 * 1024 }) {
  const metadataResponse = await fetch(`${apiBase(graphApiVersion)}/${encodeURIComponent(mediaId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  const metadata = await metadataResponse.json().catch(() => ({}));
  if (!metadataResponse.ok || !metadata.url) {
    throw new Error(metadata?.error?.message || "Unable to retrieve WhatsApp image metadata.");
  }

  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowedTypes.has(metadata.mime_type)) {
    throw new Error("Unsupported image format. Please send a JPG, PNG or WebP image.");
  }
  if (Number(metadata.file_size) > maxBytes) {
    throw new Error("That image is too large. Please send an image under 5 MB.");
  }

  const imageResponse = await fetch(metadata.url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!imageResponse.ok) throw new Error("Unable to download the WhatsApp image.");
  const bytes = Buffer.from(await imageResponse.arrayBuffer());
  if (bytes.length > maxBytes) throw new Error("That image is too large. Please send an image under 5 MB.");

  return {
    mimeType: metadata.mime_type,
    dataUrl: `data:${metadata.mime_type};base64,${bytes.toString("base64")}`,
  };
}
