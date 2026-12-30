# Todo
> Work not yet picked up by any chat, grouped by topic.

<!-- toc -->
**Contents** (10)
- 📊 Teacher attendance data — 2026-11-20
- 💬 Chat upgrade (aoo parity, no funnel) — 2026-12-07
- 🧪 Admin test mode for every parent form — 2026-12-10
- 📒 LoopBook real build (Phase 1) — 2026-12-12
- 🎨 Apply the brand book to web + app — 2026-12-29
- 📅 Marketing plans for the other special days and camps — 2026-12-30
- 📣 Social content leftovers — 2026-12-30
- 🗓️ Sessions left on holidays — 2026-12-30
- 🔐 Supabase advisor leftovers — 2026-12-30
- 🧹 Leftovers seen during the phone redesign — 2026-12-30
<!-- /toc -->

---

## 📊 Teacher attendance data — 2026-11-20
- [x] Teachers "เช็ค" and "แพรวรุ่ง": sessions checked (Sep–Nov) but 0 students marked present/late — check whether these classes have no enrolled students or were all marked absent (`get_teacher_monthly_report`, attendance rows)
  → they never checked: rows were auto-written by makeup requests / LIFF leave (checked_by NULL). RPCs now exclude them via `attendance_is_auto()` — 842c08c

## 💬 Chat upgrade (aoo parity, no funnel) — 2026-12-07
Round 1 shipped in code 2026-12-07 (files/PDF, drag-drop/paste, `/` quick replies + files + variables, realtime catch-up, "รอคำตอบจากผู้ปกครอง" checklist). Not pressed in a browser yet (dev server start was blocked) — owner to test on localhost first.
- [ ] Round 2: filter "รอตอบ" (customer wrote last) · search inside message history · quote reply + "ข้อความถูกเรียกคืน" (LINE unsend) · retry button on failed bubbles · Flex cards (course card, trial-booking link)
- [ ] Round 3: notes + call-back date per chat linked to /followups · desktop push notification · reply suggestions · floating chat dock
- [x] Course funnel + ad source built 2026-12-07 (chat badges, ad card, stage/campaign filters, FunnelCard, /reports/chat-funnel, ad pictures copied to storage). Verified via SQL only — owner to press in browser
- [x] Duplicate inbound texts investigated 2026-12-08: NOT our bug — Graph API shows FB's own inbox has both copies (distinct mids, same second). Customers re-tap the ad's preset question (one tapped 95× in 3 min); LINE "สนใจคอร์ส X" buttons same. Optional idea: collapse identical consecutive inbound texts <10s apart into one bubble "×N" (display only)
- [x] Chat admin report `/reports/chat-admins` + `/reports/chat-export` (AI transcripts) built 2026-12-08, migration `20261208_chat_admin_performance` applied. Verified in Chrome 2026-12-08: cards, admin/hour tables, missed dialog, .md + JSONL downloads (115 rooms, no phone leak)
- [x] Owner decided 2026-12-08: the team answers from /chat (LINE OA Manager replies are invisible to us) — tell the team
- [x] `message_echoes` subscribed on app + page 2026-12-08 after b328a00 went live (verified via Graph API). Next: check /reports/chat-admins shows "ตอบนอกแอป" for FB in a few days
- [x] Reply time counts business hours only (owner 2026-12-08): `settings.chat_hours` (default 08:30–21:00, closed Monday = union of branch hours) + `chat_business_seconds()`
- [x] `chat_hours` edited from the clock button on /reports/chat-admins (default now every day 08:30–21:00)
- [ ] Link FB chats to parents (phone capture) so the funnel moves past "ทักเข้ามา"
- [ ] Mobile: "รอคำตอบ" from a message is desktop-hover only — mobile adds via the panel; consider long-press

## 🧪 Admin test mode for every parent form — 2026-12-10
Pattern built on the trip form (lib/server/form-test.ts · components/ui/form-test-frame.tsx · rule in .claude/rules/design-system.md). Owner: every form must be filled + exported for real by staff before it goes out.
- [x] Event registration `app/liff/events` (+ `/api/events/register`) → test page from the admin event page, is_test on event_registrations
  → `/events/[id]/test` (button "ทดลองกรอกฟอร์ม"), no seat/FB/LINE, "ข้อมูลทดสอบ" in status filter — e4486ba
- [x] Trial booking `app/liff/trial` (+ `/api/liff/trial-booking`) → test rows must not notify staff push/bell or count in trial reports
  → `/trial/test`, "ข้อมูลทดสอบ" tab on /trial, RPCs + badge + reports + FB bulk sync skip is_test — e4486ba
- [x] Parent signup `app/liff/register` → test family flagged, never linked to a LINE id
  → `/parents/test` (RegisterForm shared), parents/students.is_test, "ข้อมูลทดสอบ" in /parents status filter; lists/searches/phone checks/FB phone match/student report/dashboard total skip it — 1d4e6ba
- [x] Leave request `app/liff/(portal)/makeup` and VEX practice request (`components/vex/practice-calendar.tsx`) → test makeup/practice rows, no LINE noti
  → `/makeup/test` (ScheduleView + MakeupView shared; sample family virtually enrolled via form_test_liff_* RPCs; test leave can't be scheduled — DB check) · `/vexteam/practices/test` (real team kids, is_test, notify skips) — 1d4e6ba
- [ ] Owner to press the 3 test pages in a browser (verified via lib functions + SQL only, 2026-12-10)

## 📒 LoopBook real build (Phase 1) — 2026-12-12
- [ ] Phase 1 per `dev-plan/loopbook.md` "Phases": Supabase project + Google login + tables/RLS + invites, replacing the mock store in `~/Projects/codelab/loopbook/lib/mock/store.tsx` — not started; owner hasn't said when. Still open first: PDPA notice for minors, Supabase plan (dev-plan "Open before Phase 1").

## 🎨 Apply the brand book to web + app — 2026-12-29
From the brand book sections 12–13 (https://app.codelabthailand.com/marketing/brand-book). Nothing here is approved yet: ask before changing colours or templates.
- [ ] รอคุณแอม: decide whether #D63328 is the button red on web + app. If yes: app primary #F4511E, web button #EF443A (white text contrast 3.8), LIFF header gradient → plain #D63328, app #DC2626/#FEF2F2 → #D63328/#FEF3F2
- [ ] รอคุณแอม: OK to remove the white plate behind the logo on course web pages, course cards and ad templates (`codelab-content/templates/course-ad/`) → red mark + white text
- [ ] App LINE green #00B900 → #06C755 · app ink #080C12 → #0E1116
- [ ] Old course posters: many fonts, some prices differ from the web → redo per book section 7
- [ ] รอคุณแอม: confirm logo clear space + minimum size · multi-colour slogan or one colour · Drone course colour · content topic mix
- [ ] รอคุณแอม: print colours (Pantone/CMYK) have no official values; proof with the printer first
- [ ] รอคุณแอม: approve the book (status line still says ร่าง)

## 📅 Marketing plans for the other special days and camps — 2026-12-30
Parked by the owner until Children's Day is done, then one at a time. List: `lib/marketing/special-days.ts` → `/marketing/plans`. Full plan written → entry in `lib/marketing/plans.ts` + `planSlug` on the row.
- [ ] Next in date order: Teachers' Day 16 Jan, Inventors' Day 2 Feb, Chinese New Year 6 Feb, Valentine 14 Feb, inter half-term camp 24–26 Feb
- [ ] Summer camp for Thai schools (5 draft weeks, 7 Apr – 12 May): start 1 Feb; confirm the official school break dates, rooms, teachers, price
- [ ] Summer camp for international schools (9 draft weeks, 14 Jun – 18 Aug): start 5 Apr; first 2 weeks may be thin (TCIS ends 11 Jun, Bangkok Patana 25 Jun)
- [ ] Oct and Dec camp dates: check the 2027-28 school calendars when they are published
- [ ] `MarketingPlan` type is shaped for a build-and-play event (tracks, scene, gift all required): make those parts optional before adding a simple post-only day or a camp

## 📣 Social content leftovers — 2026-12-30
Content folder `~/Projects/codelab/codelab-content/2027-01/`.
- [ ] รอคุณแอม: remove family photos from the public St. Andrews album/zip?
- [ ] รอคุณแอม: VEX IQ China photos for the China album
- [ ] Pre-Com post 27 Jan: `pre-com-2570.jpg` shows wrong ages, fix before use

## 🗓️ Sessions left on holidays — 2026-12-30
- [x] Owner 2026-12-31: closed until 4 Jan, move the classes. 25 started classes / 107 sessions re-dated in place past the closure (first lesson from 5 Jan, end_date updated); old dates in DB table `backup_newyear_shift_20261231`. Cancelled/completed classes (0 students) left alone. No LINE sent to parents.
- [x] Reminders + teacher digest skip holidays (migration `20261231_holiday_sessions`, applied) and /holidays offers to move sessions booked on a holiday (`components/holidays/holiday-session-moves.tsx`). Not pressed in a browser yet.
- [ ] รอคุณแอม: approve the New Year LINE text, then send to 57 families / 62 LINE accounts (classes in `backup_newyear_shift_20261231`, text from `lib/class-move-message.ts`, recipients from `get_class_move_families`).
- [ ] Old button "จัดตารางใหม่ทั้งหมด" on /holidays (`lib/services/reschedule.ts`) rebuilds every class from its start date: it undoes earlier class shifts and drops per-session teacher/room changes. Remove it or rebuild it on `holiday_session_moves`.

## 🔐 Supabase advisor leftovers — 2026-12-30
- [ ] 102 warnings + 44 info left after the one RLS error was fixed (a618ccd). Not urgent; go through them by type.

## 🧹 Leftovers seen during the phone redesign — 2026-12-30
- [ ] `/reports/availability` is slow (7–10 s under load): `getDayConflicts` in `lib/utils/availability.ts` reads all classes, makeups and trials on every date change
- [ ] `useAdminJson`: a failed load shows only a toast, the page then looks like "no data"
- [ ] Dark mode on desktop: `CHART_COLORS.ink` line nearly invisible (`lib/chart-theme.ts`), selected `Tabs` bright white
- [ ] Date picker "x" does nothing on chat-funnel, chat-admins, chat-export
- [ ] `components/reports/report-phone.tsx` and `components/reports/phone/report-blocks.tsx` overlap: merge into one
- [ ] `components/classes/makeup-class-dialog.tsx` is not imported anywhere: delete
