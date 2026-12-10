<!-- toc -->
**Contents** (4)
- ✈️ VEX overseas trip form — 2026-12-08, pushed 96714a7
- 🗺️ Trip settings + maps polish — 2026-12-10, pushed 978c694..ba5f4af
- ✅ Trip approval + payment + "my form" — 2026-12-10, pushed ba5f4af..ed5cc14
- Resume note
<!-- /toc -->

## ✈️ VEX overseas trip form — 2026-12-08, pushed 96714a7
Plan + owner decisions: [plans/vex-overseas-trip-form.md](../plans/vex-overseas-trip-form.md). Overview in CLAUDE.md (VEX Team Module → ทริปต่างประเทศ).
- [x] DB: `vex.trips` + hotels/room types/transfers/registrations/travelers/payments + private bucket `vex-trip-slips` (migrations `20261208_vex_trips`, `20261208_vex_trips_country_levels`, both applied)
- [x] Money in one place `lib/vex/trip-pricing.ts`; data layer `lib/vex/trips.ts`; APIs `/api/liff/trip`, `/api/admin/vex/trips[/id[/payments]]`
- [x] Admin `/vexteam/trips` (table: name · year · flag+city · levels · dates · deadline · counts) + detail tabs ผู้ลงทะเบียน/สรุปตัวเลือก/ตั้งค่าฟอร์ม; sidebar badge = pending slips; route guard
- [x] LIFF form `app/liff/(portal)/trip/[id]` (kids, accompany, passports, hotel/nights, transfers + flights, meals, live total, slip upload, lock after deadline)
- [x] Service-level e2e test passed (save → slip → confirm → edit down → refund → cancel), test rows cleaned
- [x] Country flags `components/ui/country-flag.tsx` (`country-flag-icons` added to package.json)
- [x] Commit the trip files by pathspec — done 2026-12-08 (trip hunks only; staged snapshot tsc = 0) (other chats' chat-module edits are in the tree; `app/(admin)/layout.tsx`, `lib/auth/route-access.ts`, `lib/format.ts`, `CLAUDE.md`, `package.json`/`package-lock.json` may hold other sessions' hunks — stage only trip hunks)
- [x] Owner round 2026-12-08: meal count = total meals (label) · country+city one row · "วันแข่ง" · bank account per BRANCH from branch_payment_settings (registration.branch_id = kids' VEX team branch, fallback newest enrollment; admin branch column + per-branch money card; trip bank columns dropped, migration `20261208_vex_trips_branch` applied) · new trip = /vexteam/trips/new, saved only on บันทึก · row "⋯" menu (copy/edit/delete) for super_admin, copy icon for others; DELETE API super_admin only
- [x] Team-only + seasons 2026-12-08: only kids on a VEX team of the trip's season + level get the form (others 403 "ติดต่อแอดมิน"); branch = that team's branch (no enrollment fallback); traveler.team_id → team number in LIFF/admin. New `vex.seasons` (code, starts_on, worlds_end, RobotEvents ids 196/197 → 203/204) + `vex.current_season()`; teams.season (backfilled 2026-2027), unique (team_number, level, season); trips.season (form select). Migration `20261208_vex_seasons` applied
- [x] Moved to jobs/followups.md (2027-02-15) — After all our 2026-27 qualifying events end (~Jan–Feb 2027, owner 2026-12-08) RobotEvents publishes VEX Worlds 2027 dates → fill `vex.seasons.worlds_end` for 2026-2027 + insert 2027-2028 row (starts_on = Worlds last day) from `events?season[]=203&level[]=World` — ideally a sync script/cron; until then current_season() stays 2026-2027 (correct: no rollover before Worlds)
- [x] Team page shows a season pill per team + season select (default = current). Owner confirmed 2026-12-08: new season = create new teams (same numbers OK). Season everywhere (2026-12-08): `vex.events.season` set from date_start by trigger (migration `20261208_vex_events_season`); admin teams/events/roster APIs take `?season=` (default current, 'all'); SeasonSelect (`components/vex/season-select.tsx`) on ทีม/การแข่งขัน/EN Submit, roster follows the event list's season; practices/add-practice/requests get current-season teams by default; parent portal (`resolveFamilyKids` in liff-team.ts) + token team summary show the current/team season only, no season wording
- [x] 2026-12-08 gone from DB (deleted) — Leftover empty trip "ทริปแข่งต่างประเทศ (ใหม่)" (6a3fe504…) made by the old create button — owner to delete via the ⋯ menu or keep
- [ ] รอคุณแอม: real hotel list + room types/prices, airport transfer list (city/pickup/time/price/minimum), event PDF/slides (owner will analyse the PDF → info HTML) — replace sample trip "ตัวอย่าง — VEX IQ Asia Open 2027 เซี่ยงไฮ้" (id 2c7ad5d5-181f-474a-a01e-724bef34938e)
- [ ] รอคุณแอม: export format for the organizer (names + passports + options) — then build the export button on the trip detail page
- [x] already on DataTable (verified 2026-12-08) — Switch the 3 trip tables (list page, `components/vex/trips/trip-registrations.tsx`, `trip-summary.tsx`) to the central DataTable once it exists (topic: central DataTable in jobs/todo.md)

## 🗺️ Trip settings + maps polish — 2026-12-10, pushed 978c694..ba5f4af
- [x] China trip 8ba1b87f… prices converted to baht (฿35/USD), currency THB, fx 1; hotels have coordinates (DB edit)
- [x] PinMap: pin moves only on drag (clickTolerance 10px), revert button, red venue / blue hotel pins, measured label layout (never overlap, lower pin's label below), 2-line labels, full-screen, wheel zoom, stop auto-fit after user touch — 0a64e2f 14cb054 (+ earlier cb555ed dd5171d c445c94)
- [x] Drive routes hotel→venue with km + minutes (`/api/maps/route` OSRM, GCJ-02↔WGS-84) on admin + LIFF hotel cards
- [x] PageHeader redesign + line tabs; trip tabs ผู้สมัคร / สรุปส่งผู้จัด / ตั้งค่าทริป — 7558353
- [x] Settings form: FormCard fold/summary, focus new row, cancel edits (dirty check), aligned check fields, transfer tabs with per-direction add button — 6ac9ee5 94b9eac 3cfe4a7
- [x] Info page: HtmlEditor (WYSIWYG designMode iframe + phone/computer switch · code tab code only) + HtmlFrame — ba5f4af
- [ ] รอคุณแอม: drag the China venue pin onto the real building and save (current pin 31.21407,119.6715 is approximate) — /vexteam/trips/8ba1b87f-f6eb-4242-b655-07aca77a0d50?tab=settings
- [ ] รอคุณแอม: China trip coach fee is 0 · dorm hotel has no coordinates · refund terms copied from organiser — fill/confirm before sending the parent link (deadline 11 Dec)
- [x] Admin test mode (owner 2026-12-10): `/vexteam/trips/[id]/test` = same form (TripForm shared with LIFF) as the admin with 2 sample kids on the season's first team; rows `is_test` (migration `20261210_vex_trip_test_mode` applied), out of counts/slip badge, "ข้อมูลทดสอบ" filter, clear button. Pressed: save + slip + admin list + clear OK
- [ ] When the organizer export is built: it must skip is_test rows unless the "ข้อมูลทดสอบ" filter is on (so staff can try the export with test data)
- [ ] รอคุณแอม: keep or delete sample trip 2c7ad5d5… now that the real China trip exists

## ✅ Trip approval + payment + "my form" — 2026-12-10, pushed ba5f4af..ed5cc14
- [x] Test mode prefill (testDraft), map labels never overlap, central toast look (`components/ui/sonner.tsx`, `.app-toast*`), CopyButton — 50f1816
- [x] Passport warning names the missing fields per person (birth date = for insurance) — 50f1816
- [x] Room card: name + qty stepper on one row, details full width — eb3f513
- [x] Staff approve before payment (`approved_at/approved_by_name`, migration `20261210_vex_trip_approval` applied): pay tab appears first after approval, LINE to parents on approve; parent edits locked after approval; admin edits on behalf at `/vexteam/trips/[id]/edit/[regId]` (deadline + lock bypass); BankLogo + copy number/amount; slip first then amount — 61d488c
- [x] After send: "กรอกฟอร์มเรียบร้อย" card (edit until deadline, wait for staff) + "ฟอร์มของฉัน" = read-only answer by sections with icons, picked items only (`trip-answer.tsx`) — ed5cc14
- [x] Admin edits the amount = per-registration `adjustments` (`updateRegistrationAdmin`, already in the registrations list) — verified 2026-12-10

## Resume note
Resume at: owner data for the China trip (venue pin, coach fee, dorm coordinates), then organizer export format → export button on the trip detail page.
### State
All code pushed 2026-12-10 (..ed5cc14). tsc clean. Test registration 77e65c93… (is_test) is currently approved. Nothing uncommitted of this topic.
### Gotchas
Approved = payTo shown + parent locked; cancel clears approval; slip needs approved_at. Admin actor = TripAdminActor (familyOf isAdmin). Pay-to = kid's team branch account. Maps: China Amap GCJ-02. Stage only own hunks in shared files.
### Read first
[plans/vex-overseas-trip-form.md](../plans/vex-overseas-trip-form.md) · `lib/vex/trips.ts` · `components/vex/trips/trip-form.tsx` · `trip-registrations.tsx`
