# Ideas

> Loose ideas not committed to: `## YYYY-MM-DD — <title>`.

<!-- toc -->
**Contents** (5)
- 2026-12-27 — Trip organizer export (names + passports + options)
- 2026-11-20 — Customer-source card on executive report
- 2026-11-20 — Drop backup_teacher_merge_20260824
- 2026-11-20 — Teacher attendance-check rate dropping
- 2026-12-08 — /install page for staff
<!-- /toc -->

---


## 2026-12-27 — Trip organizer export (names + passports + options)
- Export button on /vexteam/trips/[id] for the event organizer; skip is_test rows unless the "ข้อมูลทดสอบ" filter is on. Waiting for a trip that needs it + the organizer's format (Korea trip: parents booked themselves).
## 2026-11-20 — Customer-source card on executive report
Add "ครอบครัวใหม่มาจากไหน" (chat first / trial / ads via `ad_referrals` / unknown) to `/reports/business` or the new `/reports/summary`. Offered to owner, not requested yet.

## 2026-11-20 — Drop backup_teacher_merge_20260824
Now RLS-locked; can be dropped once the owner confirms the Aug teacher merge is fine.

## 2026-11-20 — Teacher attendance-check rate dropping
Check rate fell 70% (Jun) → 20% (Nov 2026). Possible nudge: teacher digest / dashboard alert for unchecked sessions.

## 2026-12-08 — /install page for staff
Page explaining how to install the PWA on iPhone/Android and turn on push (iOS needs Add to Home Screen first).
