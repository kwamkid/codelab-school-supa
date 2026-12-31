# Phone app redesign (PWA feels like a native app)

<!-- toc -->
**Contents** (3)
- Done
- Left
- Resume note
<!-- /toc -->

Design approved by the owner 30 Dec 2026: https://claude.ai/artifact/ArKPjWLScUxtoP7uAsDYCZ (11 screens, clickable at #play-Main).
Rules of what is built: `.claude/rules/design-system.md` → "Phone app shell".

## Done
- 30 Dec 2026: shell — motion library, bottom tabs, /menu, sheet dialogs, pull to refresh.
- 30 Dec 2026: วันนี้ (`/dashboard` below lg) — app header, people search, task tiles, care summary, day agenda, FAB. Owner says Vercel env `NPM_RC` is set (not verifiable from here: no team access).
- 30 Dec 2026: ทดลองเรียน (list + detail), โทรตาม, คลาสเรียน + attendance checker, แชท, teacher home. Checked in 390/360px frames light/dark, desktop unchanged, production build OK. No data was saved while testing.
- 30 Dec 2026: enrollments (list, detail, edit, by-class, new = `components/shared/compact-enrollment-form.tsx`) and /makeup (list, sheets, detail). Payment tabs no longer list cancelled enrollments. Nothing was submitted while testing.
- 30 Dec 2026: 4 old bugs fixed (deposit, makeup detail save, bank account choice, cancelled in payment tabs) → `bugs/bugs_fixed.md`. All pushed (97558f1), Vercel deploy succeeded, `NPM_RC` works. No UAT cases: this project is not on the amgo board; checks are in `jobs/owner-checks.md`.
- 30 Dec 2026: all other pages in the app look: class detail/new/edit, assistant, attendance (list, session picker, checker), parents, students, allergies, 15 reports — abee4c3. Chat list follows the top-bar branch (chats without a branch stay visible: 96% have none), branch picker on a trial booking without one, `paused` = พักเรียน everywhere, duplicate follow-up tab on `/trial` and dead enrollment/makeup files removed — f1a1ea5. Build + tsc OK, checked at 360/390px, nothing saved.

## Left
- [x] Pushed f1a1ea5 + abee4c3 to main (97558f1..9331db7, 2026-12-31).
- [ ] รอคุณแอม: try branch `upgrade-next-16` (Next 16.5, React 19.3, page slides; `components/layout/page-slide.tsx`), then merge to main. tsc + build pass; never opened in a browser: Claude may not start a server. Needs a Vercel preview (push of the branch) or the owner running it.

## Resume note
Resume at: get the upgrade branch opened in a browser, then merge.
### State
Branch `upgrade-next-16` (local only, never pushed) has main merged in on 2026-12-31: `app/globals.css` conflict solved, `/api/admin/vex/builds/[id]` changed to await `params`; tsc + production build pass. Still never opened in a browser. After merging, `npm install` and restart the dev server.
### Gotchas
Main keeps moving: after each merge from main grep new routes/pages for sync `params`/`searchParams`/`cookies()`. The build hides it (`ignoreBuildErrors`), only tsc after a build (fresh `.next/types`) shows it.
Do not merge untested. Check login (middleware is now `proxy.ts`), LINE callback, `/trial/[id]`, print/export image, charts, and the slide on a phone (top bar and tab bar must stay still). LIFF pages too.
### Read first
`.claude/rules/design-system.md` "Phone app shell".
