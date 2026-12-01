import { experimental_transcribe as transcribe } from "ai";
import { gateway } from "@ai-sdk/gateway";

export async function transcribeVoiceNote({
  audio,
  model = "openai/gpt-transcribe",
  transcribeImpl = transcribe,
  modelFactory = (modelId) => gateway.transcriptionModel(modelId),
}) {
  if (!audio || audio.length === 0) throw new Error("The voice note is empty.");
  const result = await transcribeImpl({
    model: modelFactory(model),
    audio,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(60000),
  });
  const text = String(result?.text || "").trim();
  if (!text) throw new Error("I couldn't make out the speech in that voice note. Please try sending it again.");
  return { text, language: result.language || null, durationInSeconds: result.durationInSeconds ?? null };
}
