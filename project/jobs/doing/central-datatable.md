<!-- toc -->
**Contents** (2)
- 🗂️ Central DataTable (port from aoocommerce) — 2026-12-08, commits 9e4ae48 86f6443 c7988b7 2b06d00 cfcc336 185f488
- Resume note
<!-- /toc -->

## 🗂️ Central DataTable (port from aoocommerce) — 2026-12-08, commits 9e4ae48 86f6443 c7988b7 2b06d00 cfcc336 185f488
Owner: every table uses one central table = aoocommerce DataTable (mobile shows a card per row). Plan + migration list: [plans/central-datatable.md](../plans/central-datatable.md)
- [x] Port aoocommerce DataTable + deps into `components/ui/data-table.tsx` — 9e4ae48
- [x] VEX trips tables first — 9e4ae48
- [x] Batches 1–3 + parents + classes, SortableTableHead deleted — 86f6443 c7988b7 2b06d00 cfcc336
- [x] Owner add-on: central DateRangePicker → aoo-techstack picker (range/single), PageHeader stacks action on phone, DialogContent ignores clicks in FloatingPanel — 185f488 (pushed)
- [x] Missed pages round 1 (2026-12-08): students, teachers, subjects, rooms (`rooms-list`/`rooms-list-all`), holidays (one table per month, shared key) — checked 1400 + 390. Students allergy card now lists every filtered student (DataTable doesn't expose the current page)
- [x] Missed pages round 2 (2026-12-08): attendance (`attendance-list[-all]`), makeup (`makeup-list[-all]`, old phone cards via mobileCardRender), events list + detail conversions + schedule-manager + registration-list, enrollments (`enrollments-list[-all]`, serverPaging when unfiltered / client pageSize when filtered, phone cards via mobileCardRender), enrollments/by-class, classes/[id] (students + schedules), enrollment-form class picker; trial/[id] had an unused import only. No `@/components/ui/table` importer left except rate-cell
- [ ] รอ session แชท: commit `app/(admin)/reports/chat-funnel/page.tsx` (untracked; holds this topic's DataTable + header date picker + KPI-first layout; needs untracked `lib/chat/funnel.ts` + its API route, so it can't be committed alone)
- [ ] Remove the dead old picker: `react-tailwindcss-datepicker` from package.json/lock and the `.datepicker-custom` CSS block in `app/globals.css` (~line 272–360) — those files carry other chats' uncommitted edits, blob-stage only my hunks
- [ ] DateRangePicker `mode="multiple"` (VEX add-practice) still shows the old shadcn Calendar — restyle it like date-picker-core (aoo picker has no multi mode)
- [ ] Check: Escape inside a date picker that sits in a Dialog — does it close the dialog too? (both listen for Escape)

## Resume note
Resume at: first unchecked item — re-grep `grep -rln "components/ui/table[\"']" app components`, migrate ~5 pages per round with background agents (same brief as earlier rounds: columns + sortValue/stopPropagation/align/defaultWidth, unique storageKey, pageSize or serverPaging, no text-xs, never commit), then browser-check 1400px + a 390px iframe.
### State
All committed and pushed up to 185f488 except chat-funnel page (untracked, see item). Typecheck clean.
### Gotchas
- Commit shared files (globals.css, CLAUDE.md, todo.md) via blob staging, never `git commit -- path`.
- Turbopack dev can serve a stale 500 ("module factory is not available") for a page edited mid-compile; appending a comment forces a rebuild — check the file still ends with `}` (no trailing newline + `$d` ate the brace once).
- DataTable saved layout is keyed on the column-key fingerprint: conditional columns → separate storageKey per mode (classes-list / classes-list-all).
### Read first
[plans/central-datatable.md](../plans/central-datatable.md) · `components/ui/data-table.tsx` header comment
