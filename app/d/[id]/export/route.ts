import { currentViewer } from "@/lib/auth/session";
import { toMarkdown } from "@/lib/documents/markdown-export";
import { latestBody } from "@/lib/documents/service";
import { AppError } from "@/lib/errors";

/** GET /d/:id/export → the document as a Markdown download. Anyone who can read it can export it. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await currentViewer();
  if (!viewer) return new Response("Sign in to export documents.", { status: 401 });

  try {
    const doc = await latestBody(viewer.id, id);
    const fileName =
      doc.title
        .replace(/[^\w\s.-]+/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .slice(0, 80) || "document";
    return new Response(toMarkdown(doc.body), {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}.md"; filename*=UTF-8''${encodeURIComponent(doc.title)}.md`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return new Response("This document isn't available.", { status: 404 });
    throw err;
  }
}
