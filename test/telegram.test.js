import test from "node:test";
import assert from "node:assert/strict";
import { createTelegramAdmin } from "../src/telegram/admin.js";

test("rejects Telegram updates from non-admin chats and senders", async () => {
  let sends = 0;
  const admin = createTelegramAdmin({
    enabled: true,
    botToken: "test-token",
    adminChatId: "12345",
    initialModels: ["provider/one", "provider/two"],
    fetchImpl: async () => {
      sends += 1;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  await admin.handleUpdate({
    message: { chat: { id: 999 }, from: { id: 999 }, text: "/status" },
  });
  assert.equal(sends, 0);
});

test("allows the configured admin to move a model to primary", async () => {
  const sent = [];
  const admin = createTelegramAdmin({
    enabled: true,
    botToken: "test-token",
    adminChatId: "12345",
    initialModels: ["provider/one", "provider/two", "provider/three"],
    fetchImpl: async (_url, options) => {
      sent.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  await admin.handleUpdate({
    message: { chat: { id: 12345 }, from: { id: 12345 }, text: "/use 2" },
  });

  assert.deepEqual(admin.getModels(), ["provider/two", "provider/one", "provider/three"]);
  assert.match(sent[0].text, /Primary model changed to: provider\/two/);
});

test("restores saved model order and persists changes across admin actions", async () => {
  let saved = ["provider/two", "provider/one", "provider/three"];
  const settingsStore = {
    ready: true,
    async getModels() { return saved; },
    async setModels(models) { saved = [...models]; },
  };
  const sent = [];
  const admin = createTelegramAdmin({
    enabled: true,
    botToken: "test-token",
    adminChatId: "12345",
    initialModels: ["provider/one", "provider/two", "provider/three"],
    settingsStore,
    fetchImpl: async (_url, options) => {
      sent.push(JSON.parse(options.body).text);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  await admin.initialize();
  assert.deepEqual(admin.getModels(), ["provider/two", "provider/one", "provider/three"]);

  await admin.handleUpdate({
    message: { chat: { id: 12345 }, from: { id: 12345 }, text: "/use 3" },
  });
  assert.deepEqual(saved, ["provider/three", "provider/two", "provider/one"]);
  assert.deepEqual(admin.getModels(), saved);
  assert.match(sent.at(-1), /Saved permanently/);

  await admin.handleUpdate({
    message: { chat: { id: 12345 }, from: { id: 12345 }, text: "/resetmodels" },
  });
  assert.deepEqual(saved, ["provider/one", "provider/two", "provider/three"]);
  assert.deepEqual(admin.getModels(), saved);
  assert.match(sent.at(-1), /restored to the environment defaults/i);
});

test("does not activate a model order when persistence fails", async () => {
  const admin = createTelegramAdmin({
    enabled: true,
    botToken: "test-token",
    adminChatId: "12345",
    initialModels: ["provider/one", "provider/two"],
    settingsStore: {
      ready: true,
      async getModels() { return null; },
      async setModels() { throw new Error("table unavailable"); },
    },
    fetchImpl: async (_url, options) => new Response(JSON.stringify({ ok: true }), { status: 200 }),
  });

  await admin.handleUpdate({
    message: { chat: { id: 12345 }, from: { id: 12345 }, text: "/use 2" },
  });
  assert.deepEqual(admin.getModels(), ["provider/one", "provider/two"]);
});
