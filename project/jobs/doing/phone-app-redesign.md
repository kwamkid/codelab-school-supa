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
- [x] Next 16.5 / React 19.3 + page slides merged into main 2026-12-31 (4166b8d) after the owner tried the Vercel preview and approved it. tsc + build pass.
- [ ] รอคุณแอม: push main (Next 16 goes live), then the checks in `jobs/owner-checks.md` "Next 16".

## Resume note
Resume at: after the push, check the production build, then close this topic.
### State
Merged into main, not pushed. `npm install` was run in the main folder; the owner starts the dev server again.
### Gotchas
Vercel can roll back to the last Next 14 deploy (f2074fd) if production breaks. LIFF and the LINE callback could not be tried on the preview (tied to the real domain).
New routes must `await params`; the build hides this (`ignoreBuildErrors`), tsc after a build shows it.
### Read first
`.claude/rules/design-system.md` "Phone app shell".
