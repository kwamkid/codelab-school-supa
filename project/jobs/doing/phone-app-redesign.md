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

## Left
- [ ] Deeper pages still in the old look on phones: class detail/new, parents, students, reports. Look rules: design-system.md "App look".
- [ ] Top-bar branch picker does not filter the chat list.
- [ ] Full-page checker `/attendance/[classId]/[sessionId]` keeps the old PageHeader on phones.
- [ ] Trial booking without a branch: no control to set one on `/trial/[id]`.
- [ ] Enrollment status `paused` has no label on the desktop list/detail (phone view has a tone in `enrollment-phone-view.tsx`).
- [ ] Next 15+/React 19 upgrade → page slide transitions; then drop `scripts/sync-motion-css.mjs`.
- [ ] รอคุณแอม: delete dead code? `unified-enrollment-form.tsx` + its steps, `makeup-detail-dialog.tsx`, `edit-makeup-schedule-dialog.tsx`.
- [ ] รอคุณแอม: drop the "ควรโทรตาม" list on `/trial`? Same list as the โทรตาม tab (`/followups`).

## Resume note
Resume at: class detail `/classes/[id]` in the phone look, then parents and students.
### State
Everything committed and pushed. No scaffolding in the repo.
### Gotchas
Phone look applies below `lg` only; desktop must stay unchanged. Production has real customers: block saves while testing (`knowledge/learning/dev-server.md`). Starting a dev or production server is denied for Claude; use the one the owner runs on port 3003.
### Read first
`.claude/rules/design-system.md` "Phone app shell" + "App look" · approved design link at the top of this file.
