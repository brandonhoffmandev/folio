import type { JSONContent } from "@tiptap/core";
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Stored lower-case; see normalizeEmail(). */
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  /** Tailwind-friendly hue used for the avatar chip. Purely cosmetic. */
  avatarHue: integer("avatar_hue").notNull().default(200),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

/**
 * Server-side sessions. The cookie holds a random token; we only store its
 * SHA-256, so a leaked table can't be replayed as cookies.
 */
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  /** Tiptap/ProseMirror JSON, validated against the editor schema before every write. */
  body: jsonb("body").$type<JSONContent>().notNull(),
  /** Bumped on every body write; clients send the revision they started from. */
  revision: integer("revision").notNull().default(1),
  lastEditedBy: uuid("last_edited_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memberRole = pgEnum("member_role", ["owner", "editor", "viewer"]);

/**
 * Who can open a document and with which role. The owner is a row here too,
 * so "what can this user do with this doc" is always a single lookup. A
 * partial unique index guarantees exactly one owner row per document.
 */
export const memberships = pgTable(
  "memberships",
  {
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.documentId, t.userId] }),
    index("memberships_user_idx").on(t.userId),
    uniqueIndex("memberships_one_owner_idx")
      .on(t.documentId)
      .where(sql`${t.role} = 'owner'`),
  ],
);

/**
 * Version history. Autosaves from the same person within a short window are
 * folded into one entry, so the list reads like "Marcus, 3:42 PM" rather than
 * one row per keystroke burst.
 */
export const versions = pgTable(
  "versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull(),
    title: text("title").notNull(),
    body: jsonb("body").$type<JSONContent>().notNull(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    /** For entries created by a restore: when the restored version was saved. */
    restoredFrom: timestamp("restored_from", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("versions_document_idx").on(t.documentId, t.updatedAt)],
);

export type MemberRole = (typeof memberRole.enumValues)[number];
export type UserRow = typeof users.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
