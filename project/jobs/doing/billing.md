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
- [ ] รอคุณแอม: apply `supabase/migrations/20270102_billing_accounting.sql` to the live database (additive; full dry run in a rolled-back transaction passed), then `notify pgrst, 'reload schema'`
- [ ] After that: check function privileges, try one draft bill + one quotation end to end, remove only those, bring branch `billing` into main. The main checkout still holds the first version of the same files uncommitted: compare before replacing them
- [ ] รอคุณแอม/บัญชี: is trip money with VAT? (default: plain receipt, set per trip) · ภ.พ.36 when paying foreign providers · trip refunds have no refund paper yet
- [ ] รอคุณแอม/บัญชี: 12 payments since 1 Jun 2026 (฿166,647) have no tax invoice linked
- [ ] รอคุณแอม: 78 old courses marked paid but ฿1,825,243 short: really paid?
- [ ] รอคุณแอม: Muangthong papers are issued as บีน่าโรโบติกส์ but the bank account shown is คิดส์ เพาเวอร์: intended?
- [ ] Bill and quotation prefixes (`invoice_companies.bill_prefix` INV, `quotation_prefix` QT) have no field in company settings yet
- [ ] Update `.claude/rules/design-system.md` (git-ignored, main checkout only): motion tokens, `.login-*`, `.bill-*`, `GoogleIcon`
- [ ] UI leftovers: small text in calendars/quiz/LIFF/charts; 5 hand-made lists (enrollments, reports/enrollment, reports/trial, notification-logs, facebook-ads-settings) → DataTable

## Resume note
Resume at: applying `20270102_billing_accounting.sql`.
### Gotchas
- Never merge `billing` into main before the second migration is live: receiving money sends `p_deposit`, which the first version of the functions does not take
- Migration also fixes: tax invoice numbers started at 0002 every month; a cancelled payment left its tax invoice active
- A direct tax invoice/receipt/deposit also creates a paid bill (INV) behind it: `billing_create_paid`, one transaction
- Transfers are records only, the app never sends money
### Read first
`lib/server/billing.ts`, `lib/billing/totals.ts`, both migrations
