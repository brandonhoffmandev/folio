import type { JSONContent } from "@tiptap/core";
import MarkdownIt from "markdown-it";
import { describe, expect, it } from "vitest";
import { toMarkdown } from "@/lib/documents/markdown-export";

const t = (text: string, ...marks: string[]): JSONContent => ({
  type: "text",
  text,
  marks: marks.map((type) => ({ type })),
});

describe("toMarkdown", () => {
  const doc: JSONContent = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [t("Plan")] },
      {
        type: "paragraph",
        content: [t("Ship "), t("this", "bold"), t(" "), t("week", "italic"), t(" "), t("now", "underline")],
      },
      {
        type: "orderedList",
        attrs: { start: 3 },
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [t("third")] }] },
          {
            type: "listItem",
            content: [
              { type: "paragraph", content: [t("fourth")] },
              {
                type: "bulletList",
                content: [{ type: "listItem", content: [{ type: "paragraph", content: [t("nested")] }] }],
              },
            ],
          },
        ],
      },
      { type: "blockquote", content: [{ type: "paragraph", content: [t("quoted")] }] },
      { type: "paragraph", content: [t("# not a heading and 2*3")] },
    ],
  };

  it("writes headings, inline marks, nested lists and quotes", () => {
    expect(toMarkdown(doc)).toBe(
      [
        "## Plan",
        "",
        "Ship **this** _week_ <u>now</u>",
        "",
        "3. third",
        "4. fourth",
        "   - nested",
        "",
        "> quoted",
        "",
        "\\# not a heading and 2\\*3",
        "",
      ].join("\n"),
    );
  });

  it("round-trips through a Markdown parser with the same structure", () => {
    const html = new MarkdownIt({ html: true }).render(toMarkdown(doc));
    expect(html).toContain("<h2>Plan</h2>");
    expect(html).toContain("<strong>this</strong>");
    expect(html).toContain('<ol start="3">');
    expect(html).toContain("<blockquote>");
    expect(html).not.toContain("<h1>");
  });
});
