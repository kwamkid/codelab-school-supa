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
- [ ] รอคุณแอม: run `supabase/migrations/20270103_billing_refunds.sql` and `20270103_data_old_courses_paid.sql` on the live database, then `notify pgrst, 'reload schema'`, check function privileges and the 78 courses, merge `billing` into main
- [ ] รอคุณแอม: enter the บีน่าโรโบติกส์ bank account for Muangthong at /settings/payment (no account number in the system; Claude must not type it)
- [ ] Bill and quotation prefixes (`invoice_companies.bill_prefix` INV, `quotation_prefix` QT) have no field in company settings yet
- [ ] Update `.claude/rules/design-system.md` (git-ignored, main checkout only): motion tokens, `.login-*`, `.bill-*`, `GoogleIcon`
- [ ] UI leftovers: small text in calendars/quiz/LIFF/charts; 5 hand-made lists (enrollments, reports/enrollment, reports/trial, notification-logs, facebook-ads-settings) → DataTable

## Resume note
Resume at: running the two `20270103_*.sql` files (ask first), then merge.
### Gotchas
- Never merge `billing` into main before `20270103_billing_refunds.sql` is live: the pages read `refunded_amount`, `kind`, `pp36`, and trips save `vat_mode = 'exclusive'`
- The data file stops by itself unless it finds exactly 78 courses; old values stay in `backup_enrollments_paid_20270101`
- The migration switches the 2 existing trips to VAT on top: families see prices 7% higher
- A second credit note on one tax invoice prints a "ลดหนี้ไปแล้ว" value so the numbers add up
- A direct tax invoice/receipt/deposit also creates a paid bill (INV) behind it: `billing_create_paid`, one transaction
- Transfers are records only, the app never sends money
### Read first
`lib/server/billing.ts`, `lib/billing/totals.ts`, both migrations
