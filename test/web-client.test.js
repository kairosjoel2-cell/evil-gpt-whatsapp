import test from "node:test";
import assert from "node:assert/strict";
import { createWhatsAppClient } from "../src/whatsapp/web-client.js";

test("creates a QR-paired WhatsApp Web client with a private pairing token", () => {
  const client = createWhatsAppClient({ authPath: ".test-auth", clientId: "test" });
  assert.equal(client.ready, false);
  assert.equal(client.state, "starting");
  assert.match(client.pairingUrl, /\/pairing\?token=[a-f0-9]{48}$/);
  assert.equal(client.pairingToken.length, 48);
});
