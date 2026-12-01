import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { extractIncomingMessages } from "../src/whatsapp/messages.js";
import { verifyWebhookChallenge, verifyWebhookSignature } from "../src/whatsapp/webhook.js";

test("extracts text messages and ignores unsupported message types", () => {
  const payload = { entry: [{ changes: [{ value: { messages: [
    { id: "m1", from: "2348012345678", type: "text", text: { body: "Hello KAIROS" } },
    { id: "m2", from: "2348012345678", type: "image" },
  ] } }] }] };
  assert.deepEqual(extractIncomingMessages(payload), [
    { id: "m1", from: "2348012345678", text: "Hello KAIROS" },
  ]);
});

test("verifies the Meta webhook challenge only for the correct token", () => {
  assert.equal(verifyWebhookChallenge("/webhook?hub.mode=subscribe&hub.verify_token=secret&hub.challenge=abc", "secret"), "abc");
  assert.equal(verifyWebhookChallenge("/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc", "secret"), null);
});

test("verifies webhook HMAC signatures", () => {
  const body = Buffer.from("{\"object\":\"whatsapp_business_account\"}");
  const secret = "test-secret";
  const signature = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  assert.equal(verifyWebhookSignature(body, signature, secret), true);
  assert.equal(verifyWebhookSignature(body, "sha256=invalid", secret), false);
});
