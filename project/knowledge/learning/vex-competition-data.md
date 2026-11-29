# VEX competition data
> Where to get VEX match results / rankings / skills for analysis, and how to read them.

<!-- toc -->
**Contents** (1)
- 2026-11-29 — Getting match results for a Thai VEX IQ event
<!-- /toc -->

---

## 2026-11-29 — Getting match results for a Thai VEX IQ event
- Our own DB only has event dates/levels (`vex.events` + `vex.event_levels`), no match results.
- robotevents.com event page (`/RE-VIQRC-26-4457.html`) returned 404 to fetch; events.vex.com has event info only.
- Mirror **events.vex.wang** `event.php?id=<id>` has every match, ranking (avg/high) and skills (driver/auto) for all teams in one page. Its labels differ from the RobotEvents app: `TeamWork #16` = Q16, `Match #1-5` = F5, `Practice #12` = P12. Central Regional MS 15 Nov 2026 = id 64457.
- VEX IQ TeamWork: both teams share one score → to judge "our skill vs partner", compare the score with the partner's average in its other quals, and use Skills (solo) for individual ability.
