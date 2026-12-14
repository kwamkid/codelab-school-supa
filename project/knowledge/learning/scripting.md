# Scripting
> Ad-hoc test scripts against this repo.

<!-- toc -->
**Contents** (1)
- 2026-12-14 — Documents for customers (proposal / quotation)
<!-- /toc -->

---

- 2026-11-20 — `npx tsx` scripts must live inside the repo (e.g. `scripts/.tmp/`, delete after) or `@supabase/supabase-js` won't resolve; importing `lib/format.ts` from an `.mts` script fails ESM named-export interop — inline the helper instead. Service key env is `SUPABASE_SECRET_KEY`.
- 2026-11-20 — Attendance "checked" must exclude auto rows: `createMakeupRequest` writes absent + 'Makeup requested:%' and LIFF leave writes 'ลาผ่านระบบ LIFF%', both with `checked_by` NULL. Use `public.attendance_is_auto(note, checked_by)` in any new check-rate SQL (842c08c).
- 2026-12-08 — When building a migration list by grepping imports, match both quote styles (`components/ui/table["']`): this repo mixes `'` and `"`, and a single-quote grep silently missed ~15 pages.
- 2026-12-08 — Turbopack dev (next 14.2 --turbo) can keep serving 500 "module factory is not available … HMR update" for a page edited while compiling; other pages fine. A real content change to that file forces a rebuild (restart dev server otherwise). Appending with `echo >>` to a file without trailing newline glues onto the last line — removing it with `sed $d` deletes that line too.

## 2026-12-14 — Documents for customers (proposal / quotation)
- HTML → Word via macOS `textutil` drops tables and page layout (owner rejected it): make customer documents as A4 PDF from print HTML with Chrome headless `--print-to-pdf` (`@page` margin boxes give header/footer + `counter(pages)`). Wrap heading + table in `break-inside:avoid`.
- Chrome headless enforces a 500px minimum window: a 400px screenshot is cropped, not overflowing — measure `scrollWidth` before "fixing".
- aoocommerce PDF templates run in plain Node via its `lib/pdf-server.ts` runtime + an ESM resolve hook; working example in [proposals/dbs-asa-term2](../proposals/dbs-asa-term2/README.md).
- Static files in `public/` (e.g. `public/proposals/*.html|pdf`) are served without login — middleware never redirects.
