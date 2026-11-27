import { Document, ImageRun, Packer, Paragraph, HeadingLevel, TextRun } from "docx";
import { describe, expect, it } from "vitest";
import { importFile } from "@/lib/documents/importer";
import { AppError } from "@/lib/errors";

const utf8 = (text: string) => new TextEncoder().encode(text);
const json = (value: unknown) => JSON.stringify(value);

async function expectAppError(promise: Promise<unknown>, code: string, message?: RegExp) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).code).toBe(code);
  if (message) expect((err as AppError).message).toMatch(message);
}

// A 1x1 transparent PNG, enough for docx to embed an image.
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="),
  (c) => c.charCodeAt(0),
);

describe("importFile", () => {
  it("turns Markdown into structured content and takes the title from the first heading", async () => {
    const result = await importFile(
      "notes.md",
      utf8("# Q4 roadmap\n\nShip **sharing** and _history_.\n\n## Risks\n\n1. Scope\n2. Time\n\n- [x] done\n"),
    );
    expect(result.title).toBe("Q4 roadmap");
    const types = result.body.content?.map((n) => n.type);
    expect(types).toEqual(["heading", "paragraph", "heading", "orderedList", "bulletList"]);
    expect(json(result.body)).toContain('"type":"bold"');
    expect(json(result.body)).toContain('"type":"italic"');
  });

  it("keeps plain text verbatim: blank lines split paragraphs, single newlines become breaks", async () => {
    const result = await importFile("meeting_notes.txt", utf8("Line one\nline two\n\n\nNext <b>para</b> & more"));
    expect(result.title).toBe("meeting notes");
    expect(result.body.content).toHaveLength(2);
    expect(result.body.content?.[0]?.content?.map((n) => n.type)).toEqual(["text", "hardBreak", "text"]);
    // Angle brackets in a .txt file are text, not markup.
    expect(json(result.body)).toContain("Next <b>para</b> & more");
  });

  it("strips anything the editor schema doesn't allow", async () => {
    const result = await importFile(
      "evil.md",
      utf8(
        '<script>alert(1)</script>\n\n<img src=x onerror="alert(2)">\n\n[click](javascript:alert(3)) [ok](https://example.com)',
      ),
    );
    const out = json(result.body);
    expect(out).not.toContain('"type":"image"');
    // Script tags and the javascript: link survive only as visible text, never as markup or a link.
    const hrefs = [...out.matchAll(/"href":"([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual(["https://example.com"]);
  });

  it("converts .docx headings, bold and underline, and reports skipped images", async () => {
    const file = new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: "Hiring plan", heading: HeadingLevel.HEADING_1 }),
            new Paragraph({
              children: [
                new TextRun({ text: "Bold", bold: true }),
                new TextRun(" and "),
                new TextRun({ text: "under", underline: {} }),
              ],
            }),
            new Paragraph({
              children: [new ImageRun({ type: "png", data: PNG, transformation: { width: 10, height: 10 } })],
            }),
          ],
        },
      ],
    });
    const bytes = new Uint8Array(await Packer.toBuffer(file));
    const result = await importFile("Hiring Plan.docx", bytes);

    expect(result.title).toBe("Hiring plan");
    const out = json(result.body);
    expect(out).toContain('"type":"bold"');
    expect(out).toContain('"type":"underline"');
    expect(result.notices).toEqual(["1 image was left out. Folio documents are text only."]);
  });

  it("rejects unsupported, empty, binary, oversized and fake .docx files with a clear reason", async () => {
    await expectAppError(importFile("deck.pdf", utf8("%PDF-1.7")), "unsupported", /\.docx/);
    await expectAppError(importFile("empty.md", new Uint8Array()), "invalid", /empty/);
    await expectAppError(importFile("blank.md", utf8("   \n\n  ")), "invalid", /any text/);
    await expectAppError(importFile("data.txt", new Uint8Array([0xff, 0xfe, 0x00, 0x41])), "unsupported", /UTF-8/);
    await expectAppError(importFile("old.docx", utf8("not a zip")), "unsupported", /\.doc/);
    await expectAppError(importFile("big.txt", new Uint8Array(3 * 1024 * 1024 + 1).fill(65)), "too_large");
  });
});
