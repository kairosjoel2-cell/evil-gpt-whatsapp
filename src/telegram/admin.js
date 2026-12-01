export function createTelegramAdmin({
  enabled,
  botToken,
  adminChatId,
  initialModels = [],
  settingsStore = null,
  fetchImpl = fetch,
}) {
  const defaultModels = [...initialModels];
  let activeModels = [...initialModels];
  const ready = Boolean(enabled && botToken && adminChatId);
  const persistenceReady = Boolean(settingsStore?.ready);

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

  async function persist(nextModels) {
    if (!persistenceReady) return false;
    await settingsStore.setModels(nextModels);
    return true;
  }

  async function initialize() {
    if (!ready || !persistenceReady) return;
    const saved = await settingsStore.getModels();
    if (Array.isArray(saved) && saved.length > 0) {
      const allowed = new Set(defaultModels);
      const safeModels = [...new Set(saved.filter((model) => typeof model === "string" && allowed.has(model)))];
      if (safeModels.length > 0) activeModels = safeModels;
    }
  }

  async function handleUpdate(update) {
    if (!ready) return;
    const message = update?.message;
    const chatId = String(message?.chat?.id ?? "");
    const senderId = String(message?.from?.id ?? "");
    const text = message?.text?.trim() || "";

    if (!text || chatId !== adminChatId || senderId !== adminChatId) return;

    const [command, argument] = text.split(/\\s+/, 2);
    if (command === "/start" || command === "/help") {
      await sendMessage(chatId,
        "KAIROS Admin\n/status — service and model status\n/models or /fallbacks — configured fallback order\n/use 2 — move a model to primary\n/resetmodels — restore the environment default order");
      return;
    }

    if (command === "/status") {
      await sendMessage(chatId,
        `KAIROS admin is connected.\nConfigured models: ${activeModels.length}\nPrimary model: ${activeModels[0] || "none"}\nModel preferences: ${persistenceReady ? "persistent storage configured" : "runtime only"}`);
      return;
    }

    if (command === "/models" || command === "/fallbacks") {
      const list = activeModels.map((model, index) => `${index + 1}. ${model}`).join("\n");
      await sendMessage(chatId, `AI model fallback order:\n${list}\n${persistenceReady ? "Changes are saved across restarts." : "Changes last until the service restarts."}`);
      return;
    }

    if (command === "/use") {
      const index = Number(argument);
      if (!Number.isInteger(index) || index < 1 || index > activeModels.length) {
        await sendMessage(chatId, "Usage: /use 2 — choose a model number shown by /models.");
        return;
      }
      const nextModels = [...activeModels];
      const [selected] = nextModels.splice(index - 1, 1);
      nextModels.unshift(selected);
      try {
        const persisted = await persist(nextModels);
        activeModels = nextModels;
        await sendMessage(chatId,
          `Primary model changed to: ${selected}\nThe remaining models are kept as fallbacks.${persisted ? "\nSaved permanently." : "\nThis change lasts until the service restarts; configure Supabase settings storage to keep it."}`);
      } catch (error) {
        await sendMessage(chatId, `Couldn't save the model preference, so the active order was not changed. Check the Supabase kairos_settings table. Details: ${error.message}`);
      }
      return;
    }

    if (command === "/resetmodels") {
      try {
        const persisted = await persist(defaultModels);
        activeModels = [...defaultModels];
        await sendMessage(chatId,
          `Model order restored to the environment defaults.\n${persisted ? "Saved permanently." : "This reset lasts until the service restarts."}`);
      } catch (error) {
        await sendMessage(chatId, `Couldn't save the reset. The active model order was not changed. Details: ${error.message}`);
      }
      return;
    }

    await sendMessage(chatId, "Unknown command. Send /help to see available admin commands.");
  }

  return { ready, persistenceReady, initialize, handleUpdate, getModels };
}
