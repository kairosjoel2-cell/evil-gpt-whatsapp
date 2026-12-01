import test from "node:test";
import assert from "node:assert/strict";
import { extractPdfText } from "../src/documents/pdf.js";

function fakePdf({ numPages = 1, pageTexts = ["Hello from a PDF"] } = {}) {
  let destroyed = false;
  const document = {
    numPages,
    async getPage(pageNumber) {
      return {
        async getTextContent() {
          return { items: (pageTexts[pageNumber - 1] || "").split(" ").map((str) => ({ str })) };
        },
      };
    },
    async destroy() {
      destroyed = true;
    },
  };
  return {
    getDocumentImpl: () => ({ promise: Promise.resolve(document) }),
    wasDestroyed: () => destroyed,
  };
}

test("extracts text from a PDF and releases the document", async () => {
  const fake = fakePdf({ pageTexts: ["Hello from page one", "Second page content"] });
  const result = await extractPdfText(Buffer.from("%PDF-1.7\n"), {
    getDocumentImpl: fake.getDocumentImpl,
  });
  assert.equal(result.pageCount, 1);
  assert.match(result.text, /Hello from page one/);
  assert.equal(fake.wasDestroyed(), true);
});

test("rejects invalid PDF data", async () => {
  await assert.rejects(extractPdfText(Buffer.from("not a pdf")), /valid PDF/i);
});

test("rejects PDFs that exceed the configured page limit", async () => {
  const fake = fakePdf({ numPages: 3 });
  await assert.rejects(
    extractPdfText(Buffer.from("%PDF-1.7\n"), { getDocumentImpl: fake.getDocumentImpl, maxPages: 2 }),
    /too many pages/i,
  );
  assert.equal(fake.wasDestroyed(), true);
});

test("rejects scanned PDFs with no selectable text", async () => {
  const fake = fakePdf({ pageTexts: [""] });
  await assert.rejects(
    extractPdfText(Buffer.from("%PDF-1.7\n"), { getDocumentImpl: fake.getDocumentImpl }),
    /scanned document/i,
  );
});
