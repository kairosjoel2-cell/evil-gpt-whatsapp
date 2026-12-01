import { createHmac, timingSafeEqual } from "node:crypto";
import { extractIncomingMessages } from "./messages.js";

export function verifyWebhookSignature(rawBody, signatureHeader, appSecret) {
  if (!signatureHeader || !appSecret) return false;
  const expected = `sha256=${createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  const actualBuffer = Buffer.from(signatureHeader);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

export function verifyWebhookChallenge(url, verifyToken) {
  const params = new URL(url, "http://localhost").searchParams;
  return params.get("hub.mode") === "subscribe" &&
    params.get("hub.verify_token") === verifyToken
    ? params.get("hub.challenge")
    : null;
}

export { extractIncomingMessages };
