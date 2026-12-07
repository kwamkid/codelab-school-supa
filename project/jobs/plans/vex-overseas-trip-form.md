# VEX overseas trip form — plan (draft 2026-12-07, owner answers collected)

<!-- toc -->
**Contents** (3)
- Owner decisions (2026-12-07)
- Status (2026-12-08)
- Open
<!-- /toc -->

Standalone per-trip registration form for overseas VEX competitions (e.g. China). NOT tied to the existing `vex.attendance` RSVP. Admin creates a trip → one LIFF link → posted in team LINE groups → parents register, pick options, pay, edit until deadline.

## Owner decisions (2026-12-07)
- Access: LIFF (LINE login identifies the parent/family). Pick kids from the family's kids.
- Travellers: first ask "parent travels with the kid, or kid goes with the teacher". Every traveller (kid + accompanying adults) fills passport: name as in passport (EN), passport no., expiry date, date of birth. NO passport photo upload. Admin-only visibility (PDPA). Warn if expiry < 6 months after trip.
- Teacher/coach cost: FIXED amount per kid, set by admin (2 siblings = 2 shares).
- Hotel: organizer's list, price per room per night (THB), room types to choose, parent chooses number of nights.
- Airport transfer: options per city/airport, both arrival pickup and departure drop-off, pickup point, time, price; collect each family's flight no. + arrival time. Organizer may have a minimum headcount — just collect, admin judges later (admin view shows count per option vs minimum).
- Meals: all-or-nothing for the whole event; total = number of meals × price per meal (e.g. 2 × 100 = 200) per kid.
- Payment: one full transfer. Show bank account number (copy button) + amount → upload slip → admin confirms. Pattern: aoocommerce `components/storefront/order/PayTransferBody.tsx` (simplified, no PromptPay QR).
- Currency: THB only.
- Deadline: parents can edit until deadline; after it the form locks (we send the summary abroad).
- Info page: HTML built from organizer PDF/slides, embedded at top of the form.
- Export to organizer: no template yet — decide later.
- Airport transfer price = per FAMILY (not per person).
- Meals = kids only (adults eat on their own): meals × price × kids.
- Edit after paying (confirmed 2026-12-07): total up → show amount still owed + upload a slip for the difference (multiple slips per registration); total down → show "refund pending", admin refunds by transfer and marks it refunded.

## Status (2026-12-08)
Skeleton built + service-level e2e test passed (save → slip → confirm → edit down → refund → cancel; test rows cleaned). Sample trip seeded: "ตัวอย่าง — VEX IQ Asia Open 2027 เซี่ยงไฮ้" (id 2c7ad5d5-181f-474a-a01e-724bef34938e). Not yet clicked through in a browser (dev server could not be started in that session). Not committed.

## Open
- Owner to click through admin /vexteam/trips and the LIFF form on a phone.
- Replace sample data with real hotel list / transfers / info HTML / bank account.
- Export file for the organizer (format TBD).
- Materials pending from owner: hotel list + prices, event PDF/slides, bank account for transfers.
