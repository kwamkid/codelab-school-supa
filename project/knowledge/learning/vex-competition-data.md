# VEX competition data
> Where to get VEX match results / rankings / skills for analysis, and how to read them.

<!-- toc -->
**Contents** (2)
- 2026-12-06 — DBS teams we coach (2026-27) + RobotEvents API source
- 2026-11-29 — Getting match results for a Thai VEX IQ event
<!-- /toc -->

---

## 2026-12-06 — DBS teams we coach (2026-27) + RobotEvents API source
- **Use the existing API, not page scraping** (owner, 6 Dec 2026): project `codelab/vex-scout` already wraps RobotEvents v2 — base `https://events.vex.com/api/v2`, Bearer `ROBOTEVENTS_TOKEN` in `vex-scout/.env.local` (client: `vex-scout/src/lib/robotevents/client.ts`). Endpoints: `/teams?number[]=X` → id, `/teams/{id}/awards`, `/teams/{id}/events`. robotevents.com pages/API on www are blocked (404).
- **Season 2026-27 (Level Up) CodeLab coaches 2 Denla British School (DBS) teams** — external school, NOT in our `vex.teams` table:
  - `55580D` POTATO CHIP CHIP (RE id 135322, VIQRC Elementary)
  - `55580F` DBS ES Bot (RE id 170083, VIQRC Elementary)
  - Both registered for Thailand VEX IQ National Championship 26-27 (RE-VIQRC-26-4458, 23 Jan 2027).
- Awards as of 6 Dec 2026:
  - 55580D: Central Regional Qualifier 26-27 2nd Round @PYT (28 Nov 2026, RE-VIQRC-26-4455) → Excellence Award (ES), Teamwork Champion, Robot Skills 2nd Place. No awards in earlier seasons (2021-22 → 2025-26).
  - 55580F: Judges Award @ National Championship 2024-25 (18 Jan 2025) and Judges Award @ National Championship 25-26 (17 Jan 2026). None yet in 2026-27.

## 2026-11-29 — Getting match results for a Thai VEX IQ event
- Our own DB only has event dates/levels (`vex.events` + `vex.event_levels`), no match results.
- robotevents.com event page (`/RE-VIQRC-26-4457.html`) returned 404 to fetch; events.vex.com has event info only.
- Mirror **events.vex.wang** `event.php?id=<id>` has every match, ranking (avg/high) and skills (driver/auto) for all teams in one page. Its labels differ from the RobotEvents app: `TeamWork #16` = Q16, `Match #1-5` = F5, `Practice #12` = P12. Central Regional MS 15 Nov 2026 = id 64457.
- VEX IQ TeamWork: both teams share one score → to judge "our skill vs partner", compare the score with the partner's average in its other quals, and use Skills (solo) for individual ability.
