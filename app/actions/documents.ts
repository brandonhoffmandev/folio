"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { viewerOrThrow } from "@/lib/auth/session";
import { parseBodyJson } from "@/lib/documents/body";
import { importFile } from "@/lib/documents/importer";
import * as docs from "@/lib/documents/service";
import { AppError, toResult } from "@/lib/errors";

/**
 * Thin wrappers: authenticate, call the service (which authorizes and
 * validates), and return a serializable Result instead of throwing, so the
 * client can show the real message. Thrown errors would be redacted in
 * production builds.
 */

export async function createDocumentAction(): Promise<void> {
  const viewer = await viewerOrThrow();
  const { id } = await docs.createDocument(viewer.id);
  redirect(`/d/${id}`);
}

export async function importDocumentAction(form: FormData) {
  return toResult(async () => {
    const viewer = await viewerOrThrow();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("invalid", "Choose a file to import.");
    const imported = await importFile(file.name, new Uint8Array(await file.arrayBuffer()));
    const { id } = await docs.createDocument(viewer.id, { title: imported.title, body: imported.body });
    revalidatePath("/");
    return { id, notices: imported.notices };
  });
}

export async function saveBodyAction(documentId: string, bodyJson: string, baseRevision: number) {
  return toResult(async () => {
    const viewer = await viewerOrThrow();
    return docs.saveBody(viewer.id, documentId, parseBodyJson(bodyJson), baseRevision);
  });
}

export async function latestBodyAction(documentId: string) {
  return toResult(async () => docs.latestBody((await viewerOrThrow()).id, documentId));
}

export async function renameDocumentAction(documentId: string, title: string) {
  return toResult(async () => docs.renameDocument((await viewerOrThrow()).id, documentId, title));
}

export async function saveAsCopyAction(documentId: string, bodyJson: string) {
  return toResult(async () => {
    const viewer = await viewerOrThrow();
    return docs.saveAsCopy(viewer.id, documentId, parseBodyJson(bodyJson));
  });
}

export async function deleteDocumentAction(documentId: string) {
  return toResult(async () => {
    await docs.deleteDocument((await viewerOrThrow()).id, documentId);
    revalidatePath("/");
  });
}
