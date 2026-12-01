export function extractIncomingMessages(payload) {
  const messages = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const value = change?.value;
      for (const message of value?.messages || []) {
        if (message?.type !== "text") continue;
        const text = message?.text?.body?.trim();
        const from = String(message?.from || "").replace(/\\D/g, "");
        if (from && text) messages.push({ id: message.id, from, text });
      }
    }
  }
  return messages;
}
