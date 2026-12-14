# DBS ASA Term 2 — proposal + quotation generators
> Scripts that built `public/proposals/` (page `dbs-asa-term2.html`, `DBS_ASA_Proposal_Term2.pdf`, `DBS_ASA_Quotation_QT2026120001.pdf`), 2026-12-14.

<!-- toc -->
<!-- /toc -->

---

- **Quotation PDF** = aoocommerce's real template (`lib/quotation-pdf.ts` + `lib/pdf-server.ts` node runtime), unchanged. Edit items/notes in `qt.mts`, then run from the aoocommerce root (fonts load from its `public/fonts`):
  `cd ~/Projects/aoo/aoocommerce && node --import <this dir>/reg.mjs <this dir>/main.mjs <out.pdf>`
  `hooks.mjs` maps `@/` and extensionless imports to `.ts`, and bare `pdfmake/build/pdfmake` to `.js`. (jiti v1 failed: pdfmake default export came back undefined.)
- **Proposal PDF** = `python3 build_print.py` (writes `print.html` in cwd, A4 print CSS with `@page` margin-box header/footer) then
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer --virtual-time-budget=8000 --print-to-pdf=proposal.pdf file://$PWD/print.html`
- Web page content lives only in `public/proposals/dbs-asa-term2.html`; keep the print copy in `build_print.py` in step by hand.
- Source of the original 4-course proposal: Dropbox `99.1-CoWork-Project/04-CodeLab/05-sales/schools/DBS/DBS_ASA_Proposal_NewTerm.pdf`. Outputs also copied to `.../DBS/Proposal/202612-Term2/`.
