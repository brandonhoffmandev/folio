# Architecture note

## What I prioritized

The brief asks for a coherent slice of a shared editor, not a Google Docs clone. I picked three properties a team needs before it trusts a shared editor, and built the features around them:

1. **You don't lose work.** That means autosave with a visible status, refusing stale writes instead of silently overwriting them, conflict choices that don't destroy anything, and a version history you can restore from. Version history was my one stretch feature, because it's what makes the rest safe to use.
2. **Access rules hold up.** The policy is one table of roles and actions. A single service module is the only code that touches the tables, and it checks the policy on every call. Tests cover every role against every action.
3. **Formatting comes back exactly as it was saved.** Content is stored as editor JSON and validated against the editor's own schema on every write, so a document that saves can always be opened again.

I also wanted reviewers to be able to try every role in a few minutes, so the seed data sets up an owner, an editor, a viewer and an outsider.

## Stack

|           | Choice                                                     | Why                                                                                                                                                                                                                                                     |
| --------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App       | Next.js 16 (App Router), React 19, TypeScript              | One deployable unit for UI and server code, with Server Components for reads.                                                                                                                                                                           |
| Mutations | **Server Actions** returning `Result` objects              | No hand-written REST layer or fetch wrapper. Next.js checks the request origin on every action. Actions return typed error results instead of throwing, because thrown errors are redacted in production and the user would only see a generic failure. |
| Editor    | Tiptap 3 (ProseMirror)                                     | Gives a real document schema, which I reuse on the server for validation and import.                                                                                                                                                                    |
| Database  | Postgres (Neon) through Drizzle ORM and `postgres.js`      | Relational data with constraints that enforce the rules: one owner per document, cascading deletes.                                                                                                                                                     |
| Tests     | Vitest with PGlite (Postgres compiled to WASM), Playwright | Service tests run real SQL with no mocks and no database to install.                                                                                                                                                                                    |
| Hosting   | Vercel and Neon, both on free tiers                        |                                                                                                                                                                                                                                                         |

## Data model

```
users        id, email (unique, lower-case), display_name, avatar_hue, password_hash
sessions     token_hash (PK), user_id → users, expires_at
documents    id, title, body jsonb, revision int, last_edited_by → users, timestamps
memberships  (document_id, user_id) PK, role enum(owner | editor | viewer), invited_by
             └ partial unique index: one 'owner' row per document
versions     id, document_id → documents, revision, title, body jsonb, author_id,
             restored_from (set when the entry came from a restore), created_at, updated_at
```

**The owner is a row in `memberships`, not a column on `documents`.** "What can this user do with this document?" is then a single primary-key lookup, and the dashboard query is one join. The cost is an invariant that a column would give for free: exactly one owner. A partial unique index enforces it, and a test proves the database rejects a second owner. Shares are upserts that can never touch the owner row (`ON CONFLICT … DO UPDATE … WHERE role <> 'owner'`).

## Access control

|        | read / export | edit | rename | restore a version | manage members | delete |
| ------ | :-----------: | :--: | :----: | :---------------: | :------------: | :----: |
| owner  |       ✓       |  ✓   |   ✓    |         ✓         |       ✓        |   ✓    |
| editor |       ✓       |  ✓   |   ✓    |         ✓         |                |        |
| viewer |       ✓       |      |        |                   |                |        |

- `lib/documents/permissions.ts` holds the table and `can(role, action)`. The UI uses the same function to hide controls, but that is only a convenience: every service function calls `authorize()` first.
- **No membership looks the same as no document.** Both give "This document isn't available" with a 404, so nobody can find out whether a document id exists. A member whose role is too low gets a specific "forbidden" message, because they already know the document exists.
- Non-owners can leave a document. Owners can't leave their own; they delete it instead.
- **Sessions** are 32 random bytes in an httpOnly, SameSite=Lax cookie. The database stores only the token's SHA-256, so a leaked table can't be replayed as sessions, and signing out really ends the session server-side. I chose this over signed stateless cookies (JWTs) because it allows that revocation and needs no signing secret to manage. Passwords use scrypt from Node's standard library, so there are no native modules to build.
- `proxy.ts` only redirects visitors who have no cookie at all. It never makes access decisions.

## Saving, conflicts and history

**Autosave** (`lib/autosave.ts`) is a small state machine with no React in it, so it can be unit tested on its own.

- It waits one second after the last keystroke, and **only one save is ever in flight**. Edits made during a save are sent next, using the revision the server just returned. Without that rule, a fast typist would get conflicts against their own previous save.
- **Network failures retry** after 2s, 5s and then 10s, and the header shows "Offline. Retrying…".
- **Validation errors pause autosave until the next edit**, so the same rejected content isn't resent in a loop.
- **Losing access stops autosave.** That covers being removed, the document being deleted, and the session expiring. The editor becomes read-only and explains why.
- Pending changes are flushed when you switch tabs or leave the page inside the app. Closing the tab with unsaved changes triggers the browser's "leave site?" prompt.

**Optimistic concurrency.** A save runs a single statement and reads the result back through `RETURNING`:

```sql
UPDATE documents SET body = $1, revision = revision + 1 … WHERE id = $2 AND revision = $base RETURNING revision
```

No returned row means someone else saved first. The user sees who it was and picks one of two options:

- **Load their version** discards your local changes and continues from the latest revision.
- **Save mine as a copy** puts your text in a new document you own.

I deliberately left out "overwrite theirs": it's the one choice that loses somebody's work, and once version history exists it's never necessary. Renames don't change the revision, so renaming a document while typing can't conflict with your own autosave.

**Version history** records a snapshot in the same transaction as each save. Saves by the same person within 10 minutes are folded into their latest entry, so the list reads like "Marcus, 3:42 PM" rather than one row per pause in typing. Restoring writes the old content as a new revision and adds its own entry, so a restore can itself be undone. History is capped at the latest 50 entries in the UI.

## Import and export

```
upload ─▶ check extension and size ─▶ to HTML ─────────────────▶ Tiptap JSON via the editor schema ─▶ validate ─▶ new document
          (.docx must be a ZIP,        .md:   markdown-it, raw HTML off
           text must be UTF-8)         .docx: mammoth, images counted and dropped
                                       .txt:  escaped paragraphs
```

- **Parsing through the editor schema also sanitizes the file.** ProseMirror keeps only the nodes and marks the schema defines, so scripts, iframes, styles and event handlers disappear.
- Link targets get a separate check, because the schema accepts any `href` string. The check runs on **every** save, not only on import, so a hand-crafted request can't store a `javascript:` link either.
- **Upload limits:** files are capped at **3 MB**, and Server Actions accept bodies up to 4 MB. Vercel rejects request bodies over 4.5 MB before the app runs, and the gap leaves room for multipart overhead. The browser checks size and type before uploading, and the server checks again.
- **Import notices:** when a `.docx` contained images or tables, the new document opens with a note saying they were left out or flattened.
- **Export** turns the JSON into CommonMark using a small serializer written for exactly this schema. Underline becomes `<u>`, and a test parses the output back to check the structure survives.

## Persistence and environments

- **Production:** Neon's pooled connection string, using `postgres.js` with `prepare: false`, because PgBouncer in transaction mode doesn't support prepared statements.
  - Migrations use the direct (unpooled) connection.
  - The connection opens lazily, so `next build` never needs the database.
- **Deploys:** `vercel-build` migrates and seeds before `next build`, but only for production builds.
  - The seed is idempotent and never overwrites anything: fixed ids with `ON CONFLICT DO NOTHING`.
  - Preview builds skip the step, so a branch can't change the shared schema.
- **Local development:** any Postgres. A `docker-compose.yml` is included.
- **Tests:** each test file starts an in-memory PGlite with the real migrations applied.

## Scope cuts

| Not built                                              | Why                                                                                                                                                                                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Real-time co-editing (CRDTs such as Yjs), live cursors | It needs a stateful WebSocket service next to Vercel's serverless functions, plus a different storage model. It's too much for the timebox. Revision checks and version history make concurrent editing safe without it. |
| Presence ("Marcus is editing")                         | It's first on my next list: a heartbeat would warn people before a conflict rather than after.                                                                                                                           |
| Comments and suggestions                               | A feature of its own: anchoring comments to text ranges that keep moving as people edit.                                                                                                                                 |
| Images and tables                                      | They need file storage and more editor UI. Import says clearly what it leaves out.                                                                                                                                       |
| Sign-up, password reset, inviting people by email      | The seeded accounts are enough to show sharing between users, without building email delivery.                                                                                                                           |
| Rate limiting, audit log                               | Origin checks on Server Actions and SameSite cookies cover CSRF for this scope. Rate limiting on sign-in is on the next list.                                                                                            |

## Known limitations

- History folds saves per person into 10-minute windows, so it can't restore a state from inside one of those windows.
- Shares only work for people who already have an account.
- Everyone trying the live demo shares the same seeded accounts and documents.
