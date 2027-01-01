# Billing (bills to schools, deposits, one receive-money flow)

<!-- toc -->
**Contents** (2)
- 🧾 Billing — 2027-01-01, branch `billing`
- Resume note
<!-- /toc -->

## 🧾 Billing — 2027-01-01, branch `billing`
- [x] Login page + motion/central UI pass: 267c9a2 on main, not pushed
- [x] Billing code, pages, print paper: on branch `billing`; production build passes; screens checked with sample data at 1280 and 390 px
- [ ] รอคุณแอม: approve applying `supabase/migrations/20270101_billing.sql` to the live database (additive), then `notify pgrst, 'reload schema'`
- [ ] After that: re-check functions, try one draft bill end to end, remove it, bring branch `billing` into main. The main checkout still holds the same files uncommitted: compare before replacing them
- [ ] รอคุณแอม/บัญชี: 12 payments since 1 Jun 2026 (฿166,647) have no tax invoice linked
- [ ] รอคุณแอม: 78 old courses marked paid but ฿1,825,243 short: really paid?
- [ ] รอคุณแอม: Muangthong papers are issued as บีน่าโรโบติกส์ but the bank account shown is คิดส์ เพาเวอร์: intended?
- [ ] Bill prefix (`invoice_companies.bill_prefix`, default INV) has no field in settings yet
- [ ] Update `.claude/rules/design-system.md` (git-ignored, main checkout only): motion tokens, `.login-*`, `.bill-*`, `GoogleIcon`
- [ ] UI leftovers: small text in calendars/quiz/LIFF/charts; 5 hand-made lists (enrollments, reports/enrollment, reports/trial, notification-logs, facebook-ads-settings) → DataTable

## Resume note
Resume at: the migration.
### Gotchas
- Never merge `billing` into main before the migration is live: the enrolment page receives money through the new functions
- Migration also fixes: tax invoice numbers started at 0002 every month; a cancelled payment left its tax invoice active
- A dry run in a rolled-back transaction passed before `billing_board` got 3 more columns (depositAmount, netAmount, whtRate): check that function again
### Read first
`lib/server/billing.ts`, `lib/billing/totals.ts`, the migration
