import type { JSONContent } from "@tiptap/core";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type Database } from "@/lib/db";
import { documents, memberships, users, versions, type MemberRole } from "@/lib/db/schema";
import { blankBody } from "@/lib/editor/extensions";
import { AppError, forbidden, unavailable } from "@/lib/errors";
import { TITLE_MAX } from "@/lib/limits";
import { parseBody } from "./body";
import { can, type Capability, type ShareableRole } from "./permissions";
import { emailSchema, isUuid, parseInput, revisionSchema, shareRoleSchema, titleSchema } from "@/lib/validation";

/**
 * Every read and write of documents, members and versions goes through this
 * module, and every function takes the acting user's id first. Callers can't
 * skip the access check because there is no other way to reach the tables.
 */

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Conn = Database | Tx;

/** Consecutive autosaves by the same person inside this window share one history entry. */
export const VERSION_FOLD_WINDOW_MS = 10 * 60 * 1000;

export type DocumentListItem = {
  id: string;
  title: string;
  role: MemberRole;
  ownerName: string;
  updatedAt: Date;
  lastEditedByName: string | null;
};

export type Member = {
  userId: string;
  displayName: string;
  email: string;
  avatarHue: number;
  role: MemberRole;
};

export type OpenedDocument = {
  id: string;
  title: string;
  body: JSONContent;
  revision: number;
  updatedAt: Date;
  role: MemberRole;
  members: Member[];
};

export type SaveOutcome =
  | { status: "saved"; revision: number; savedAt: Date }
  | { status: "conflict"; revision: number; editedBy: string | null };

export type VersionSummary = {
  id: string;
  revision: number;
  authorName: string | null;
  restoredFrom: Date | null;
  savedAt: Date;
};

// ---------------------------------------------------------------------------
// Access helpers

async function roleOf(conn: Conn, userId: string, documentId: string): Promise<MemberRole | null> {
  if (!isUuid(documentId)) return null;
  const [row] = await conn
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.documentId, documentId), eq(memberships.userId, userId)))
    .limit(1);
  return row?.role ?? null;
}

async function authorize(
  conn: Conn,
  userId: string,
  documentId: string,
  capability: Capability,
  doing: string,
): Promise<MemberRole> {
  const role = await roleOf(conn, userId, documentId);
  if (!role) throw unavailable();
  if (!can(role, capability)) throw forbidden(doing);
  return role;
}

// ---------------------------------------------------------------------------
// Documents

export async function listDocuments(userId: string): Promise<DocumentListItem[]> {
  const owner = alias(memberships, "owner_membership");
  const ownerUser = alias(users, "owner_user");
  const editor = alias(users, "editor_user");
  return getDb()
    .select({
      id: documents.id,
      title: documents.title,
      role: memberships.role,
      ownerName: ownerUser.displayName,
      updatedAt: documents.updatedAt,
      lastEditedByName: editor.displayName,
    })
    .from(memberships)
    .innerJoin(documents, eq(documents.id, memberships.documentId))
    .innerJoin(owner, and(eq(owner.documentId, documents.id), eq(owner.role, "owner")))
    .innerJoin(ownerUser, eq(ownerUser.id, owner.userId))
    .leftJoin(editor, eq(editor.id, documents.lastEditedBy))
    .where(eq(memberships.userId, userId))
    .orderBy(desc(documents.updatedAt));
}

export async function createDocument(
  userId: string,
  input: { title?: string; body?: JSONContent } = {},
): Promise<{ id: string }> {
  const title = parseInput(titleSchema, input.title ?? "Untitled document");
  const body = input.body ? parseBody(input.body) : blankBody();
  return getDb().transaction(async (tx) => {
    const [doc] = await tx
      .insert(documents)
      .values({ title, body, lastEditedBy: userId })
      .returning({ id: documents.id, revision: documents.revision });
    if (!doc) throw new Error("insert returned no row");
    await tx.insert(memberships).values({ documentId: doc.id, userId, role: "owner" });
    await tx.insert(versions).values({ documentId: doc.id, revision: doc.revision, title, body, authorId: userId });
    return { id: doc.id };
  });
}

export async function openDocument(userId: string, documentId: string): Promise<OpenedDocument> {
  const db = getDb();
  const role = await authorize(db, userId, documentId, "read", "open this document");
  const [doc] = await db.select().from(documents).where(eq(documents.id, documentId)).limit(1);
  if (!doc) throw unavailable();
  return {
    id: doc.id,
    title: doc.title,
    body: doc.body,
    revision: doc.revision,
    updatedAt: doc.updatedAt,
    role,
    members: await membersOf(db, documentId),
  };
}

/** Latest body and revision, used after a conflict ("Load latest"). */
export async function latestBody(
  userId: string,
  documentId: string,
): Promise<{ body: JSONContent; revision: number; title: string }> {
  const db = getDb();
  await authorize(db, userId, documentId, "read", "open this document");
  const [doc] = await db
    .select({ body: documents.body, revision: documents.revision, title: documents.title })
    .from(documents)
    .where(eq(documents.id, documentId));
  if (!doc) throw unavailable();
  return doc;
}

/**
 * Optimistic concurrency: the write only lands if nobody else saved since the
 * client's base revision. The check and the bump happen in one UPDATE, and the
 * new revision is read back through RETURNING rather than a row count.
 */
export async function saveBody(
  userId: string,
  documentId: string,
  rawBody: unknown,
  rawBaseRevision: unknown,
): Promise<SaveOutcome> {
  const body = parseBody(rawBody);
  const baseRevision = parseInput(revisionSchema, rawBaseRevision);

  return getDb().transaction(async (tx) => {
    await authorize(tx, userId, documentId, "edit", "edit this document");
    const now = new Date();
    const [saved] = await tx
      .update(documents)
      .set({ body, revision: sql`${documents.revision} + 1`, lastEditedBy: userId, updatedAt: now })
      .where(and(eq(documents.id, documentId), eq(documents.revision, baseRevision)))
      .returning({ revision: documents.revision, title: documents.title });

    if (!saved) {
      const [current] = await tx
        .select({ revision: documents.revision, editedBy: users.displayName })
        .from(documents)
        .leftJoin(users, eq(users.id, documents.lastEditedBy))
        .where(eq(documents.id, documentId));
      if (!current) throw unavailable();
      return { status: "conflict", revision: current.revision, editedBy: current.editedBy };
    }

    await recordVersion(tx, { documentId, userId, revision: saved.revision, title: saved.title, body, now });
    return { status: "saved", revision: saved.revision, savedAt: now };
  });
}

async function recordVersion(
  tx: Conn,
  v: {
    documentId: string;
    userId: string;
    revision: number;
    title: string;
    body: JSONContent;
    now: Date;
    restoredFrom?: Date;
  },
) {
  const [latest] = await tx
    .select({
      id: versions.id,
      authorId: versions.authorId,
      restoredFrom: versions.restoredFrom,
      updatedAt: versions.updatedAt,
    })
    .from(versions)
    .where(eq(versions.documentId, v.documentId))
    .orderBy(desc(versions.updatedAt))
    .limit(1);

  // A restore always gets its own entry, and nothing folds into one either.
  const canFold =
    !v.restoredFrom &&
    latest &&
    latest.authorId === v.userId &&
    latest.restoredFrom === null &&
    v.now.getTime() - latest.updatedAt.getTime() < VERSION_FOLD_WINDOW_MS;

  if (canFold) {
    await tx
      .update(versions)
      .set({ revision: v.revision, title: v.title, body: v.body, updatedAt: v.now })
      .where(eq(versions.id, latest.id));
  } else {
    await tx.insert(versions).values({
      documentId: v.documentId,
      revision: v.revision,
      title: v.title,
      body: v.body,
      authorId: v.userId,
      restoredFrom: v.restoredFrom ?? null,
      createdAt: v.now,
      updatedAt: v.now,
    });
  }
}

/** Renames don't touch the revision, so renaming mid-edit can't conflict with your own autosave. */
export async function renameDocument(
  userId: string,
  documentId: string,
  rawTitle: unknown,
): Promise<{ title: string }> {
  const title = parseInput(titleSchema, rawTitle);
  const db = getDb();
  await authorize(db, userId, documentId, "rename", "rename this document");
  await db.update(documents).set({ title, updatedAt: new Date() }).where(eq(documents.id, documentId));
  return { title };
}

export async function deleteDocument(userId: string, documentId: string): Promise<void> {
  const db = getDb();
  await authorize(db, userId, documentId, "delete", "delete this document");
  await db.delete(documents).where(eq(documents.id, documentId));
}

/**
 * "Save mine as a copy" after a conflict: anyone who can read the original may
 * keep their edits in a new document they own. Nothing is overwritten.
 */
export async function saveAsCopy(userId: string, sourceId: string, rawBody: unknown): Promise<{ id: string }> {
  const db = getDb();
  await authorize(db, userId, sourceId, "read", "copy this document");
  const [source] = await db.select({ title: documents.title }).from(documents).where(eq(documents.id, sourceId));
  if (!source) throw unavailable();
  const title = `${source.title} (my copy)`.slice(0, TITLE_MAX);
  return createDocument(userId, { title, body: parseBody(rawBody) });
}

// ---------------------------------------------------------------------------
// Members

async function membersOf(conn: Conn, documentId: string): Promise<Member[]> {
  return conn
    .select({
      userId: users.id,
      displayName: users.displayName,
      email: users.email,
      avatarHue: users.avatarHue,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.documentId, documentId))
    .orderBy(sql`case ${memberships.role} when 'owner' then 0 when 'editor' then 1 else 2 end`, asc(users.displayName));
}

export async function listMembers(userId: string, documentId: string): Promise<Member[]> {
  const db = getDb();
  await authorize(db, userId, documentId, "read", "see who has access");
  return membersOf(db, documentId);
}

/** Adds someone, or changes their role if they're already a member. */
export async function shareDocument(
  userId: string,
  documentId: string,
  rawEmail: unknown,
  rawRole: unknown,
): Promise<Member[]> {
  const email = parseInput(emailSchema, rawEmail);
  const role: ShareableRole = parseInput(shareRoleSchema, rawRole);
  const db = getDb();
  await authorize(db, userId, documentId, "manageMembers", "share this document");

  const [target] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (!target) {
    throw new AppError("invalid", `No one with the email ${email} has a Folio account yet.`);
  }
  if (target.id === userId) throw new AppError("invalid", "You already own this document.");

  await db
    .insert(memberships)
    .values({ documentId, userId: target.id, role, invitedBy: userId })
    .onConflictDoUpdate({
      target: [memberships.documentId, memberships.userId],
      set: { role },
      // Never let a share overwrite the owner row.
      setWhere: ne(memberships.role, "owner"),
    });
  return membersOf(db, documentId);
}

export async function changeMemberRole(
  userId: string,
  documentId: string,
  memberId: unknown,
  rawRole: unknown,
): Promise<Member[]> {
  const role = parseInput(shareRoleSchema, rawRole);
  const db = getDb();
  await authorize(db, userId, documentId, "manageMembers", "change who has access");
  if (!isUuid(memberId)) throw new AppError("invalid", "That person isn't a member of this document.");
  const updated = await db
    .update(memberships)
    .set({ role })
    .where(and(eq(memberships.documentId, documentId), eq(memberships.userId, memberId), ne(memberships.role, "owner")))
    .returning({ userId: memberships.userId });
  if (updated.length === 0) throw new AppError("invalid", "That person isn't a member of this document.");
  return membersOf(db, documentId);
}

/** Owners can remove anyone but themselves; everyone else can only remove themselves (leave). */
export async function removeMember(userId: string, documentId: string, memberId: unknown): Promise<Member[]> {
  const db = getDb();
  const role = await authorize(db, userId, documentId, "read", "change who has access");
  if (!isUuid(memberId)) throw new AppError("invalid", "That person isn't a member of this document.");
  const leaving = memberId === userId;
  if (leaving && role === "owner") {
    throw new AppError("invalid", "Owners can't leave their own document. Delete it instead.");
  }
  if (!leaving && !can(role, "manageMembers")) throw forbidden("remove other people");

  const removed = await db
    .delete(memberships)
    .where(and(eq(memberships.documentId, documentId), eq(memberships.userId, memberId), ne(memberships.role, "owner")))
    .returning({ userId: memberships.userId });
  if (removed.length === 0) throw new AppError("invalid", "That person isn't a member of this document.");
  return leaving ? [] : membersOf(db, documentId);
}

// ---------------------------------------------------------------------------
// Version history

export async function listVersions(userId: string, documentId: string): Promise<VersionSummary[]> {
  const db = getDb();
  await authorize(db, userId, documentId, "read", "see the history");
  return db
    .select({
      id: versions.id,
      revision: versions.revision,
      authorName: users.displayName,
      restoredFrom: versions.restoredFrom,
      savedAt: versions.updatedAt,
    })
    .from(versions)
    .leftJoin(users, eq(users.id, versions.authorId))
    .where(eq(versions.documentId, documentId))
    .orderBy(desc(versions.updatedAt))
    .limit(50);
}

export async function getVersion(
  userId: string,
  documentId: string,
  versionId: unknown,
): Promise<{ id: string; title: string; body: JSONContent; savedAt: Date }> {
  const db = getDb();
  await authorize(db, userId, documentId, "read", "see the history");
  if (!isUuid(versionId)) throw new AppError("invalid", "That version no longer exists.");
  const [version] = await db
    .select({ id: versions.id, title: versions.title, body: versions.body, savedAt: versions.updatedAt })
    .from(versions)
    .where(and(eq(versions.id, versionId), eq(versions.documentId, documentId)));
  if (!version) throw new AppError("invalid", "That version no longer exists.");
  return version;
}

/**
 * Restoring writes the old body as a new revision and records it as its own
 * history entry, so a restore can itself be undone from the history list.
 */
export async function restoreVersion(
  userId: string,
  documentId: string,
  versionId: unknown,
): Promise<{ body: JSONContent; revision: number }> {
  const version = await getVersion(userId, documentId, versionId);
  return getDb().transaction(async (tx) => {
    await authorize(tx, userId, documentId, "restore", "restore an earlier version");
    const now = new Date();
    const [saved] = await tx
      .update(documents)
      .set({ body: version.body, revision: sql`${documents.revision} + 1`, lastEditedBy: userId, updatedAt: now })
      .where(eq(documents.id, documentId))
      .returning({ revision: documents.revision, title: documents.title });
    if (!saved) throw unavailable();
    await recordVersion(tx, {
      documentId,
      userId,
      revision: saved.revision,
      title: saved.title,
      body: version.body,
      now,
      restoredFrom: version.savedAt,
    });
    return { body: version.body, revision: saved.revision };
  });
}
