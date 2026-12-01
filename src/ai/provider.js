const GATEWAY_URL = "https://ai-gateway.vercel.sh/v1/chat/completions";

export async function generateReply({
  apiKey,
  models,
  systemPrompt,
  userText,
  userContent,
  history = [],
  fetchImpl = fetch,
  gatewayUrl = GATEWAY_URL,
}) {
  const messages = [
    { role: "system", content: systemPrompt },
    ...history.map(({ role, content }) => ({ role, content })),
    { role: "user", content: userContent || userText },
  ];

  const failures = [];
  for (const model of models) {
    try {
      const response = await fetchImpl(gatewayUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model, messages, temperature: 0.7 }),
        signal: AbortSignal.timeout(45000),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = payload?.error?.message || payload?.message || `Gateway returned HTTP ${response.status}`;
        throw new Error(detail);
      }

      const content = payload?.choices?.[0]?.message?.content;
      const answer = typeof content === "string"
        ? content.trim()
        : Array.isArray(content)
          ? content.map((part) => part?.text || "").join("").trim()
          : "";

      if (!answer) throw new Error("The selected model returned an empty response.");
      return { text: answer, model };
    } catch (error) {
      failures.push({ model, message: error?.message || "Unknown provider error" });
      console.error(`[AI] Model attempt failed: ${model} — ${error?.message || "unknown error"}`);
    }
  }

  const error = new Error("All configured AI models failed.");
  error.failures = failures;
  throw error;
}
