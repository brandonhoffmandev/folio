# AI workflow note

## Tools

- **Claude Code** (Anthropic's coding agent, running Claude Opus) did most of the typing. It:
  - checked current package versions and read the Next.js docs that ship inside `node_modules`
  - wrote code, tests and first drafts of these docs
  - ran the dev server, the test suites and a headless browser to check its own work
- **Vitest and Playwright** were the referees. When the AI said something worked, a test or a real browser session had to agree.

I set the direction: the scope and the cuts, version history as the stretch feature, Server Actions instead of a REST layer, database sessions, and a conflict flow that never overwrites anyone's work. The AI drafted, and I read the diffs.

## Where it sped things up

- **Checking versions instead of trusting memory.**
  - `postgres` (postgres.js) had shipped a 4.0 major a few weeks earlier, so I pinned 3.4: I didn't want to find out mid-deploy whether Drizzle's adapter supports 4.0.
  - TypeScript's `latest` tag is now the 7.x native compiler, so I pinned 5.9, which Next's type checking is known to work with.
  - ESLint 10 was out, so I stayed on 9 for the Next.js lint config.
  - The agent read the Next 16 docs for Server Action body limits and for how actions are dispatched. Actions run one at a time per client, which matters for autosave.
- **Boilerplate:** the Drizzle schema and migration, Server Action wrappers, Zod schemas, Tailwind components, the seed data builders.
- **Test scaffolding:**
  - the role × action matrix
  - fake-timer autosave tests
  - a generated `.docx` fixture (built in the test with the `docx` package, so no binary file is committed)
  - the three-browser Playwright flow
- **Screenshots:** a throwaway script drove the production build to take every screenshot in `docs/screenshots/`.

## What I changed or rejected

**A bug that only a real browser showed.** The first manual test of autosave failed every save with "The document content contains something the editor can't display". The code read fine and the unit tests passed. The agent's first guess was two copies of `prosemirror-model` in the server bundle. It changed validation to use the schema's own `nodeFromJSON`; that change was harmless and I kept it, but it didn't fix the bug. The server log had the real cause: _"Cannot access textAlign on the server … temporary client reference"_. ProseMirror builds node attributes with `Object.create(null)`, and React's Server Action serializer won't pass prototype-less objects as data, so they reached the server as opaque references. The fix was to send the body as a JSON string and parse it on the server, which also lets the server check the size before parsing. The lesson I took: read the actual error before theorizing.

**An autosave loop caught in review.** In the first draft of the autosave state machine, when the server rejected a save as invalid, the content was marked dirty. Once the save settled, the controller would immediately resend it, forever. Now a rejection pauses autosave until the next edit, and a test covers it ("doesn't resend the same content automatically").

**A failing test that exposed a real gap.** A generated import test asserted that the output contained no `"javascript:"` anywhere, and it failed. The Markdown `[click](javascript:…)` was correctly kept as visible text, not as a link. I didn't loosen the assertion. I made it precise: the only link `href` must be the safe one. Working that out raised a better question: the editor schema accepts _any_ `href` string, so a hand-crafted save request could store a `javascript:` link even though imports couldn't. Link targets are now checked on every write, with a service test.

**Smaller corrections:**

- `vercel link` silently added `.env*` to `.gitignore`, which would have started ignoring `.env.example`. I reverted it.
- A Playwright `getByRole("alert")` also matched Next.js's hidden route announcer. I scoped it to the actual message.
- Reviewing screenshots at 390 px showed a cramped editor header (a truncated title and a stray "·" separator), and the sticky toolbar could cover the header. Fixed, then re-shot.
- A test helper named `useDatabaseForTests` would have tripped React's hooks lint rule. It's now `setTestDatabase`.

**Design choices I made against the easy default:**

- **No "overwrite theirs" button on conflicts.** "Save mine as a copy" keeps both versions.
- **Demo-account cards fill the sign-in form instead of signing in directly,** so the demo always exercises the real password path.
- **Database sessions instead of signed cookies,** so signing out actually revokes the session.

## How I verified it

1. **47 Vitest tests:**
   - the full permission matrix
   - the document service against real Postgres (PGlite with the real migrations): access, conflicts, version folding and restore, membership rules, cascades, the one-owner constraint
   - the autosave state machine with fake timers
   - import, including unsafe content
   - Markdown export round-trips
2. **3 Playwright tests against a production build:**
   - write, format, reload, share view-only, viewer gets read-only, outsider gets 404
   - importing a file
   - rejecting an unsupported file
3. **Manual browser passes** through every flow on the dev server. This included a conflict I forced by bumping the revision directly in SQL, to check the banner and both ways of resolving it. Docker wasn't running on my machine, so for these sessions I ran PGlite's socket server as a stand-in Postgres.
4. **Reading every screenshot,** desktop and mobile, before committing them.
5. **Lint, typecheck and Prettier** clean on every commit.
