# LoopBook (separate app) — traps and setup
> Lessons from building the LoopBook prototype (repo `~/Projects/codelab/loopbook`). Spec: `dev-plan/loopbook.md`.

<!-- toc -->
**Contents** (2)
- 2026-12-12 — deploy setup
- 2026-12-12 — Next 16 / Tailwind v4 / React compiler traps
<!-- /toc -->

---

## 2026-12-12 — deploy setup
- Repo `codelabthailand/loopbook-codelab` (GitHub user account, not an org; `kwamkid` is a collaborator so this machine can push).
- 2026-12-12: push of 333dd0f (author kwamkid) → Vercel status "Deployment was blocked" (GitHub commit status, `gh api repos/codelabthailand/loopbook-codelab/commits/<sha>/status`). The commit author is not a member of the codelabs-projects Vercel team → the owner must approve/redeploy in the Vercel dashboard, or add the kwamkid GitHub account to that team. Check the status after every push; don't wait on the domain.
- FIX (owner ran it 2026-12-12): loopbook repo-local git identity = `codelabthailand <247114145+codelabthailand@users.noreply.github.com>` (the repo owner, member of the Vercel team) + empty "Redeploy" commit (94eeb31) → deployed. Vercel checks only the HEAD commit's author. Never change that local git config back; Claude Code's classifier blocks Claude from setting another account's identity itself — the owner does it. Vercel project in team codelabs-projects, domain loopbook.codelabthailand.com. The local Vercel CLI/MCP is logged into team AOO only → the codelab team's Vercel settings must be clicked by the owner.

## 2026-12-12 — Next 16 / Tailwind v4 / React compiler traps
- Tailwind v4 drops `cursor: pointer` on buttons → set it once in `@layer base` (aa841e0).
- Next 16: `useParams`/`useSearchParams` pages fail prerender unless the root layout wraps children in `<Suspense>`.
- React compiler lint: no `Date.now()`/reassignment/setState-in-effect during render → module-level helpers, `useSyncExternalStore` for browser-only values.
- A Sheet rendered inside a coloured card inherits its text colour → the Sheet panel sets its own `text-ink` (d1706e2).
- Sorting ISO strings with mixed offsets (`+07:00` vs `Z`) as text puts back-dated logs in the wrong place → compare `Date.parse` (`byTime` in lib/format.ts).
- Never nest a `<button>` (PhotoTile) inside a `<Link>` → use the non-interactive `PhotoThumb`.
- GitHub's "…or create a new repository" snippet must not be run in an existing repo (adds a README commit) → `git remote set-url` + push.

- 2026-12-12 · Scroll-stack cards: `position: sticky` cards don't move while stuck, so CSS `animation-timeline: view()` can't drive the "covered card shrinks" effect — `components/app/scroll-stack.tsx` measures the next card's top on scroll (rAF) and sets `--recede` 0→1; CSS does scale/brightness. Sticky top per card via `:nth-child` `--stack-i` (no inline style).
- 2026-12-12 · Next 16 `cacheComponents` keeps pages you left alive (React `<Activity>`): useState survives navigation, so a create form reopened with the last photos/clips/text. Fix = `FreshOnVisit` (effect cleanup on hide bumps a key → fresh mount). Applies to every create form.
- 2026-12-12 · Text read outside React (toasts, SSR loading gate) can't use useT: read dict with the device language via `useSyncExternalStore` (server snapshot = default) or the hydration text mismatches.
- 2026-12-13 · "No loading feedback" on a Next 16 tap had 3 separate causes: (1) `loading.tsx` is skipped for prefetched routes → `NavLoader` (click on internal `<a>` → Splash until the path changes); (2) pages that auto-redirect (`/teams` one team, `/t/[id]` one robot) returned `null` during `router.replace` → return `<Splash instant />`; (3) the root `<Suspense>` around children had no fallback → only the footer showed at the top → `fallback={<Splash instant />}`. Check all three before adding another spinner (loopbook 48e213b, deb627a, 79f65ec).
- 2026-12-13 · Pull-to-refresh: move the page with `padding-top` on `.app-shell`, not a transform (a transform re-anchors the fixed bottom nav); `html { overscroll-behavior-y: none }` stops Chrome's own full reload. Owner wants the page kept on release → see-through `Splash overlay` ≥1 s (7238e67).
- 2026-12-13 · Verify loopbook production without Vercel access (it is on the codelabthailand Vercel account, not AOO): `gh api repos/codelabthailand/loopbook-codelab/commits/<sha>/status` gives the build state; grep the live chunks for `supabase.co` (live mode) vs demo text. "Redeploy" on an OLD row of Vercel's Deployments list ships that old code (here: prototype → demo mode, teams "gone"); fix = Promote the newest row. next.config now fails a production build without Supabase env (242a588).
- 2026-12-13 · Collaborators: rules live in `loopbook/CLAUDE.md` (the collaborator can't read this repo). Don't lock `main` with a ruleset: the repo is a personal account, collaborators (incl. kwamkid = this machine) can't be put on a bypass list, so `/push` would be rejected; GitHub Free may not enforce rules on a private repo anyway. Safety net instead: collaborators commit as codelabthailand but only via PR; `/push` lists every commit going up.
- 2026-12-13 · Edit forms for a log hand the FULL new media lists to one `updateLog` action; the adapter diffs against `before` (missing id → `lb_delete_media` + remove file, has `blob` → upload + `lb_add_media`), so nothing is deleted until Save and Cancel is free. Upload loop is shared (`uploadMedia` in lib/store/live.ts); stage/time fields shared in `components/app/log-fields.tsx`. A `bug_open` log's text is also its bug's title → `lb_update_log` keeps them in step (loopbook 1540487).
