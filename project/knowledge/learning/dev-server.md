# Dev server
> Local `next dev` (Turbopack, port 3012) traps.

<!-- toc -->
**Contents** (7)
- 2026-12-26 — Opening the parent LIFF portal locally without LINE
- 2026-12-27 — Checking phone width without a phone, and a one-off useContext error
- 2026-12-30 — Checking exactly what a push will build while other chats edit
- 2026-12-30 — Testing a save button on real data without saving
- 2026-12-31 — Build status of a push without Vercel access
- 2026-12-31 — New SQL function "not found" right after applying it by psql
- 2027-01-01 — Turbopack build in a worktree fails on a symlinked node_modules
<!-- /toc -->

---
- 2026-12-09 — After many quick edits Turbopack may serve one route as a 500 "module factory is not available. It might have been deleted in an HMR update" while other routes work. Code is fine (tsc clean); waiting a few seconds and reloading usually clears it, otherwise restart the dev server.

## 2026-12-26 — Opening the parent LIFF portal locally without LINE
- `lib/line/liff-dev-stub.ts`: when NODE_ENV=development, host is localhost/127.0.0.1 and `NEXT_PUBLIC_DEV_LIFF_USER_ID` is set, `initializeLiff` returns a Proxy stub (logged in, no ID token) → server `resolveLiffUser` falls back to `body.lineUserId`, so real data for that parent loads — d1989d8.
- Trap: a Proxy that returns a function for every key also answers `then` → `await initializeLiff()` treats it as a thenable and hangs forever on the logo. Return undefined for `then`, symbols and `toJSON`.
- Viewport breakpoints (`lg:`) still fire inside the phone-width `.liff-frame` on a computer; components that split by `lg:` need a prop to stay stacked there (no container-queries plugin in this repo).

## 2026-12-27 — Checking phone width without a phone, and a one-off useContext error
- Two iframes 390px wide on any same-origin page (e.g. `/icons/icon-192.png`, body emptied) show admin pages at real phone breakpoints with the login kept; `main.scrollWidth - main.clientWidth` = overflow.
- Loading both iframes at the same moment gave "Server Error: Cannot read properties of null (reading 'useContext')" once in Next 14 turbo dev; loading them one after the other, and repeated curls, were fine. Cause not found; retry before suspecting the page code.

## 2026-12-30 — Checking exactly what a push will build while other chats edit
- `git worktree add --detach <scratch>/wt HEAD`, symlink `node_modules` and `.env.local`, run `node node_modules/next/dist/bin/next build` there: ~50 s, tests the committed code only. Cleanup: `rm` the two symlinks first, then `git worktree remove --force`, from outside that folder.

## 2026-12-30 — Testing a save button on real data without saving
- In the test tab replace `window.fetch`: record every non-GET `/api/` call whose body is not `"operation":"select"` and return a fake success. The page runs its full save path and the recorded payload shows what would be written (and whether a LINE row would be queued). Read the row in the DB afterwards to confirm nothing changed. It does not cover flows that need ids back from an insert (new enrollment).
- Vercel MCP has no access to the CodeLab team: read the deploy result with `gh api repos/kwamkid/codelab-school-supa/commits/<sha>/status`.

## 2026-12-31 — Build status of a push without Vercel access
- The Vercel MCP account gets 403 on this project's team. Use `gh api repos/kwamkid/codelab-school-supa/commits/<sha>/status` (state + link to the deploy page); the entry can appear a few minutes after the push.

## 2026-12-31 — New SQL function "not found" right after applying it by psql
- PostgREST keeps its old schema cache → end the migration with `notify pgrst, 'reload schema';`.

## 2027-01-01 — Turbopack build in a worktree fails on a symlinked node_modules
- "Could not find the Next.js package": files outside the root are not compiled. Use `cp -Rc node_modules <wt>/node_modules` (APFS clone, seconds, no extra space) instead of the symlink.
