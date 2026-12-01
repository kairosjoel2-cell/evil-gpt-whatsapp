import test from "node:test";
import assert from "node:assert/strict";
import { generateReply } from "../src/ai/provider.js";

test("tries the next configured provider model after a failure", async () => {
  const attempted = [];
  const fetchImpl = async (_url, options) => {
    const request = JSON.parse(options.body);
    attempted.push(request.model);
    if (request.model === "provider/primary") {
      return new Response(JSON.stringify({ error: { message: "temporarily unavailable" } }), { status: 503 });
    }
    return new Response(JSON.stringify({
      choices: [{ message: { content: "KAIROS is online." } }],
    }), { status: 200 });
  };

  const result = await generateReply({
    apiKey: "test-key",
    models: ["provider/primary", "provider/fallback"],
    systemPrompt: "Be helpful.",
    userText: "Are you there?",
    fetchImpl,
    gatewayUrl: "https://gateway.test/v1/chat/completions",
  });

  assert.deepEqual(attempted, ["provider/primary", "provider/fallback"]);
  assert.deepEqual(result, { text: "KAIROS is online.", model: "provider/fallback" });
});

test("passes multimodal image content to the selected model", async () => {
  let sentMessages;
  const fetchImpl = async (_url, options) => {
    sentMessages = JSON.parse(options.body).messages;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "This image shows a landscape." } }],
    }), { status: 200 });
  };
  const userContent = [
    { type: "text", text: "Describe this." },
    { type: "image_url", image_url: { url: "data:image/jpeg;base64,ZmFrZQ==", detail: "auto" } },
  ];

  const result = await generateReply({
    apiKey: "test-key",
    models: ["provider/vision-model"],
    systemPrompt: "Describe images.",
    userText: "Describe this.",
    userContent,
    fetchImpl,
    gatewayUrl: "https://gateway.test/v1/chat/completions",
  });

  assert.equal(sentMessages.at(-1).content[1].image_url.url, "data:image/jpeg;base64,ZmFrZQ==");
  assert.equal(result.text, "This image shows a landscape.");
});
