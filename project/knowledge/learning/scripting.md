# Scripting
> Ad-hoc test scripts against this repo.

<!-- toc -->
**Contents** (2)
- 2026-12-14 — Documents for customers (proposal / quotation)
- 2026-12-29 — Brand book, mascot video, phone checks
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

## 2026-12-29 — Brand book, mascot video, phone checks
- MP4 colour: ffmpeg `-color_trc` did not reach the H.264 stream, and bt709 tags still drift (red #EF443A → orange F24D41 with GPU decode, → E1323C in a small copy). Fix without re-encoding: `-c copy -bsf:v h264_metadata=colour_primaries=1:transfer_characteristics=13:matrix_coefficients=1` (sRGB transfer). Check with GPU on, not only `--disable-gpu`. For flat cartoons on a web page use animated SVG, not video.
- True phone width in headless Chrome: put the page in a 390px iframe. For real clicks/loading use CDP over `--remote-debugging-port` (Node has WebSocket) with `Emulation.setDeviceMetricsOverride`; `--virtual-time-budget` shoots before network files arrive.
- A self-made HTML document inside the app = sandboxed `srcDoc` without `allow-same-origin`: `#id` links need JS `scrollIntoView`, localStorage throws, clipboard needs the `execCommand` fallback, `history.pushState(state, '')` works. Private files = signed URLs; add `&download=<name>` to force a download.
- Update the brand book without a deploy: edit `codelab.md` (Dropbox `04-CodeLab/02-brand/brand-book/`), render with the `/brand-book` skill, then `node --env-file=.env.local scripts/marketing/upload-brand-book.mjs`.
