# Bugs fixed

> Fixed bugs, newest on top: symptom → root cause → fix → links.

<!-- toc -->
**Contents** (4)
- 2026-12-13 — LoopBook live site turned into the demo, teams "gone"
- 2026-12-11 — App push "stopped popping" while LINE chats kept coming
- 2026-11-20 — Attendance "checked" rate overstated (teachers who never checked looked checked)
- 2026-11-20 — Supabase alert "Table publicly accessible" (rls_disabled_in_public)
<!-- /toc -->

---

## 2026-12-13 — LoopBook live site turned into the demo, teams "gone"
Symptom: loopbook.codelabthailand.com showed demo data and no sign-in after a push. Root cause: someone pressed Redeploy on an old Vercel row (873900e, prototype before Supabase env) → it became Production; DB data was intact. Fix: owner promoted the newest deployment (ce2e8c0); next.config throws on a Vercel production build without `NEXT_PUBLIC_SUPABASE_*` (loopbook 242a588). How to check: `knowledge/learning/loopbook.md`.

## 2026-12-11 — App push "stopped popping" while LINE chats kept coming
- Symptom: installed app got no push after ~9am though LINE messages arrived. Subscriptions were valid (Apple 201), VAPID keys matched.
- Root cause: most traffic is LINE groups (that day 97 group vs 39 1:1 inbound) and only 1:1 rooms ever pushed.
- Fix: groups push only when they call us — @OA (isSelf), @All, @ an active teacher, or แอดมิน/admin in text (`groupCallsUs` in lib/services/chat-webhook.ts; mentions saved in message metadata by app/api/webhooks/line/route.ts) — 978c694.

## 2026-11-20 — Attendance "checked" rate overstated (teachers who never checked looked checked)
- Symptom: teachers เช็ค / แพรวรุ่ง showed checked sessions with 0 present; reports counted 832 sessions-rows as checked that nobody pressed.
- Cause: RPCs counted a session as checked if ANY attendance row existed, but `createMakeupRequest` (lib/services/makeup.ts) and LIFF leave (liff-data.ts) write rows with `checked_by` NULL.
- Fix: `public.attendance_is_auto(note, checked_by)` excluded in `get_teacher_monthly_report` + `get_business_dashboard` — migration `20261120_attendance_checked_excludes_auto_rows`, 842c08c. Sep checked 79→58.

## 2026-11-20 — Supabase alert "Table publicly accessible" (rls_disabled_in_public)
- Symptom: Supabase security email (issues as of 14 Nov 2026) flagged a public table without RLS.
- Root cause: ad-hoc backup table `public.backup_teacher_merge_20260824` (3 teacher rows incl. bank account, phone, email), created during the 24 Aug teacher merge without RLS → anon key could read/edit/delete it. No app code uses it.
- Fix: enable RLS + revoke all from anon/authenticated (data kept, service role only). Applied to prod via psql; verified no table in `public`/`vex` lacks RLS. Migration [20261120_rls_backup_teacher_merge.sql](../../supabase/migrations/20261120_rls_backup_teacher_merge.sql), commit a08a7d6.
- Supabase MCP `get_advisors` failed (no access token), so the advisor was not re-checked; it clears on the next scan.
