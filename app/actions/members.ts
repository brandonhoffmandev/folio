"use server";

import { revalidatePath } from "next/cache";
import { viewerOrThrow } from "@/lib/auth/session";
import * as docs from "@/lib/documents/service";
import { toResult } from "@/lib/errors";

export async function shareAction(documentId: string, email: string, role: string) {
  return toResult(async () => docs.shareDocument((await viewerOrThrow()).id, documentId, email, role));
}

export async function changeRoleAction(documentId: string, memberId: string, role: string) {
  return toResult(async () => docs.changeMemberRole((await viewerOrThrow()).id, documentId, memberId, role));
}

export async function removeMemberAction(documentId: string, memberId: string) {
  return toResult(async () => {
    const members = await docs.removeMember((await viewerOrThrow()).id, documentId, memberId);
    revalidatePath("/");
    return members;
  });
}
