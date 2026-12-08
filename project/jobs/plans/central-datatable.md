# Central DataTable (port from aoocommerce) — plan (owner 2026-12-08)

<!-- toc -->
**Contents** (4)
- Port notes
- Migration list (shadcn `Table` users, 2026-12-08)
- Port decisions (2026-12-08)
- Open
<!-- /toc -->

Owner: "ทุกตารางใช้ตารางกลาง — ตารางของ aoocommerce ดีอยู่แล้ว อยู่ใน tech stack"
Spec: `/Users/ampstark/Projects/aoo/aoo-techstack/ui/DATATABLE.md` (mobile = card per row is MANDATORY).
Source of truth: `/Users/ampstark/Projects/aoo/aoocommerce/components/ui/DataTable.tsx` (1347 lines) +
`app/components/Pagination.tsx`, `app/components/ColumnSettingsDropdown.tsx`, `lib/useColumnToggle.ts`,
`lib/numeric-input.ts`, `components/ui/HelpHint.tsx`, `lib/list-sort.ts` (~620 lines). Needs `@dnd-kit/core|sortable|utilities`.

## Port notes
- Replace `next-intl` `t(...)` with Thai strings (codelab has no i18n). Replace `@/lib/icons` with lucide.
- Map aoocommerce classes (`data-text`, dark-mode slate) to codelab tokens; table text stays `text-sm` (CLAUDE.md rule), rest `text-base`.
- Use codelab `FormSelect` / `Tooltip`; keep Pagination as `components/ui/pagination.tsx` style or port aoocommerce's.
- Read the "lessons" section of DATATABLE.md before touching localStorage/dnd/resize.
- Target file: `components/ui/data-table.tsx` (+ register in CLAUDE.md shared components table).

## Migration list (shadcn `Table` users, 2026-12-08)
First: vexteam/trips list + components/vex/trips (registrations, summary).
Then: vexteam/notebooks, users, trial (+components/trial), teaching-materials/[subjectId], settings/schools,
components/settings (2), reports/* (usage, trial, teacher-monthly, summary, students, payment-gaps,
notification-logs, enrollment, chat-funnel, business, components/reports), quizzes, quizzes/scores,
followups, data-cleaning. Re-grep `from '@/components/ui/table'` before starting — list drifts.
⚠️ 2026-12-08: this list came from a single-quote grep and missed ~15 pages importing with double quotes — see doing/central-datatable.md. Grep `components/ui/table["']`.
Leave alone (not data tables): print templates (invoices/document-template, reports/report-template,
certificate-print-dialog), dashboard daily-timetable grid, vexteam/events/roster matrix, reports/schedule grid,
enrollments payment-review-step.

## Port decisions (2026-12-08)
- API differs from aoocommerce: paging is optional — `pageSize` = client paging, `serverPaging={page,pageSize,totalRecords,onPageChange,onPageSizeChange}` = server, neither = all rows + small footer (count · reset · columns).
- Reused codelab Pagination (added `children`), Checkbox (Radix; shift-click range via onClick+preventDefault), FormSelect, Tooltip, Popover, EmptyState. No HelpHint/numeric-input port (hint = Tooltip ?, number edit = Input inputMode decimal).
- Right-aligned header: sort arrow sits BEFORE the label (hidden arrow after it pushed the label off the right edge).
- `PopoverTrigger` isn't forwardRef → Tooltip wraps a `<span>` around it (React ref warning otherwise).
- localStorage keys: `dt-cols:` / `dt-order:` / `dt-widths:` + storageKey.

## Open
- [x] Port DataTable + deps into codelab — `components/ui/data-table.tsx` + `hooks/useColumnToggle.ts` + CSS end of globals.css + `children` slot on shared Pagination (2026-12-08)
- [x] Migrate trips tables — list, registrations (expand panel + passports), summary (2026-12-08) · ⏳ owner to review desktop + phone; expand panel not seen live (0 registrations)
- [x] Batch 1 (2026-12-08): vexteam/notebooks, users, trial (+trial-followup-list, old phone cards kept via `mobileCardRender`), teaching-materials/[subjectId] (header sort off on the active table — ↑↓ buttons own the order; not seen live: 0 materials in DB), settings/schools. DataTable now jumps back to page 1 when the row count changes (filters).
- [x] Batch 2 (2026-12-08): all reports (business + executive-classes, summary, teacher-monthly, usage, payment-gaps, students, enrollment, trial, notification-logs). Added to DataTable: column `footer` (totals row; phone = last "รวม" card), `cellStyle`/`footerStyle` (heatmap); `rateColumn()` in rate-cell.tsx. Known: students CSV + teacher-monthly CSV export in the default order, not the on-screen header sort.
- [x] Batch 3 (2026-12-08): quizzes, quizzes/scores (roster + attempts tables), followups (by-branch + per-kind list, storageKey `followups-<kind>`), data-cleaning, settings/backup (backup-logs-tab), settings/facebook (audience picker hideFooter + conversion logs serverPaging). Checked desktop 1400 + phone 390, no overflow.
- [x] reports/chat-funnel migrated 2026-12-08 (campaign rows + ads via getSubRows, totals footer, rateColumn) — file is still untracked, ships with the chat session's commit
- [x] parents (storageKey `parents-list`, children panel via renderExpanded) + classes (`classes-list` / `classes-list-all` — the branch column only exists in all-branches mode, so each mode keeps its own saved layout) (2026-12-08)
- [x] Deleted `components/ui/sortable-table-head.tsx` (2026-12-08, no importers left)
