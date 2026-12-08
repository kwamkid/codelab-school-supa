# Scripting
> Ad-hoc test scripts against this repo.

<!-- toc -->
<!-- /toc -->

---

- 2026-11-20 — `npx tsx` scripts must live inside the repo (e.g. `scripts/.tmp/`, delete after) or `@supabase/supabase-js` won't resolve; importing `lib/format.ts` from an `.mts` script fails ESM named-export interop — inline the helper instead. Service key env is `SUPABASE_SECRET_KEY`.
- 2026-11-20 — Attendance "checked" must exclude auto rows: `createMakeupRequest` writes absent + 'Makeup requested:%' and LIFF leave writes 'ลาผ่านระบบ LIFF%', both with `checked_by` NULL. Use `public.attendance_is_auto(note, checked_by)` in any new check-rate SQL (842c08c).
- 2026-12-08 — When building a migration list by grepping imports, match both quote styles (`components/ui/table["']`): this repo mixes `'` and `"`, and a single-quote grep silently missed ~15 pages.
- 2026-12-08 — Turbopack dev (next 14.2 --turbo) can keep serving 500 "module factory is not available … HMR update" for a page edited while compiling; other pages fine. A real content change to that file forces a rebuild (restart dev server otherwise). Appending with `echo >>` to a file without trailing newline glues onto the last line — removing it with `sed $d` deletes that line too.
