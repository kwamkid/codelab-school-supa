# Billing (bills to schools, deposits, one receive-money flow)

<!-- toc -->
**Contents** (2)
- 🧾 Billing — 2027-01-01, branch `billing`
- Resume note
<!-- /toc -->

## 🧾 Billing — 2027-01-01, branch `billing`
- [x] Login page + motion/central UI pass: 267c9a2 on main, not pushed
- [x] Billing code, pages, print paper: 78ba917 on branch `billing`
- [x] `20270101_billing.sql` applied to the live database 2027-01-01 and checked
- [x] Separate accounting module (own sidebar set), quotations, "new" button for bill/quotation/tax invoice/receipt/deposit, company choice by branch rights, deposit papers, overseas transfers per trip, trip money through billing: on branch `billing`; typecheck + production build pass; screens and printed papers checked with sample data
- [x] `20270102_billing_accounting.sql` live 2027-01-01; draft bill + quotation tried end to end and removed; merged to main acdc56b, not pushed
- [x] Owner's answers 2027-01-01: trip money carries VAT, added on top · some overseas payments need ภ.พ.36 · no back-dated tax invoices for the 12 payments since 1 Jun 2026 · the 78 old courses were fully paid · Muangthong must receive into a บีน่าโรโบติกส์ account · refunds and cancelling are needed
- [x] Code for those answers on branch `billing`: one refund dialog (bill, course, trip) with credit note / refund note, trip VAT, ภ.พ.36 per transfer, warning when the account holder is not the issuing company. Typecheck, production build and a rolled-back rehearsal of both SQL files pass
- [x] `20270103_billing_refunds.sql` + `20270103_data_old_courses_paid.sql` live 2027-01-01 (78 of 78 fixed, no billing function open to the browser); `billing` merged into main (c51adac), not pushed
- [x] Refund dialog of a course and a trip checked at phone and computer width with sample data (trip suggests the amount owed back); trip payment rows: right icon, "ยกเลิกรับเงิน" instead of "ไม่ผ่าน" once confirmed
- [ ] รอคุณแอม: enter the บีน่าโรโบติกส์ bank account for Muangthong at /settings/payment (no account number in the system; Claude must not type it)
- [x] All six number prefixes editable at /settings/invoice-company (`lib/billing/prefixes.ts`: never empty, never two kinds with the same one)
- [x] `.claude/rules/design-system.md` updated (git-ignored, main checkout only)
- [x] UI leftovers: small text raised to text-sm, chips/choice cards/password fields/step bars/calendars/sidebar/quiz on central classes, about 110 hand-coloured buttons on `Button` variants. The 5 lists already used DataTable
- [ ] รอคุณแอม: delete the unused files? `components/dashboard/dashboard-calendar.tsx`, `components/dashboard/check-data.tsx`, `components/admin/link-account-qr.tsx`, `components/trial/trial-funnel-pipeline.tsx` (nothing imports them)

## Resume note
Resume at: the owner's two answers (bank account, unused files).
### Gotchas
- Old paid amounts of the 78 courses stay in `backup_enrollments_paid_20270101`
- The migration switches the 2 existing trips to VAT on top: families see prices 7% higher
- A second credit note on one tax invoice prints a "ลดหนี้ไปแล้ว" value so the numbers add up
- A direct tax invoice/receipt/deposit also creates a paid bill (INV) behind it: `billing_create_paid`, one transaction
- Transfers are records only, the app never sends money
### Read first
`lib/server/billing.ts`, `lib/billing/totals.ts`, both migrations
