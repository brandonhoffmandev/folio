import type { JSONContent } from "@tiptap/core";
import { sql } from "drizzle-orm";
import { hashPassword } from "@/lib/auth/password";
import type { Database } from "./index";
import { documents, memberships, users, versions, type MemberRole } from "./schema";

/** Shared password for every demo account. Listed in the README and on the sign-in page. */
export const DEMO_PASSWORD = "folio-demo";

export const DEMO_USERS = [
  { id: "7f1c2a4e-8d0b-4c55-9a1e-3b6f0d2c9a01", email: "priya@folio.test", displayName: "Priya Raman", avatarHue: 265 },
  {
    id: "7f1c2a4e-8d0b-4c55-9a1e-3b6f0d2c9a02",
    email: "marcus@folio.test",
    displayName: "Marcus Chen",
    avatarHue: 160,
  },
  { id: "7f1c2a4e-8d0b-4c55-9a1e-3b6f0d2c9a03", email: "elena@folio.test", displayName: "Elena Ortiz", avatarHue: 20 },
] as const;

const [priya, marcus, elena] = DEMO_USERS;

// Tiny builders so the seed content stays readable.
const text = (value: string, ...marks: string[]): JSONContent => ({
  type: "text",
  text: value,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
});
const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const h = (level: 1 | 2 | 3, value: string): JSONContent => ({
  type: "heading",
  attrs: { level },
  content: [text(value)],
});
const items = (...entries: (string | JSONContent[])[]) =>
  entries.map((entry) => ({ type: "listItem", content: [p(...(typeof entry === "string" ? [text(entry)] : entry))] }));
const ul = (...entries: (string | JSONContent[])[]): JSONContent => ({
  type: "bulletList",
  content: items(...entries),
});
const ol = (...entries: (string | JSONContent[])[]): JSONContent => ({
  type: "orderedList",
  content: items(...entries),
});
const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });

type SeedDocument = {
  id: string;
  title: string;
  owner: string;
  members: { userId: string; role: Exclude<MemberRole, "owner"> }[];
  body: JSONContent;
};

export const DEMO_DOCUMENTS: SeedDocument[] = [
  {
    id: "0b9e4d7a-51c3-4f0e-8a6d-2c1f5e7b3d10",
    title: "Folio product brief",
    owner: priya.id,
    members: [
      { userId: marcus.id, role: "editor" },
      { userId: elena.id, role: "viewer" },
    ],
    body: doc(
      h(1, "Folio product brief"),
      p(
        text("Folio is a lightweight place for teams to "),
        text("write, share and revise", "bold"),
        text(" working documents without leaving the browser."),
      ),
      h(2, "Goals for this release"),
      ol(
        "Writing feels like a real editor: headings, lists and inline formatting.",
        "Sharing is explicit: every document shows who can edit and who can only read.",
        [text("Nothing is lost: autosave, conflict detection and "), text("version history", "italic"), text(".")],
      ),
      h(2, "Open questions"),
      ul("Do we need comments before real-time co-editing?", [
        text("Should viewers be able to "),
        text("export", "underline"),
        text(" documents?"),
      ]),
      p(text("Marcus can edit this brief. Elena can read it. Try both.", "italic")),
    ),
  },
  {
    id: "0b9e4d7a-51c3-4f0e-8a6d-2c1f5e7b3d20",
    title: "Sprint 14 retro",
    owner: marcus.id,
    members: [{ userId: priya.id, role: "viewer" }],
    body: doc(
      h(1, "Sprint 14 retro"),
      h(3, "What went well"),
      ul("Import from Word worked on the first try for most files.", "Fewer review round-trips on the sharing dialog."),
      h(3, "What to change"),
      ul([text("Agree on autosave timing "), text("before", "bold"), text(" building the editor.")]),
      p(text("Priya has view-only access to this page.")),
    ),
  },
  {
    id: "0b9e4d7a-51c3-4f0e-8a6d-2c1f5e7b3d30",
    title: "Interview loop notes",
    owner: elena.id,
    members: [],
    body: doc(
      h(1, "Interview loop notes"),
      p(text("Private to Elena. Nobody else can open this document, even with the link.")),
    ),
  },
];

/**
 * Idempotent and non-destructive: rows that already exist are left alone, so
 * running it on every deploy never wipes what people changed in the demo.
 */
export async function seed(db: Database): Promise<void> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await db
    .insert(users)
    .values(DEMO_USERS.map((u) => ({ ...u, passwordHash })))
    .onConflictDoNothing();

  for (const d of DEMO_DOCUMENTS) {
    const inserted = await db
      .insert(documents)
      .values({ id: d.id, title: d.title, body: d.body, lastEditedBy: d.owner })
      .onConflictDoNothing()
      .returning({ id: documents.id });
    if (inserted.length === 0) continue; // already seeded earlier

    await db
      .insert(memberships)
      .values([
        { documentId: d.id, userId: d.owner, role: "owner" as const },
        ...d.members.map((m) => ({ documentId: d.id, userId: m.userId, role: m.role, invitedBy: d.owner })),
      ])
      .onConflictDoNothing();
    await db
      .insert(versions)
      .values({ documentId: d.id, revision: 1, title: d.title, body: d.body, authorId: d.owner });
  }
}

/** Wipes every table. Only used by `npm run db:reset` and the e2e setup. */
export async function wipe(db: Database): Promise<void> {
  await db.execute(sql`truncate table ${users}, ${documents} restart identity cascade`);
}
