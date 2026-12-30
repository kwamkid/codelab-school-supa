# Phone app redesign (PWA feels like a native app)

<!-- toc -->
**Contents** (2)
- Done
- Left
<!-- /toc -->

Design approved by the owner 30 Dec 2026: https://claude.ai/artifact/ArKPjWLScUxtoP7uAsDYCZ (11 screens, clickable at #play-Main).
Rules of what is built: `.claude/rules/design-system.md` → "Phone app shell".

## Done
- 30 Dec 2026: shell — motion library, bottom tabs, /menu, sheet dialogs, pull to refresh.
- 30 Dec 2026: วันนี้ (`/dashboard` below lg) — app header, people search, task tiles, care summary, day agenda, FAB. Owner says Vercel env `NPM_RC` is set (not verifiable from here: no team access).
- 30 Dec 2026: ทดลองเรียน (list + detail), โทรตาม, คลาสเรียน + attendance checker, แชท, teacher home. Checked in 390/360px frames light/dark, desktop unchanged, production build OK. No data was saved while testing.

## Left
- Deeper pages still in the old look on phones (class detail/new, enrollments, makeup, parents, students, reports …). Look rules: design-system.md "App look".
- Known gaps: the top-bar branch picker does not filter the chat list; full-page checker `/attendance/[classId]/[sessionId]` keeps the old PageHeader; a trial booking without a branch has no control to set one on the detail page.
- Not yet tried on a real iPhone (home bar gap, keyboard under a sheet, pull gesture) nor with a teacher login.
- Next 15+/React 19 upgrade → page slide transitions; then drop `scripts/sync-motion-css.mjs`.
