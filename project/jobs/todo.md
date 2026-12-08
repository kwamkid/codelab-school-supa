# Todo
> Work not yet picked up by any chat, grouped by topic.

<!-- toc -->
**Contents** (3)
- 📊 Teacher attendance data — 2026-11-20
- 💬 Chat upgrade (aoo parity, no funnel) — 2026-12-07
- PWA + push (2026-12-08)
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
- [ ] AFTER the push reaches production: subscribe `message_echoes` on Meta — BOTH app `/1455128276192040/subscriptions` (app token appId|appSecret, callback https://app.codelabthailand.com/api/webhooks/facebook, keep messages/messaging_postbacks/messaging_referrals) AND page `/458596334001934/subscribed_apps`. Owner approved. Checked 2026-12-08: neither has it. Wait for the push: the webhook now skips echoes of our own /chat sends (app_id = ours, or mid already saved); old production code would double-count them
- [x] Reply time counts business hours only (owner 2026-12-08): `settings.chat_hours` (default 08:30–21:00, closed Monday = union of branch hours) + `chat_business_seconds()`
- [x] `chat_hours` edited from the clock button on /reports/chat-admins (default now every day 08:30–21:00)
- [ ] Link FB chats to parents (phone capture) so the funnel moves past "ทักเข้ามา"
- [ ] Mobile: "รอคำตอบ" from a message is desktop-hover only — mobile adds via the panel; consider long-press

## PWA + push (2026-12-08)
- [x] Built: manifest/icons/sw.js, push_subscriptions, notifyStaff (chat inbound + online trial booking), new bell with device switch. Bell list + click-through verified in Chrome
- [ ] Owner: add VAPID env to Vercel (3 vars, values in .env.local) BEFORE push, else no notifications on production
- [ ] After deploy: owner installs on a phone (iPhone: Safari → Add to Home Screen) and turns on the switch under the bell → test push arrives
- [ ] Idea: app-icon badge count = unread chats (aoocommerce syncAppBadge), install page /install for staff
