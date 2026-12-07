# Central DataTable (port from aoocommerce) — plan (owner 2026-12-08)

<!-- toc -->
**Contents** (3)
- Port notes
- Migration list (shadcn `Table` users, 2026-12-08)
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
Leave alone (not data tables): print templates (invoices/document-template, reports/report-template,
certificate-print-dialog), dashboard daily-timetable grid, vexteam/events/roster matrix, reports/schedule grid,
enrollments payment-review-step.

## Open
- [ ] Port DataTable + deps into codelab
- [ ] Migrate trips tables
- [ ] Migrate the rest in batches (one chat per ~5 pages)
