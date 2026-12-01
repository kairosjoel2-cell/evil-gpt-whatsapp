export function extractIncomingMessages(payload) {
  const messages = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const value = change?.value;
      for (const message of value?.messages || []) {
        const from = String(message?.from || "").replace(/[^0-9]/g, "");
        if (!from || !message?.id) continue;

        if (message.type === "text") {
          const text = message.text?.body?.trim();
          if (text) messages.push({ id: message.id, from, type: "text", text });
        } else if (message.type === "image" && message.image?.id) {
          messages.push({
            id: message.id,
            from,
            type: "image",
            mediaId: message.image.id,
            mimeType: message.image.mime_type || "image/jpeg",
            caption: message.image.caption?.trim() || "",
          });
        } else if (message.type === "audio" && message.audio?.id) {
          messages.push({
            id: message.id,
            from,
            type: "audio",
            mediaId: message.audio.id,
            mimeType: message.audio.mime_type || "audio/ogg",
          });
        }
        else if (message.type === "document" && message.document?.id) {
          messages.push({
            id: message.id,
            from,
            type: "document",
            mediaId: message.document.id,
            mimeType: message.document.mime_type || "application/octet-stream",
            filename: message.document.filename || "document",
            caption: message.document.caption?.trim() || "",
          });
        }
      }
    }
  }
  return messages;
}
