<!-- toc -->
**Contents** (2)
- 🎨 Re-UI (people components, detail pages, forms, tables) — 2026-12-09, commits 384642d 1368631 23b7552 22aa0a7 8605888 
- Resume note
<!-- /toc -->

## 🎨 Re-UI (people components, detail pages, forms, tables) — 2026-12-09, commits 384642d 1368631 23b7552 22aa0a7 8605888 55cc2f0 09b53d8 79686a9 0129703 bd3c01f

- [x] Round 1 ParentInfo/StudentInfo + DetailPanel, trial pages (384642d)
- [x] Round 2 detail pages enrollment/class/parent (1368631)
- [x] Round 3 forms on FormSheet (22aa0a7); students/parents lists fit one screen (8605888, 55cc2f0)
- [x] Central RowActions in 22 tables (55cc2f0)
- [x] Round 4 follow-ups tabs + parentId/subjectColor RPCs, attendance sheet + SegmentedControl (09b53d8)
- [x] Student photos private bucket + reminders (79686a9, 0129703); students list sizes/dates/G10 (bd3c01f)
- [x] Round 5 (249e544): replace every remaining `ParentBadge` / `StudentBadge` and hand-built name/phone/age blocks with ParentInfo/StudentInfo (~22 ParentBadge + ~14 StudentBadge files — grep them), keep tables fitting one screen (DataTable fitWidth) — done for all admin ParentBadge/StudentBadge uses; left on purpose: VEX calendar/practice chips + vex-team report tooltip + LIFF (inline chips = StudentBadge by design)
- [x] Old floating back links ("‹ กลับไปหน้ารายการ…") on /classes/new, /parents/new (and similar form pages) → `PageHeader backHref` — 16 pages (new/edit of classes·teachers·subjects·branches·parents·events·enrollments·students, by-class, classes/assistant); left: events/[id] (title lives in hero card), profile/change-password (unused, password login off), not-found fallbacks. Not browser-checked (dev server start denied)
- [x] Attendance leftovers: session picker in attendance-dialog + /attendance/[classId] list → central `.pick-list`/`.pick-row` (globals.css, one frame, rows split by lines) + Pill status, Section instead of Card+Alert; dashboard class-detail-dialog widens to sm:max-w-3xl in check mode, back = ghost icon Button. Not browser-checked (dev server start denied)
- [x] รอคุณแอม: clear the auto filler note "Walk-in - ติดต่อโดยตรง" from 71 trial_bookings rows (backup first) — asked, no answer yet (display already hides it) → owner yes 2026-12-12: 70 rows set to null, backup table backup_trial_contact_note_20261212 (RLS on); no code writes it any more
- [x] รอคุณแอม: grade abbreviation — now "Grade 10"→"G10" (`shortGrade` in components/ui/person-info.tsx); owner may have meant "เกรด 10" → owner 2026-12-12: keep short "G10"
- [x] Pushed b8285ea..e3b58aa (55 commits), Vercel production build success (2026-12-09)
- [x] Followups summary cards + sidebar badge, sidebar section trial/enroll/makeup, dashboard "งานวันนี้", day stepper restyle (6e6cd14 997a977 58a525e 81b2ceb 76c4c7e 43e6bf8)
- [x] Students list: info under name, class/start/status/end, subject + class-status + advanced filters, studying-first sort, allergy page (cf5e65c fa9d99d c2738f6 631bc53 2c4e796)
- [x] Allergy alert dashboard + /teacher (af110ae), CareTabs แพ้/ถ่ายรูป/วันเกิด (d696ff0)
- [x] Timetable: no card, Section expandable full screen, narrow rooms + SubjectBadge (a61ebc3 e3b58aa); teacher day full screen (99ccdef)
- [x] รอคุณแอม: diet notes like "ไม่ทานหมู (อิสลาม)" still count as an allergy (allergyText regex in lib/allergy.ts + SQL allergy_text) — ask whether to exclude religious/diet notes or keep them → owner 2026-12-12: yes, diet/religious notes count as allergy — no change
- [x] Allergy alert misses trial kids (no students row) — would need trial_bookings/trial_sessions allergy field; not requested yet, ask before building → owner 2026-12-12: no new field; staff fill the same student allergy field
- [x] Dashboard refresh button (RefreshCw, app/(admin)/dashboard/page.tsx) looks different from the new day-stepper control — restyle to match (.day-stepper classes in globals.css) → now a ⟳ segment inside the stepper: DateRangePicker `onRefresh`/`refreshing` (ad4068d)
- [x] Dashboard "ต้องถ่ายรูป" tab always counts today, while allergy tab follows the selected date — make PhotoTodoList take `date` (photo-todo API already takes ?date) → done (ad4068d)
- [x] Side jobs: installed app opens on /chat + back from room → list (a2e0eb3); LINE group push when tagged/called (978c694) — owner verified on phone 2026-12-11
- [x] Pushed e3b58aa..978c694 (8 commits, 2026-12-11)

## Resume note
Resume at: nothing open — browser-check 62dd6a1 + ea9c7ca at localhost:3012 when a dev server runs. Round 5 + dashboard small items done (249e544, ad4068d). Unverified in browser: Round 5 spots trial report, chat side panel, parent dialog, makeup dialogs, events, compact enrollment form, print dialogs — glance at them while passing.
### State
All work committed and pushed (978c694); only `dev-plan/vex-team-management.md` is dirty (another session — don't commit). tsc clean.
### Gotchas
- DataTable fitWidth only applies with no saved widths → bump `storageKey` when changing columns. Nowrap/truncate text sets the column floor; use `line-clamp-1 break-all` to let it shrink.
- `profile_image` holds a storage PATH (private bucket) — raw `<img>` must use `StudentPhotoImg`.
- Turbopack 500 "module factory is not available" → reload (knowledge/learning/dev-server.md).
### Read first
.claude/rules/design-system.md (People, RowActions, no card-in-card) · components/ui/person-info.tsx · components/ui/row-actions.tsx
