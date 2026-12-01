import test from "node:test";
import assert from "node:assert/strict";
import { downloadWhatsAppAudio, downloadWhatsAppImage } from "../src/whatsapp/cloud-api.js";

function createFetchMock({ metadata, bytes = Buffer.from("test-media") }) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (calls.length === 1) return new Response(JSON.stringify(metadata), { status: 200 });
    return new Response(bytes, { status: 200, headers: { "Content-Type": metadata.mime_type } });
  };
  return { fetchImpl, calls };
}

test("downloads supported WhatsApp OGG voice notes from trusted Meta media hosts", async () => {
  const { fetchImpl, calls } = createFetchMock({
    metadata: {
      url: "https://lookaside.fbsbx.com/whatsapp_business/attachments/audio",
      mime_type: "audio/ogg; codecs=opus",
      file_size: 10,
    },
  });
  const audio = await downloadWhatsAppAudio({
    accessToken: "test-token",
    graphApiVersion: "v99.0",
    mediaId: "media-1",
    fetchImpl,
  });
  assert.equal(audio.mimeType, "audio/ogg");
  assert.equal(audio.bytes.toString(), "test-media");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.headers.Authorization, "Bearer test-token");
});

test("rejects untrusted media download hosts", async () => {
  const { fetchImpl } = createFetchMock({
    metadata: {
      url: "https://example.com/private-file",
      mime_type: "audio/ogg",
      file_size: 10,
    },
  });
  await assert.rejects(
    downloadWhatsAppAudio({ accessToken: "test-token", graphApiVersion: "v99.0", mediaId: "media-2", fetchImpl }),
    /untrusted/i,
  );
});

test("keeps image download size and MIME restrictions", async () => {
  const { fetchImpl } = createFetchMock({
    metadata: {
      url: "https://lookaside.fbsbx.com/whatsapp_business/attachments/image",
      mime_type: "image/png",
      file_size: 10,
    },
  });
  const image = await downloadWhatsAppImage({
    accessToken: "test-token",
    graphApiVersion: "v99.0",
    mediaId: "image-1",
    fetchImpl,
  });
  assert.equal(image.dataUrl, "data:image/png;base64,dGVzdC1tZWRpYQ==");
});
