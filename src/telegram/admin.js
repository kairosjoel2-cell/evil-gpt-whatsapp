export function createTelegramAdmin({ enabled, botToken, adminChatId, initialModels = [], fetchImpl = fetch }) {
  let activeModels = [...initialModels];
  const ready = Boolean(enabled && botToken && adminChatId);

  async function sendMessage(chatId, text) {
    const response = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 4000) }),
      signal: AbortSignal.timeout(12000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok === false) {
      throw new Error(payload?.description || `Telegram API returned HTTP ${response.status}`);
    }
  }

  function getModels() {
    return [...activeModels];
  }

  async function handleUpdate(update) {
    if (!ready) return;
    const message = update?.message;
    const chatId = String(message?.chat?.id ?? "");
    const senderId = String(message?.from?.id ?? "");
    const text = message?.text?.trim() || "";

    if (!text || chatId !== adminChatId || senderId !== adminChatId) return;

    const [command, argument] = text.split(/\s+/, 2);
    if (command === "/start" || command === "/help") {
      await sendMessage(chatId, "KAIROS Admin\n/status — service and model status\n/models — configured models\n/use 2 — move model 2 to the front of the fallback order");
      return;
    }

    if (command === "/status") {
      await sendMessage(chatId, `KAIROS admin is connected.\nConfigured models: ${activeModels.length}\nPrimary model: ${activeModels[0] || "none"}`);
      return;
    }

    if (command === "/models") {
      const list = activeModels.map((model, index) => `${index + 1}. ${model}`).join("\n");
      await sendMessage(chatId, `AI model fallback order:\n${list}`);
      return;
    }

    if (command === "/use") {
      const index = Number(argument);
      if (!Number.isInteger(index) || index < 1 || index > activeModels.length) {
        await sendMessage(chatId, "Usage: /use 2 — choose a model number shown by /models.");
        return;
      }
      const [selected] = activeModels.splice(index - 1, 1);
      activeModels.unshift(selected);
      await sendMessage(chatId, `Primary model changed to: ${selected}\nThe remaining models are kept as fallbacks.`);
      return;
    }

    await sendMessage(chatId, "Unknown command. Send /help to see available admin commands.");
  }

  return { ready, handleUpdate, getModels };
}
