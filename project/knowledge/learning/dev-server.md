# Dev server
> Local `next dev` (Turbopack, port 3012) traps.

<!-- toc -->
<!-- /toc -->

---
- 2026-12-09 — After many quick edits Turbopack may serve one route as a 500 "module factory is not available. It might have been deleted in an HMR update" while other routes work. Code is fine (tsc clean); waiting a few seconds and reloading usually clears it, otherwise restart the dev server.
