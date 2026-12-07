<!-- toc -->
**Contents** (2)
- 🤖 VEX IQ National prep pages — 2026-11-29, commits none yet
- Resume note
<!-- /toc -->

## 🤖 VEX IQ National prep pages — 2026-11-29, commits none yet
Static pages in `public/` (no login needed) for the 2999Z / VEX IQ class before Thailand VEX IQ National (23–24 Jan 2027).

- [x] [public/vex-iq-national.html](../../../public/vex-iq-national.html) — Sunday-class Gantt 29 Nov → 24 Jan (school closed 23 Dec–4 Jan from `holidays`, team in China 16–20 Dec so 20 Dec no class → 5 classes), 4-team side-by-side match lists (app style), partner strength table (partners avg rank 12.5 = middle), skills bars
- [x] [public/vex-iq-deadlines.html](../../../public/vex-iq-deadlines.html) — 390px phone poster "Deadline หุ่น Final Version" DL1 6 Dec / DL2 13 Dec / DL3 10 Jan + copy-as-image / save buttons (html2canvas 1.4.1, logo inlined white as data URI)
- [x] Both HTML files committed + pushed a473c18 (live at /vex-iq-national.html, /vex-iq-deadlines.html)
- [x] 2026-12-07 · Team 2999Z "Capable Potato Riders" added to `vex.teams` by direct SQL (iq_ms, branch พระราม 2, slug `2999Z-urymcm`) — no vex.audit_log row for the create
- [ ] รอคุณแอม: 2999Z coach teacher (coach_teacher_id is null → no teacher practice noti), team members, Engineering Notebook link — then set them in /vexteam

## Resume note
Resume at: fill 2999Z coach/members/notebook in vex.teams once the owner gives them.
### State
Pages pushed a473c18. `dev-plan/vex-team-management.md` modification is NOT from this chat — don't commit it. 2999Z row exists in vex.teams (id 43fff6f4-74e2-4d6a-a40a-99a24c3a63f4).
### Gotchas
2999Z level = iq_ms (played Central Regional MS 15 Nov). Match data source: `project/knowledge/learning/vex-competition-data.md`. Today's kid task message (drive test → list 10 fixes → top 5 → notebook, no autonomous) was chat-only.
### Read first
The two HTML files.
