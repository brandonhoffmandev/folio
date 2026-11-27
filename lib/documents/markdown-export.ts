import type { JSONContent } from "@tiptap/core";

/**
 * Tiptap JSON → CommonMark. Covers exactly the schema in
 * lib/editor/extensions.ts. Underline has no Markdown syntax, so it is written
 * as inline <u>, which CommonMark renderers accept. Alignment is dropped.
 */
export function toMarkdown(doc: JSONContent): string {
  return (
    blocks(doc.content ?? [], "")
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  );
}

function blocks(nodes: JSONContent[], indent: string): string {
  return nodes.map((node) => block(node, indent)).join("\n");
}

function block(node: JSONContent, indent: string): string {
  switch (node.type) {
    case "paragraph": {
      // A paragraph that happens to start with "#" or "-" must not turn into a heading or list.
      const text = inline(node.content ?? []).replace(/^([#>-]|\d+\.)/, "\\$1");
      return `${indent}${text}\n`;
    }
    case "heading": {
      const level = Number(node.attrs?.level ?? 1);
      return `${indent}${"#".repeat(Math.min(Math.max(level, 1), 6))} ${inline(node.content ?? [])}\n`;
    }
    case "blockquote":
      return blocks(node.content ?? [], "")
        .trimEnd()
        .split("\n")
        .map((line) => `${indent}> ${line}`.trimEnd())
        .join("\n")
        .concat("\n");
    case "bulletList":
    case "orderedList":
      return list(node, indent);
    case "horizontalRule":
      return `${indent}---\n`;
    default:
      return node.content ? blocks(node.content, indent) : "";
  }
}

function list(node: JSONContent, indent: string): string {
  const ordered = node.type === "orderedList";
  let n = Number(node.attrs?.start ?? 1);
  const items = (node.content ?? []).map((item) => {
    const marker = ordered ? `${n++}.` : "-";
    const pad = " ".repeat(marker.length + 1);
    const [first, ...rest] = item.content ?? [];
    const head = first ? block(first, "").trimEnd() : "";
    const tail = rest.map((child) => block(child, indent + pad).trimEnd()).join("\n");
    return `${indent}${marker} ${head}${tail ? `\n${tail}` : ""}`;
  });
  return `${items.join("\n")}\n`;
}

function inline(nodes: JSONContent[]): string {
  return nodes
    .map((node) => {
      if (node.type === "hardBreak") return "  \n";
      if (node.type !== "text" || !node.text) return "";
      const isCode = node.marks?.some((m) => m.type === "code");
      return wrapMarks(isCode ? node.text : escapeInline(node.text), node.marks ?? []);
    })
    .join("");
}

function wrapMarks(text: string, marks: NonNullable<JSONContent["marks"]>): string {
  let out = text;
  const types = new Set(marks.map((m) => m.type));
  if (types.has("code")) out = `\`${out}\``;
  if (types.has("bold")) out = `**${out}**`;
  if (types.has("italic")) out = `_${out}_`;
  if (types.has("strike")) out = `~~${out}~~`;
  if (types.has("underline")) out = `<u>${out}</u>`;
  const link = marks.find((m) => m.type === "link");
  if (link?.attrs?.href) out = `[${out}](${String(link.attrs.href).replace(/\)/g, "%29")})`;
  return out;
}

function escapeInline(text: string): string {
  return text.replace(/([\\`*_[\]<>])/g, "\\$1");
}
