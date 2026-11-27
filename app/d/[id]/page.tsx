import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DocumentScreen } from "@/components/editor/DocumentScreen";
import { viewerOrRedirect } from "@/lib/auth/session";
import { openDocument, type OpenedDocument } from "@/lib/documents/service";
import { AppError } from "@/lib/errors";

type Props = { params: Promise<{ id: string }> };

/** One database read per request, shared by the metadata and the page. */
const load = cache(async (id: string): Promise<OpenedDocument> => {
  const viewer = await viewerOrRedirect(`/d/${id}`);
  try {
    return await openDocument(viewer.id, id);
  } catch (err) {
    // Missing and not-shared look identical from the outside.
    if (err instanceof AppError && (err.code === "unavailable" || err.code === "forbidden")) notFound();
    throw err;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: (await load(id)).title };
}

export default async function DocumentPage({ params }: Props) {
  const { id } = await params;
  const viewer = await viewerOrRedirect(`/d/${id}`);
  const doc = await load(id);

  return (
    <DocumentScreen
      key={doc.id}
      viewer={{ id: viewer.id, displayName: viewer.displayName }}
      document={{
        id: doc.id,
        title: doc.title,
        body: doc.body,
        revision: doc.revision,
        role: doc.role,
        members: doc.members,
      }}
    />
  );
}
