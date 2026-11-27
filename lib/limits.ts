/** Shared by client and server so the UI and the API never disagree. */
export const IMPORT_MAX_BYTES = 3 * 1024 * 1024;
export const IMPORT_EXTENSIONS = [".docx", ".md", ".markdown", ".txt"] as const;
export const IMPORT_ACCEPT = IMPORT_EXTENSIONS.join(",");
export const IMPORT_HINT = "Word (.docx), Markdown (.md) or plain text (.txt), up to 3 MB";

export const TITLE_MAX = 150;
/** Serialized Tiptap JSON. Well beyond any realistic document in this app. */
export const BODY_MAX_BYTES = 900_000;
