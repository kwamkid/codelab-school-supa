# Sessions left on holidays

<!-- toc -->
**Contents** (2)
- 🗓️ Sessions left on holidays — 2026-12-30
- Resume note
<!-- /toc -->

## 🗓️ Sessions left on holidays — 2026-12-30
- [x] Owner 2026-12-31: closed until 4 Jan, move the classes. 25 started classes / 107 sessions re-dated in place past the closure (first lesson from 5 Jan, end_date updated); old dates in DB table `backup_newyear_shift_20261231`. Cancelled/completed classes (0 students) left alone. No LINE sent to parents.
- [x] Reminders + teacher digest skip holidays (migration `20261231_holiday_sessions`, applied) and /holidays offers to move sessions booked on a holiday (`components/holidays/holiday-session-moves.tsx`). Not pressed in a browser yet.
- [x] New Year LINE sent 2026-12-31 after the owner approved the text: 57 families / 62 LINE accounts, all accepted by LINE. 5 families have no LINE linked, staff must tell them.
- [ ] Old button "จัดตารางใหม่ทั้งหมด" on /holidays (`lib/services/reschedule.ts`) rebuilds every class from its start date: it undoes earlier class shifts and drops per-session teacher/room changes. Remove it or rebuild it on `holiday_session_moves`.
- [x] Holiday dialog, reminder fix and LINE queue fix are live: b630bcc + ac7f220 (production deploy of 7bc0691, 2026-12-31). No UAT case: this project is not on the amgo board, the dialog check is in `jobs/owner-checks.md`.

## Resume note
Resume at: the button "จัดตารางใหม่ทั้งหมด" on `/holidays`; nothing started. Suggest removing it, the new dialog covers its purpose; confirm with the owner first.
### State
Nothing uncommitted for this topic. DB table `backup_newyear_shift_20261231` keeps the old session dates.
### Gotchas
The owner was told not to press the old button meanwhile. Do not test it on real data: it rewrites every class.
### Read first
`lib/services/reschedule.ts`, `components/holidays/holiday-session-moves.tsx`, `supabase/migrations/20261231_holiday_sessions.sql`
