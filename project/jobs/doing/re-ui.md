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
- [ ] Round 5: replace every remaining `ParentBadge` / `StudentBadge` and hand-built name/phone/age blocks with ParentInfo/StudentInfo (~22 ParentBadge + ~14 StudentBadge files — grep them), keep tables fitting one screen (DataTable fitWidth)
- [ ] Old floating back links ("‹ กลับไปหน้ารายการ…") on /classes/new, /parents/new (and similar form pages) → `PageHeader backHref`
- [ ] Attendance leftovers: session picker list in `attendance-dialog.tsx` still boxed buttons; `app/(admin)/attendance/[classId]/page.tsx` (session/QR page) not restyled; dashboard `class-detail-dialog.tsx` max-w-2xl narrow for the new checker
- [ ] รอคุณแอม: clear the auto filler note "Walk-in - ติดต่อโดยตรง" from 71 trial_bookings rows (backup first) — asked, no answer yet (display already hides it)
- [ ] รอคุณแอม: grade abbreviation — now "Grade 10"→"G10" (`shortGrade` in components/ui/person-info.tsx); owner may have meant "เกรด 10"
- [ ] 37+ commits unpushed (owner decides /push)

## Resume note
Resume at: Round 5 — `grep -rln "ParentBadge\|StudentBadge" app components` and convert page by page to ParentInfo/StudentInfo (components/ui/person-info.tsx), browser-check each at http://localhost:3012.
### State
All work committed; only `dev-plan/vex-team-management.md` is dirty (another session — don't commit). tsc clean.
### Gotchas
- DataTable fitWidth only applies with no saved widths → bump `storageKey` when changing columns. Nowrap/truncate text sets the column floor; use `line-clamp-1 break-all` to let it shrink.
- `profile_image` holds a storage PATH (private bucket) — raw `<img>` must use `StudentPhotoImg`.
- Turbopack 500 "module factory is not available" → reload (knowledge/learning/dev-server.md).
### Read first
.claude/rules/design-system.md (People, RowActions, no card-in-card) · components/ui/person-info.tsx · components/ui/row-actions.tsx
