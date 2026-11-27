import type { JSONContent } from "@tiptap/core";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db";
import { documents, memberships, versions } from "@/lib/db/schema";
import { DEMO_DOCUMENTS, DEMO_USERS, seed } from "@/lib/db/seed";
import * as svc from "@/lib/documents/service";
import { AppError } from "@/lib/errors";
import { startTestDatabase } from "./helpers/test-db";

const [priya, marcus, elena] = DEMO_USERS;
const [brief, retro, privateNotes] = DEMO_DOCUMENTS;
const body = (text: string): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

async function errorCode(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (err) {
    if (err instanceof AppError) return err.code;
    throw err;
  }
}

let db: Database;
let stop: () => Promise<void>;

beforeAll(async () => {
  ({ db, stop } = await startTestDatabase());
});
afterAll(() => stop());

describe("listing", () => {
  it("separates documents a user owns from ones shared with them", async () => {
    const list = await svc.listDocuments(priya.id);
    const owned = list.filter((d) => d.role === "owner").map((d) => d.title);
    const shared = list.filter((d) => d.role !== "owner").map((d) => [d.title, d.role, d.ownerName]);
    expect(owned).toContain(brief!.title);
    expect(shared).toEqual([[retro!.title, "viewer", "Marcus Chen"]]);
    expect(list.map((d) => d.title)).not.toContain(privateNotes!.title);
  });

  it("seeding twice changes nothing", async () => {
    const before = await db.select().from(memberships);
    await seed(db);
    expect(await db.select().from(memberships)).toHaveLength(before.length);
  });
});

describe("access control", () => {
  it("hides documents from non-members and treats junk ids the same way", async () => {
    expect(await errorCode(svc.openDocument(marcus.id, privateNotes!.id))).toBe("unavailable");
    expect(await errorCode(svc.openDocument(marcus.id, "not-a-uuid"))).toBe("unavailable");
    expect(await errorCode(svc.openDocument(marcus.id, "00000000-0000-4000-8000-000000000000"))).toBe("unavailable");
  });

  it("lets viewers read but not write, rename, restore or share", async () => {
    const opened = await svc.openDocument(elena.id, brief!.id);
    expect(opened.role).toBe("viewer");
    expect(await errorCode(svc.saveBody(elena.id, brief!.id, body("hi"), opened.revision))).toBe("forbidden");
    expect(await errorCode(svc.renameDocument(elena.id, brief!.id, "Mine now"))).toBe("forbidden");
    expect(await errorCode(svc.shareDocument(elena.id, brief!.id, "marcus@folio.test", "viewer"))).toBe("forbidden");
    const [first] = await svc.listVersions(elena.id, brief!.id);
    expect(await errorCode(svc.restoreVersion(elena.id, brief!.id, first!.id))).toBe("forbidden");
  });

  it("lets editors edit and rename but not share or delete", async () => {
    const opened = await svc.openDocument(marcus.id, brief!.id);
    const saved = await svc.saveBody(marcus.id, brief!.id, body("Edited by Marcus"), opened.revision);
    expect(saved.status).toBe("saved");
    await svc.renameDocument(marcus.id, brief!.id, "  Folio   brief v2 ");
    expect((await svc.openDocument(priya.id, brief!.id)).title).toBe("Folio brief v2");
    expect(await errorCode(svc.shareDocument(marcus.id, brief!.id, "elena@folio.test", "editor"))).toBe("forbidden");
    expect(await errorCode(svc.deleteDocument(marcus.id, brief!.id))).toBe("forbidden");
  });
});

describe("saving", () => {
  it("rejects a stale revision instead of overwriting, and names who saved last", async () => {
    const { id } = await svc.createDocument(priya.id, { title: "Race" });
    await svc.shareDocument(priya.id, id, "marcus@folio.test", "editor");
    const start = (await svc.openDocument(priya.id, id)).revision;

    const marcusSave = await svc.saveBody(marcus.id, id, body("Marcus first"), start);
    expect(marcusSave).toMatchObject({ status: "saved", revision: start + 1 });

    const priyaSave = await svc.saveBody(priya.id, id, body("Priya, stale"), start);
    expect(priyaSave).toEqual({ status: "conflict", revision: start + 1, editedBy: "Marcus Chen" });
    expect((await svc.latestBody(priya.id, id)).body).toEqual(body("Marcus first"));
  });

  it("does not bump the revision on rename, so renaming can't conflict with typing", async () => {
    const { id } = await svc.createDocument(priya.id);
    const before = (await svc.openDocument(priya.id, id)).revision;
    await svc.renameDocument(priya.id, id, "Renamed");
    expect((await svc.openDocument(priya.id, id)).revision).toBe(before);
    expect(await svc.saveBody(priya.id, id, body("still fine"), before)).toMatchObject({ status: "saved" });
  });

  it("validates titles and content against the editor schema", async () => {
    const { id } = await svc.createDocument(priya.id);
    const rev = (await svc.openDocument(priya.id, id)).revision;
    expect(await errorCode(svc.renameDocument(priya.id, id, "   "))).toBe("invalid");
    expect(await errorCode(svc.renameDocument(priya.id, id, "x".repeat(151)))).toBe("invalid");
    expect(await errorCode(svc.saveBody(priya.id, id, { type: "doc", content: [{ type: "iframe" }] }, rev))).toBe(
      "invalid",
    );
    expect(await errorCode(svc.saveBody(priya.id, id, { type: "paragraph" }, rev))).toBe("invalid");
    expect(await errorCode(svc.saveBody(priya.id, id, body("x"), -1))).toBe("invalid");
    const scriptLink: JSONContent = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "click", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }],
        },
      ],
    };
    expect(await errorCode(svc.saveBody(priya.id, id, scriptLink, rev))).toBe("invalid");
  });

  it("saves a conflicting draft as a new document owned by the person who wrote it", async () => {
    const copy = await svc.saveAsCopy(elena.id, brief!.id, body("Elena's take"));
    const opened = await svc.openDocument(elena.id, copy.id);
    expect(opened.role).toBe("owner");
    expect(opened.title).toMatch(/\(my copy\)$/);
    expect(opened.body).toEqual(body("Elena's take"));
  });
});

describe("version history", () => {
  it("folds rapid saves by one person into one entry and starts a new one for someone else", async () => {
    const { id } = await svc.createDocument(priya.id, { title: "History" });
    await svc.shareDocument(priya.id, id, "marcus@folio.test", "editor");
    let rev = (await svc.openDocument(priya.id, id)).revision;

    // The first save folds into the creation entry (same author, same minute).
    for (const text of ["one", "one two", "one two three"]) {
      const r = await svc.saveBody(priya.id, id, body(text), rev);
      if (r.status !== "saved") throw new Error("unexpected conflict");
      rev = r.revision;
    }
    expect(await svc.listVersions(priya.id, id)).toHaveLength(1);

    const r = await svc.saveBody(marcus.id, id, body("Marcus was here"), rev);
    expect(r.status).toBe("saved");
    const list = await svc.listVersions(priya.id, id);
    expect(list.map((v) => v.authorName)).toEqual(["Marcus Chen", "Priya Raman"]);
  });

  it("restores an old version as a new revision and keeps everything in the history", async () => {
    const { id } = await svc.createDocument(priya.id, { title: "Restore me", body: body("original") });
    // Make the creation entry old enough that the next save starts a new one.
    await db
      .update(versions)
      .set({ updatedAt: new Date(Date.now() - svc.VERSION_FOLD_WINDOW_MS - 1000) })
      .where(eq(versions.documentId, id));
    const rev = (await svc.openDocument(priya.id, id)).revision;
    await svc.saveBody(priya.id, id, body("rewritten"), rev);

    const [, original] = await svc.listVersions(priya.id, id);
    const restored = await svc.restoreVersion(priya.id, id, original!.id);
    expect(restored.body).toEqual(body("original"));
    expect(restored.revision).toBe(rev + 2);

    const history = await svc.listVersions(priya.id, id);
    expect(history).toHaveLength(3);
    expect(history[0]!.restoredFrom).not.toBeNull();
    expect((await svc.latestBody(priya.id, id)).body).toEqual(body("original"));
  });
});

describe("membership", () => {
  it("adds, changes and removes members, and never lets a share touch the owner", async () => {
    const { id } = await svc.createDocument(priya.id, { title: "Members" });
    let members = await svc.shareDocument(priya.id, id, "  MARCUS@folio.test ", "viewer");
    expect(members.map((m) => [m.displayName, m.role])).toEqual([
      ["Priya Raman", "owner"],
      ["Marcus Chen", "viewer"],
    ]);

    // Sharing again with an existing member updates their role.
    members = await svc.shareDocument(priya.id, id, "marcus@folio.test", "editor");
    expect(members.find((m) => m.userId === marcus.id)?.role).toBe("editor");

    members = await svc.changeMemberRole(priya.id, id, marcus.id, "viewer");
    expect(members.find((m) => m.userId === marcus.id)?.role).toBe("viewer");

    expect(await errorCode(svc.shareDocument(priya.id, id, "priya@folio.test", "viewer"))).toBe("invalid");
    expect(await errorCode(svc.changeMemberRole(priya.id, id, priya.id, "viewer"))).toBe("invalid");
    expect(await errorCode(svc.shareDocument(priya.id, id, "ghost@folio.test", "viewer"))).toBe("invalid");
    expect(await errorCode(svc.shareDocument(priya.id, id, "not-an-email", "viewer"))).toBe("invalid");
    expect(await errorCode(svc.shareDocument(priya.id, id, "elena@folio.test", "owner"))).toBe("invalid");

    members = await svc.removeMember(priya.id, id, marcus.id);
    expect(members).toHaveLength(1);
    expect(await errorCode(svc.openDocument(marcus.id, id))).toBe("unavailable");
  });

  it("lets a member leave, but not the owner, and stops non-owners removing others", async () => {
    const { id } = await svc.createDocument(priya.id, { title: "Leaving" });
    await svc.shareDocument(priya.id, id, "marcus@folio.test", "editor");
    await svc.shareDocument(priya.id, id, "elena@folio.test", "viewer");

    expect(await errorCode(svc.removeMember(marcus.id, id, elena.id))).toBe("forbidden");
    expect(await errorCode(svc.removeMember(priya.id, id, priya.id))).toBe("invalid");
    expect(await svc.removeMember(elena.id, id, elena.id)).toEqual([]);
    expect(await errorCode(svc.openDocument(elena.id, id))).toBe("unavailable");
  });

  it("deleting a document removes its memberships and versions too", async () => {
    const { id } = await svc.createDocument(priya.id, { title: "Doomed" });
    await svc.shareDocument(priya.id, id, "elena@folio.test", "viewer");
    await svc.deleteDocument(priya.id, id);
    expect(await db.select().from(documents).where(eq(documents.id, id))).toHaveLength(0);
    expect(await db.select().from(memberships).where(eq(memberships.documentId, id))).toHaveLength(0);
    expect(await db.select().from(versions).where(eq(versions.documentId, id))).toHaveLength(0);
  });

  it("allows exactly one owner per document at the database level", async () => {
    const { id } = await svc.createDocument(priya.id, { title: "One owner" });
    await expect(db.insert(memberships).values({ documentId: id, userId: marcus.id, role: "owner" })).rejects.toThrow();
  });
});
