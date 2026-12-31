# Bugs fixed

> Fixed bugs, newest on top: symptom → root cause → fix → links.

<!-- toc -->
**Contents** (11)
- 2026-12-31 — Five cut V5 channels in the parts library were 1000 times too big
- 2026-12-31 — Teacher "tomorrow" LINE messages stuck or a day late; parents reminded on holidays
- 2026-12-30 — Small bugs found while redoing the phone pages (abee4c3)
- 2026-12-30 — New enrollment recorded the deposit as the full payment
- 2026-12-30 — Makeup detail page button always said "already requested"
- 2026-12-30 — Tapping a second bank account did nothing
- 2026-12-30 — Enrollment payment tabs listed cancelled enrollments
- 2026-12-26 — Parent LIFF team page squeezed into two overlapping columns on a computer
- 2026-12-26 — Toasts showed a system font although `.app-toaster { font-family: inherit }` existed
- 2026-12-26 — Parent LIFF: opening a trip link in a browser and logging in landed on /liff home
- 2026-12-26 — Trip hotel maps: route line missing after unfolding a card
<!-- /toc -->

## 2026-12-31 — Five cut V5 channels in the parts library were 1000 times too big
- Root cause: `source/cut-lengths.mjs` (vex-parts folder) applied the scale of the parent node twice when it wrote the cut GLB. Fix: bake the world matrix once; the 5 files (276-6240-002, 276-2319, 276-2288, 276-4359-25, 276-2298-25) rebuilt and uploaded.

## 2026-12-31 — Teacher "tomorrow" LINE messages stuck or a day late; parents reminded on holidays
- Root cause 1: Next 14.2 caches `fetch` for good in GET-only route handlers even with `dynamic = 'force-dynamic'` (`revalidate ??= false` in app-route/module.js). The cron routes kept reading a cached empty `line_notification_queue`; rows only left when a staff save hit the POST route. Fix: `noStoreFetch` in `lib/supabase/server.ts`, used by `createServiceClient` and `lib/server/admin-auth.ts`. Every new server-side Supabase client must pass it.
- Root cause 2: `get_class_reminders` / `get_teacher_daily_digest` had no holiday check. Fix: `is_branch_holiday()` in migration `20261231_holiday_sessions`.
- Also: queue rows are claimed before sending (`sent_at` while pending), and the digest carries `payload.expiresAt`. 21 stale digests (22–29 Dec) were set to failed.

## 2026-12-30 — Small bugs found while redoing the phone pages (abee4c3)
- Student form: an emptied field (allergies, school, emergency contact …) was left out of the update, so the old value stayed → edit mode always sends them.
- `/attendance/[classId]` compared the class teacher with the auth user id → every teacher was sent back; now `adminUser.teacherId`, substitutes included.
- Trial report "ดูการจอง" linked with the session id → API returns `booking_id`.
- Notification logs cut the last day at 07:00 Thai time → bounds are Thai days (+07:00).

## 2026-12-30 — New enrollment recorded the deposit as the full payment
- Cause: one `paymentAmount` state held both the class price and the typed deposit; switching back to เต็มจำนวน kept the deposit.
- Fix: price derived from class + discount, deposit in its own state (must be filled, 0 allowed, not above the total) — `components/shared/compact-enrollment-form.tsx`, 97558f1.

## 2026-12-30 — Makeup detail page button always said "already requested"
- Cause: `/makeup/[id]/edit` shares the create form and its save handler called `createMakeupRequest` for the same row.
- Fix: edit mode updates the row (`updateMakeupDetails`) and calls `scheduleMakeupClass` only when the appointment changed, so LINE is not re-sent for a reason edit — 97558f1. Trap: `TimeRangePicker` fills 09:00–10:00 by itself, so a time alone must not count as "scheduled".

## 2026-12-30 — Tapping a second bank account did nothing
- Cause: `PaymentMethodSelector` was controlled by `selectedBankIndex` but no caller passed it. Fix: it keeps its own choice — 97558f1. The chosen account is still NOT stored with the payment (both branches have one account today).

## 2026-12-30 — Enrollment payment tabs listed cancelled enrollments
- Fix: payment-status tabs leave out cancelled ones — b458dd6.

## 2026-12-26 — Parent LIFF team page squeezed into two overlapping columns on a computer
- Cause: portal pages were put in a phone-width column (`.liff-frame`, max-w-md) but `lg:` breakpoints follow the window, not the column, so `PracticeCalendar` still split calendar + request list into `lg:grid-cols-[1fr_360px]` inside ~448px.
- Fix: `PracticeCalendar` prop `stacked` (skips the lg grid/sticky classes), passed from `app/liff/(portal)/team/page.tsx`; /team token page keeps two columns — a738e70.

## 2026-12-26 — Toasts showed a system font although `.app-toaster { font-family: inherit }` existed
Root cause: sonner injects UNLAYERED CSS (`[data-sonner-toaster]{font-family:ui-sans-serif…}`); unlayered rules beat every `@layer components` rule regardless of specificity. Fix: unlayered override `[data-sonner-toaster].app-toaster` at the end of `app/globals.css` — d783a1d.

## 2026-12-26 — Parent LIFF: opening a trip link in a browser and logging in landed on /liff home
Root cause: `withLoginOnExternalBrowser` auto-login returns to the LIFF endpoint root. Fix: portal layout `externalBrowserLogin={false}` so `liff.login({redirectUri: href})` keeps the page — 79fc380. Also LIFF 400 outside LINE ("update to v2.31.1+") fixed by @line/liff 2.32.1 — a22128e.

## 2026-12-26 — Trip hotel maps: route line missing after unfolding a card
Root cause: ResizeObserver set up once captured a stale `draw` closure (old lines). Fix: `drawRef` in `components/ui/pin-map.tsx` — 90d39c8.
