# App features
> What the app can do, in customer wording: what it does · what it uses/connects · limits · date.

<!-- toc -->
**Contents** (5)
- Ad source on customers ("มาจากโฆษณา") — 2026-11-20
- Meta Conversions API match keys — 2026-11-20
- Summary page `/reports/summary` — 2026-11-20
- VEX overseas trip registration — 2026-12-08
- Central tables + date picker — 2026-12-08
<!-- /toc -->

---

## Ad source on customers ("มาจากโฆษณา") — 2026-11-20
- Chat side panel and parent page show which Meta ad (campaign / ad name, Messenger/IG, first + latest date) the family opened the chat from; kept forever, so it is known after Meta's 7-day window.
- Uses the FB/IG webhook referral + Marketing API names; chats are linked to parents by a phone typed in chat or by booking/enrolling from the chat.
- Limits: only chats from 2026-11-20 on (no backfill). `messaging_referrals` subscribed, so ad clicks on an existing thread are recorded too.

## Meta Conversions API match keys — 2026-11-20
- Purchase/Lead events now carry business_messaging (page + Messenger id), fbc/fbp from the online trial form, name and parent id; Purchase value = full course price. Chat trial bookings send Lead.

## Summary page `/reports/summary` — 2026-11-20
- Direct link only (not in menu), super_admin only. Sales per month × branch, attendance-check and Teacher Feedback per month and per teacher ("ต้องคุย" / "เขียนประจำ" flags), range 3/6/12 months + current month. Same numbers as /reports/business and /reports/teacher-monthly.

## VEX overseas trip registration — 2026-12-08
Admin creates a trip (country with flag, city, VEX levels, dates, edit deadline), sets hotels with room types (price per room per night), airport transfers (price per family, minimum families), meals (count × price, kids only), a fixed coach fee per kid, a bank account and an info page; copies one LINE link to post in team groups. Parents (incl. co-parents) open it in LINE, pick the kids going, say whether a parent travels, enter passports (name, number, expiry, birth date — warns if under 6 months validity), choose hotel/nights, transfers with flights, meals; see the total live, then transfer and upload the slip. Edits allowed until the deadline; extra charges/refunds after edits are tracked. Admin sees who chose what, transfer status (unpaid/pending slip/paid/refund due), counts per transfer vs minimum and rooms per hotel. Not yet: export file for the organizer.


## Central tables + date picker — 2026-12-08
Every admin list (students, parents, classes, enrollments, attendance, makeup, events, reports …) now uses one table: sort, resize, drag to reorder and hide columns, remembered per list on that browser; on a phone each row becomes a card. Every date field uses one Thai date picker: two months side by side with shortcuts (today, last 7 days, this month …), Buddhist-era years, bottom sheet on phones, and a multi-date mode (holidays, VEX practices).
