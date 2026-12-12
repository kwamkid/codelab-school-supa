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
