import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const MAX_PAGES = 40;
const MAX_TEXT_LENGTH = 60_000;

export async function extractPdfText(
  bytes,
  { getDocumentImpl = getDocument, maxPages = MAX_PAGES, maxTextLength = MAX_TEXT_LENGTH } = {},
) {
  if (!bytes || bytes.length < 8 || Buffer.from(bytes).subarray(0, 5).toString() !== "%PDF-") {
    throw new Error("That file doesn't appear to be a valid PDF.");
  }

  const task = getDocumentImpl({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
  });
  const document = await task.promise;
  try {
    if (document.numPages > maxPages) {
      throw new Error(`This PDF has too many pages. Please send a document with ${maxPages} pages or fewer.`);
    }

    const pages = [];
    let totalLength = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => typeof item.str === "string" ? item.str : "")
        .filter(Boolean)
        .join(" ")
        .replace(/\\s+/g, " ")
        .trim();
      if (pageText) {
        const remaining = maxTextLength - totalLength;
        if (remaining <= 0) break;
        const clipped = pageText.slice(0, remaining);
        pages.push(clipped);
        totalLength += clipped.length;
      }
    }

    const text = pages.join("\n\n").trim();
    if (!text) {
      throw new Error("I couldn't find selectable text in that PDF. It may be a scanned document.");
    }
    return { text, pageCount: document.numPages, truncated: totalLength >= maxTextLength };
  } finally {
    await document.destroy?.();
  }
}
