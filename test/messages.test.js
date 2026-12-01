import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { extractIncomingMessages } from "../src/whatsapp/messages.js";
import { verifyWebhookChallenge, verifyWebhookSignature } from "../src/whatsapp/webhook.js";

test("extracts text messages and ignores unsupported message types", () => {
  const payload = { entry: [{ changes: [{ value: { messages: [
    { id: "m1", from: "2348012345678", type: "text", text: { body: "Hello KAIROS" } },
    { id: "m2", from: "2348012345678", type: "video", video: { id: "video-id" } },
  ] } }] }] };
  assert.deepEqual(extractIncomingMessages(payload), [
    { id: "m1", from: "2348012345678", type: "text", text: "Hello KAIROS" },
  ]);
});

test("extracts supported image messages and captions", () => {
  const payload = { entry: [{ changes: [{ value: { messages: [
    { id: "img1", from: "2348012345678", type: "image", image: { id: "media-123", mime_type: "image/png", caption: "What is this?" } },
  ] } }] }] };
  assert.deepEqual(extractIncomingMessages(payload), [
    { id: "img1", from: "2348012345678", type: "image", mediaId: "media-123", mimeType: "image/png", caption: "What is this?" },
  ]);
});


test("extracts WhatsApp voice notes with their media metadata", () => {
  const payload = { entry: [{ changes: [{ value: { messages: [
    { id: "voice1", from: "2348012345678", type: "audio", audio: { id: "voice-media", mime_type: "audio/ogg; codecs=opus", voice: true } },
  ] } }] }] };
  assert.deepEqual(extractIncomingMessages(payload), [
    { id: "voice1", from: "2348012345678", type: "audio", mediaId: "voice-media", mimeType: "audio/ogg; codecs=opus" },
  ]);
});

test("extracts incoming PDF document metadata", () => {
  const payload = { entry: [{ changes: [{ value: { messages: [
    { id: "doc1", from: "2348012345678", type: "document", document: {
      id: "pdf-media", mime_type: "application/pdf", filename: "report.pdf", caption: "Summarise this",
    } },
  ] } }] }] };
  assert.deepEqual(extractIncomingMessages(payload), [
    { id: "doc1", from: "2348012345678", type: "document", mediaId: "pdf-media", mimeType: "application/pdf", filename: "report.pdf", caption: "Summarise this" },
  ]);
});

test("verifies the Meta webhook challenge only for the correct token", () => {
  assert.equal(verifyWebhookChallenge("/webhook?hub.mode=subscribe&hub.verify_token=secret&hub.challenge=abc", "secret"), "abc");
  assert.equal(verifyWebhookChallenge("/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc", "secret"), null);
});

test("verifies webhook HMAC signatures", () => {
  const body = Buffer.from('{"object":"whatsapp_business_account"}');
  const secret = "test-secret";
  const signature = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  assert.equal(verifyWebhookSignature(body, signature, secret), true);
  assert.equal(verifyWebhookSignature(body, "sha256=invalid", secret), false);
});
