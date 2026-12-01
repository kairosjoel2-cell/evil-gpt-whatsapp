import test from "node:test";
import assert from "node:assert/strict";
import { createModelSettingsStore } from "../src/settings/model-store.js";

test("loads saved model preferences from the private settings table", async () => {
  let request;
  const store = createModelSettingsStore({
    supabaseUrl: "https://example.supabase.co/",
    serviceRoleKey: "server-only-key",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response(JSON.stringify([{ setting_value: ["provider/one", "provider/two"] }]), { status: 200 });
    },
  });

  assert.equal(store.ready, true);
  assert.deepEqual(await store.getModels(), ["provider/one", "provider/two"]);
  assert.match(request.url, /kairos_settings/);
  assert.equal(request.options.headers.Authorization, "Bearer server-only-key");
});

test("upserts model preferences using the setting key conflict target", async () => {
  let request;
  const store = createModelSettingsStore({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only-key",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response(null, { status: 204 });
    },
  });

  await store.setModels(["provider/one"]);
  assert.match(request.url, /on_conflict=setting_key/);
  assert.equal(request.options.method, "POST");
  assert.deepEqual(JSON.parse(request.options.body).setting_value, ["provider/one"]);
});

test("rejects empty or invalid model preferences", async () => {
  const store = createModelSettingsStore({
    supabaseUrl: "https://example.supabase.co",
    serviceRoleKey: "server-only-key",
    fetchImpl: async () => new Response(null, { status: 204 }),
  });
  await assert.rejects(store.setModels([]), /non-empty list/i);
  await assert.rejects(store.setModels([""]), /valid model IDs/i);
});

test("reports settings as unavailable without server credentials", async () => {
  const store = createModelSettingsStore({});
  assert.equal(store.ready, false);
  await assert.rejects(store.getModels(), /not configured/i);
});
