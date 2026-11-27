import type { JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html/server";
import mammoth from "mammoth";
import MarkdownIt from "markdown-it";
import { schemaExtensions } from "@/lib/editor/extensions";
import { AppError } from "@/lib/errors";
import { IMPORT_HINT, IMPORT_MAX_BYTES, TITLE_MAX } from "@/lib/limits";
import { bodyText, hasText, parseBody } from "./body";

export type ImportedFile = {
  title: string;
  body: JSONContent;
  /** Things the user should know about the conversion, shown after import. */
  notices: string[];
};

type Format = "docx" | "markdown" | "text";

const FORMAT_BY_EXTENSION: Record<string, Format> = {
  docx: "docx",
  md: "markdown",
  markdown: "markdown",
  txt: "text",
};

// Raw HTML inside Markdown is shown as text rather than interpreted.
const markdown = new MarkdownIt({ html: false, linkify: true });

/**
 * file → HTML → Tiptap JSON through the editor's own schema. The last step is
 * what makes imports safe: ProseMirror's parser only keeps nodes and marks the
 * schema defines, so scripts, iframes, styles and event handlers never make it
 * into a document.
 */
export async function importFile(name: string, bytes: Uint8Array): Promise<ImportedFile> {
  const format = FORMAT_BY_EXTENSION[extension(name)];
  if (!format) throw new AppError("unsupported", `Folio can import ${IMPORT_HINT}.`);
  if (bytes.byteLength === 0) throw new AppError("invalid", "That file is empty.");
  if (bytes.byteLength > IMPORT_MAX_BYTES) throw new AppError("too_large", "Files can be at most 3 MB.");

  const notices: string[] = [];
  const html =
    format === "docx"
      ? await docxToHtml(bytes, notices)
      : format === "markdown"
        ? markdown.render(readText(bytes))
        : textToHtml(readText(bytes));

  const json = generateJSON(html, schemaExtensions()) as JSONContent;
  if (!hasText(json)) throw new AppError("invalid", "We couldn't find any text in that file.");

  let body: JSONContent;
  try {
    body = parseBody(json);
  } catch (err) {
    if (err instanceof AppError && err.code === "too_large") {
      throw new AppError("too_large", "That file has more text than one document can hold. Try splitting it.");
    }
    throw err;
  }
  return { title: pickTitle(body, name), body, notices };
}

async function docxToHtml(bytes: Uint8Array, notices: string[]): Promise<string> {
  // A .docx is a ZIP archive; anything else (including legacy .doc) starts differently.
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    throw new AppError("unsupported", "That isn't a .docx file. If it's an older .doc, re-save it as .docx first.");
  }
  let skippedImages = 0;
  try {
    const { value } = await mammoth.convertToHtml(
      { buffer: Buffer.from(bytes) },
      {
        styleMap: ["u => u"],
        convertImage: mammoth.images.imgElement(async () => {
          skippedImages += 1;
          return { src: "" };
        }),
      },
    );
    if (skippedImages > 0) {
      notices.push(
        `${skippedImages} image${skippedImages === 1 ? " was" : "s were"} left out. Folio documents are text only.`,
      );
    }
    if (value.includes("<table")) notices.push("Tables were converted to plain paragraphs.");
    return value;
  } catch {
    throw new AppError("invalid", "We couldn't read that .docx file. It may be damaged or password-protected.");
  }
}

function readText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new AppError("unsupported", "That file isn't UTF-8 text. Re-save it as UTF-8 and try again.");
  }
  if (text.includes("\0")) throw new AppError("unsupported", "That looks like a binary file, not text.");
  return text.replace(/^﻿/, "");
}

/** Blank lines start a new paragraph; single line breaks are kept inside it. */
export function textToHtml(text: string): string {
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((para) => para.replace(/^\n+|\n+$/g, ""))
    .filter((para) => para.trim().length > 0)
    .map((para) => `<p>${para.split("\n").map(escape).join("<br>")}</p>`)
    .join("\n");
}

/** A leading level-1 heading names the document; otherwise the file name does. */
function pickTitle(body: JSONContent, fileName: string): string {
  const first = body.content?.[0];
  if (first?.type === "heading" && first.attrs?.level === 1) {
    const heading = bodyText(first).trim();
    if (heading) return heading.slice(0, TITLE_MAX);
  }
  const base = fileName
    .replace(/^.*[\\/]/, "")
    .replace(/\.[^.]*$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return (base || "Imported document").slice(0, TITLE_MAX);
}

function extension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1
    ? ""
    : name
        .slice(dot + 1)
        .trim()
        .toLowerCase();
}
