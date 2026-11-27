# Submission: Folio

**Candidate:** Brandon Hoffman

|                       |                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| **Live app**          | https://folio-topaz-two.vercel.app                                                                     |
| **Source**            | https://github.com/brandonhoffmandev/folio                                                             |
| **Walkthrough video** | see `VIDEO_URL.txt`                                                                                    |
| **Test accounts**     | `priya@folio.test`, `marcus@folio.test`, `elena@folio.test`. Password for all three: **`folio-demo`**. |

## Contents of this folder

| Item                   | What it is                                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`            | Features, demo accounts, a three-minute tour, how to run it locally, scripts, tests, deployment, status and next steps                   |
| `architecture-note.md` | What I prioritized and why: data and access model, autosave and conflicts, version history, import and export, scope cuts                |
| `ai-workflow-note.md`  | Which AI tools I used, where they helped, what I changed or rejected, and how I verified the result                                      |
| `SUBMISSION.md`        | This file                                                                                                                                |
| `LIVE_URL.txt`         | Live app link and test accounts                                                                                                          |
| `VIDEO_URL.txt`        | Walkthrough video link                                                                                                                   |
| `screenshots/`         | Nine screenshots: sign-in, documents list, editor, share dialog, version history, conflict banner, view-only, "unavailable" page, mobile |
| `folio-source.zip`     | Full source, the same as the GitHub repository. `node_modules`, build output and local env files are excluded.                           |

In the source, the app code is in `app/`, `components/` and `lib/`. Migrations are in `drizzle/`, tests in `tests/` and `e2e/`, database scripts in `scripts/`, and the notes plus screenshots in `docs/`.

## Trying the sharing flow

| Account | Starting state                                                                                                              |
| ------- | --------------------------------------------------------------------------------------------------------------------------- |
| Priya   | Owns _Folio product brief_: Marcus can edit it and Elena can view it. Can view Marcus's _Sprint 14 retro_.                  |
| Marcus  | Can edit Priya's brief. Owns _Sprint 14 retro_.                                                                             |
| Elena   | Can view the brief. Owns _Interview loop notes_, which is shared with nobody, so the others get the "isn't available" page. |

## Running locally

```bash
npm install
cp .env.example .env.local
docker compose up -d                  # or set DATABASE_URL to any Postgres
npm run db:migrate && npm run db:seed
npm run dev                           # http://localhost:3000
npm test                              # no database needed
```

Requires Node.js 22 or newer. Full details are in `README.md`.

## Status

**Working end to end:**

- Creating, renaming, editing and deleting documents, with rich text (bold, italic, underline, strikethrough, three heading levels, lists, quotes, alignment)
- Autosave with a visible status
- Import of .docx, .md and .txt files as new documents
- Owner, editor and viewer sharing enforced on the server, with _Owned by me_ and _Shared with me_ kept separate
- Postgres persistence
- Conflict detection with non-destructive resolution
- Stretch work: version history with restore, viewer/editor roles, and Markdown export
- Automated tests (unit, integration and end-to-end) and a live deployment

**Not built (deliberate cuts, explained in the architecture note):** real-time co-editing and presence, comments, images and tables, PDF export, sign-up and password reset, inviting people who don't have an account.

**Next 2–4 hours:** presence indicators, comments anchored to text ranges, sign-in rate limiting with an audit log of sharing changes, then image support.
