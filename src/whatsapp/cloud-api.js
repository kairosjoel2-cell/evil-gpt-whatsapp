export async function sendWhatsAppText({ accessToken, phoneNumberId, graphApiVersion, to, text }) {
  const url = `https://graph.facebook.com/${graphApiVersion}/${phoneNumberId}/messages`;
  const response = await fetch(url, {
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
