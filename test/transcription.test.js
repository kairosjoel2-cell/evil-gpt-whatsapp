import test from "node:test";
import assert from "node:assert/strict";
import { transcribeVoiceNote } from "../src/ai/transcription.js";

test("transcribes voice-note bytes through the configured gateway model", async () => {
  let request;
  const result = await transcribeVoiceNote({
    audio: Buffer.from("audio-bytes"),
    model: "openai/gpt-transcribe",
    modelFactory: (id) => ({ id }),
    transcribeImpl: async (options) => {
      request = options;
      return { text: "Hello KAIROS", language: "en", durationInSeconds: 2.4 };
    },
  });

  assert.equal(request.model.id, "openai/gpt-transcribe");
  assert.equal(Buffer.from(request.audio).toString(), "audio-bytes");
  assert.equal(result.text, "Hello KAIROS");
  assert.equal(result.language, "en");
  assert.equal(result.durationInSeconds, 2.4);
});

test("rejects an empty voice note", async () => {
  await assert.rejects(
    transcribeVoiceNote({ audio: Buffer.alloc(0), transcribeImpl: async () => ({ text: "unused" }) }),
    /voice note is empty/i,
  );
});

test("rejects an empty transcription", async () => {
  await assert.rejects(
    transcribeVoiceNote({
      audio: Buffer.from("audio"),
      modelFactory: () => ({}),
      transcribeImpl: async () => ({ text: "   " }),
    }),
    /couldn't make out the speech/i,
  );
});
