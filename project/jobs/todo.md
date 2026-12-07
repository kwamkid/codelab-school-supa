# Todo
> Work not yet picked up by any chat, grouped by topic.

<!-- toc -->
**Contents** (1)
- 📊 Teacher attendance data — 2026-11-20
<!-- /toc -->

---

## 📊 Teacher attendance data — 2026-11-20
- [x] Teachers "เช็ค" and "แพรวรุ่ง": sessions checked (Sep–Nov) but 0 students marked present/late — check whether these classes have no enrolled students or were all marked absent (`get_teacher_monthly_report`, attendance rows)
  → they never checked: rows were auto-written by makeup requests / LIFF leave (checked_by NULL). RPCs now exclude them via `attendance_is_auto()` — 842c08c

## 🗂️ Central DataTable (port from aoocommerce) — 2026-12-08
Owner: every table uses one central table = aoocommerce DataTable (mobile shows a card per row). Plan + migration list: [plans/central-datatable.md](plans/central-datatable.md)
- [ ] Port aoocommerce `components/ui/DataTable.tsx` + deps into `components/ui/data-table.tsx` (Thai strings, no next-intl, add @dnd-kit)
- [ ] Use it first on the VEX trips tables, owner reviews desktop + phone
- [ ] Migrate the other ~40 `@/components/ui/table` pages in batches (~5 per chat)
