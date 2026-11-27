"use server";

import { viewerOrThrow } from "@/lib/auth/session";
import * as docs from "@/lib/documents/service";
import { toResult } from "@/lib/errors";

export async function listVersionsAction(documentId: string) {
  return toResult(async () => docs.listVersions((await viewerOrThrow()).id, documentId));
}

export async function getVersionAction(documentId: string, versionId: string) {
  return toResult(async () => docs.getVersion((await viewerOrThrow()).id, documentId, versionId));
}

export async function restoreVersionAction(documentId: string, versionId: string) {
  return toResult(async () => docs.restoreVersion((await viewerOrThrow()).id, documentId, versionId));
}
