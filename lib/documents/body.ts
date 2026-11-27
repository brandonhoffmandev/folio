import { getSchema, type JSONContent } from "@tiptap/core";
import { isSafeHref, schemaExtensions } from "@/lib/editor/extensions";
import { AppError } from "@/lib/errors";
import { BODY_MAX_BYTES } from "@/lib/limits";

let cachedSchema: ReturnType<typeof getSchema> | undefined;
const pmSchema = () => (cachedSchema ??= getSchema(schemaExtensions()));

/**
 * Rejects anything the editor couldn't open: wrong root, unknown nodes or
 * marks, invalid nesting. A shape check alone would let one bad save break the
 * document for every member. ProseMirror's own `check()` needs no DOM.
 */
export function parseBody(input: unknown): JSONContent {
  if (typeof input !== "object" || input === null || (input as { type?: unknown }).type !== "doc") {
    throw new AppError("invalid", "The document content is not in the expected format.");
  }
  const bytes = Buffer.byteLength(JSON.stringify(input), "utf8");
  if (bytes > BODY_MAX_BYTES) {
    throw new AppError("too_large", "This document is too long to save. Try splitting it into two documents.");
  }
  try {
    // nodeFromJSON uses the schema's own ProseMirror classes, so this works even
    // if the bundler ends up with more than one copy of prosemirror-model.
    pmSchema().nodeFromJSON(input).check();
  } catch (err) {
    if (process.env.NODE_ENV !== "production") console.warn("[folio] rejected body:", (err as Error).message);
    throw new AppError("invalid", "The document content contains something the editor can't display.");
  }
  if (hasUnsafeLink(input as JSONContent)) {
    throw new AppError("invalid", "Links can only point to http, https or mailto addresses.");
  }
  return input as JSONContent;
}

/** The schema accepts any href string, so link targets are checked separately. */
function hasUnsafeLink(node: JSONContent): boolean {
  const badMark = node.marks?.some((m) => m.type === "link" && !isSafeHref(String(m.attrs?.href ?? "")));
  return Boolean(badMark) || (node.content ?? []).some(hasUnsafeLink);
}

/**
 * Bodies cross the Server Action boundary as JSON text. ProseMirror builds node
 * attributes with Object.create(null), which React's action serializer won't
 * pass as plain data, and parsing ourselves also lets us check the size first.
 */
export function parseBodyJson(text: unknown): JSONContent {
  if (typeof text !== "string") throw new AppError("invalid", "The document content is not in the expected format.");
  if (text.length > BODY_MAX_BYTES) {
    throw new AppError("too_large", "This document is too long to save. Try splitting it into two documents.");
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new AppError("invalid", "The document content is not in the expected format.");
  }
  return parseBody(value);
}

/** Plain text of a document, used for list previews and word counts. */
export function bodyText(node: JSONContent): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  const inner = (node.content ?? []).map(bodyText).join("");
  return node.type === "paragraph" || node.type === "heading" ? `${inner}\n` : inner;
}

export function excerpt(node: JSONContent, max = 140): string {
  const text = bodyText(node).replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function hasText(node: JSONContent): boolean {
  return bodyText(node).trim().length > 0;
}
