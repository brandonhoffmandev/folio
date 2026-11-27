import type { Extensions, JSONContent } from "@tiptap/core";
import TextAlign from "@tiptap/extension-text-align";
import StarterKit from "@tiptap/starter-kit";

/**
 * The document schema. The browser editor, the import pipeline and the
 * server-side validator all build from this list, so a document that passes
 * validation is always one the editor can open. Keep it free of React and DOM
 * code: it runs on the server too.
 */
const SAFE_LINK_SCHEMES = new Set(["http", "https", "mailto"]);

export function isSafeHref(href: string): boolean {
  const scheme = /^\s*([a-z][a-z0-9+.-]*):/i.exec(href)?.[1]?.toLowerCase();
  // Scheme-less hrefs ("example.com/page") get https:// from the link extension.
  return scheme === undefined || SAFE_LINK_SCHEMES.has(scheme);
}

export function schemaExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      codeBlock: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        protocols: ["mailto"],
        isAllowedUri: (url, ctx) => isSafeHref(url) && ctx.defaultValidate(url),
      },
    }),
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right"] }),
  ];
}

export function blankBody(): JSONContent {
  return { type: "doc", content: [{ type: "paragraph" }] };
}
