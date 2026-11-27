# Folio

Folio is a small document editor for teams. You can write formatted documents, import Word and Markdown files, share them with someone as an editor or a viewer, and step back through older versions.

**Live app:** https://folio-topaz-two.vercel.app

![Editor](docs/screenshots/03-editor.png)

## Demo accounts

Every account uses the password **`folio-demo`**. On the sign-in page, clicking an account fills in the form for you.

| Account             | Name        | Starting state                                                                                                           |
| ------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| `priya@folio.test`  | Priya Raman | Owns **Folio product brief**, shared with Marcus (can edit) and Elena (can view). Can view Marcus's **Sprint 14 retro**. |
| `marcus@folio.test` | Marcus Chen | Can edit Priya's brief. Owns **Sprint 14 retro**.                                                                        |
| `elena@folio.test`  | Elena Ortiz | Can view Priya's brief. Owns **Interview loop notes**, which nobody else can open.                                       |

### A three-minute tour

1. Sign in as **Priya** and open _Folio product brief_. Format some text, wait for "Saved just now", and reload the page. The formatting is still there.
2. Click **History**, pick the older entry, and click **Restore this version**. The restore shows up as a new entry, so it can be undone too.
3. Click **Share** and change Marcus from **Can edit** to **Can view**.
4. Sign out and sign in as **Marcus**. The brief is under **Shared with me** with a _Can view_ badge, and it opens read-only.
5. As Marcus, paste the address of Elena's _Interview loop notes_ (`/d/0b9e4d7a-51c3-4f0e-8a6d-2c1f5e7b3d30`). You get the same "isn't available" page as for a document that doesn't exist.
6. Drop a `.md`, `.txt` or `.docx` file on the dashboard. It becomes a new document you own.

To see the conflict banner, open the same document as Priya and Marcus in two different browsers (or one private window). Type in one, wait for it to save, then type in the other.

> The live app is shared by everyone who tries it, so you may see other people's edits. Deploys never overwrite existing data. To start over locally, run `npm run db:reset -- --yes`.

## Features

| Area                | Details                                                                                                                                                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Editing**         | Rich text: bold, italic, underline, strikethrough, three heading levels, bulleted and numbered lists, quotes, text alignment, undo/redo. Markdown shortcuts (`#`, `-`, `1.`) and the usual keyboard shortcuts work. ⌘/Ctrl+S saves immediately.                        |
| **Saving**          | Autosaves about a second after you stop typing, and the header shows the status ("Saving…", "Saved just now", "Offline. Retrying…"). Rename by clicking the title.                                                                                                     |
| **Conflicts**       | Each document has a revision number. If someone else saved since you loaded, your save is refused and you choose: **Load their version**, or **Save mine as a copy**. Neither option deletes anyone's work.                                                            |
| **Version history** | Saves are grouped into entries per person (one entry per 10-minute stretch of editing). You can preview any entry and restore it.                                                                                                                                      |
| **Sharing**         | Owners share by email as **Can edit** or **Can view**, and can change or remove access later. People who were shared a document can leave it. The dashboard separates **Owned by me** from **Shared with me**. Every rule is enforced on the server.                   |
| **Import**          | **Word (.docx), Markdown (.md) or plain text (.txt), up to 3 MB.** Each file becomes a new document. Headings, lists, bold, italic, underline and links come through. Images are left out and tables become plain paragraphs, and Folio tells you when either happens. |
| **Export**          | Download any document you can open as Markdown.                                                                                                                                                                                                                        |

## Running it locally

You need **Node.js 22 or newer** and a Postgres database.

```bash
npm install
cp .env.example .env.local        # points at the Docker database below
docker compose up -d              # Postgres 17 on localhost:5433
npm run db:migrate && npm run db:seed
npm run dev                       # http://localhost:3000
```

Any Postgres works. To use something other than Docker, such as a free Neon database, put its connection string in `DATABASE_URL` in `.env.local`.

### Scripts

| Command                                                 | What it does                                                                                                                                                               |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                           | Development server                                                                                                                                                         |
| `npm test`                                              | Unit and integration tests (Vitest). These need no database, because they start an in-memory Postgres (PGlite).                                                            |
| `npm run test:e2e`                                      | Playwright tests against a production build. They need `E2E_DATABASE_URL` pointing at a database **that will be wiped**. Run `npx playwright install chromium` once first. |
| `npm run lint` / `npm run typecheck` / `npm run format` | ESLint / TypeScript / Prettier                                                                                                                                             |
| `npm run db:migrate` / `db:seed`                        | Apply migrations / add the demo data. Safe to run repeatedly.                                                                                                              |
| `npm run db:reset -- --yes`                             | Delete everything and re-seed                                                                                                                                              |
| `npm run db:generate`                                   | Create a new migration after changing `lib/db/schema.ts`                                                                                                                   |

## Tests

- **`tests/permissions.test.ts`:** every role against every action.
- **`tests/service.test.ts`:** the document service running against real Postgres with the real migrations. It covers:
  - who can open, edit, rename, share, restore and delete a document
  - stale saves being refused with the name of the person who saved last
  - renames that don't trigger conflicts
  - schema validation, including `javascript:` links
  - version folding and restore
  - adding, changing, removing and leaving members
  - cascade deletes and the one-owner rule
- **`tests/autosave.test.ts`:** the autosave state machine:
  - debouncing
  - only one save at a time, with the next save based on the new revision
  - pausing on a conflict
  - retrying with increasing delays when offline
  - locking when access is lost
- **`tests/importer.test.ts`:** Markdown, text and generated `.docx` files keep their structure. Scripts, image tags and unsafe links are dropped. Bad files get specific error messages.
- **`tests/markdown-export.test.ts`:** exported Markdown parses back to the same structure.
- **`e2e/sharing.spec.ts`:** three browser sessions. Priya writes, formats, reloads and shares view-only. Elena sees the document read-only under _Shared with me_. Marcus gets a 404. It also covers importing a file and rejecting an unsupported one.

## Deployment

The app runs on Vercel with a free Neon Postgres database added through the Vercel Marketplace.

1. Import the repository into Vercel.
2. Under **Storage**, add **Neon**. This sets `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct).
3. Deploy. `vercel-build` runs `scripts/db.ts deploy`, which applies migrations over the direct connection and adds the demo data if it's missing, and then runs `next build`.

Only production builds touch the database schema. Preview builds skip that step, because they share the same demo database.

No other secrets are needed. Sessions are random tokens stored in the database, not signed cookies.

## Project layout

```
app/
  (workspace)/        dashboard and sidebar (signed in)
  d/[id]/             editor page, "unavailable" page, /export download
  login/              sign-in
  actions/            Server Actions: sign-in, documents, members, history
components/           editor, toolbar, share dialog, history panel, import
lib/
  documents/          service.ts (every read and write), permissions, import, export, body validation
  db/                 Drizzle schema, connection, seed
  auth/               scrypt passwords, database sessions
  editor/             the editor schema, shared by browser and server
  autosave.ts         autosave state machine (no React)
drizzle/              SQL migrations
tests/  e2e/          Vitest and Playwright
docs/                 architecture note, AI workflow note, screenshots
```

## Status

**Working:** everything listed under Features, deployed, with automated tests.

**Not built on purpose** (reasons in [docs/architecture-note.md](docs/architecture-note.md)): real-time co-editing and live cursors, comments, images and tables, PDF export, sign-up and password reset, invitations to people without an account.

**With another 2–4 hours:**

1. **Presence:** show who else has the document open, by having the editor send a heartbeat every few seconds. It would warn people before a conflict instead of after.
2. **Comments on a text range,** stored next to the document and anchored to editor positions.
3. **Rate limiting on sign-in,** plus an audit log of sharing changes.
4. **Images,** using Vercel Blob for storage, which also lets `.docx` imports keep their pictures.

## More

- [docs/architecture-note.md](docs/architecture-note.md): what I prioritized and why
- [docs/ai-workflow-note.md](docs/ai-workflow-note.md): how I used AI tools and checked their output
- [SUBMISSION.md](SUBMISSION.md): what's in the submission
