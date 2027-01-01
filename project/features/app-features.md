# App features
> What the app can do, in customer wording: what it does · what it uses/connects · limits · date.

<!-- toc -->
**Contents** (22)
- Ad source on customers ("มาจากโฆษณา") — 2026-11-20
- Meta Conversions API match keys — 2026-11-20
- Summary page `/reports/summary` — 2026-11-20
- VEX overseas trip registration — 2026-12-08
- Central tables + date picker — 2026-12-08
- Trial follow-up tools — 2026-12-09
- Customer follow-ups as tabs — 2026-12-09
- Student photos — 2026-12-09
- Unified look for lists, forms and detail pages — 2026-12-09
- Allergy alert + "kids to look after" tabs — 2026-12-09
- Students list filters + dashboard timetable — 2026-12-09
- Trip settings: maps, routes and page editor — 2026-12-10
- Trip approval, payment and "my form" — 2026-12-10
- Installed app opens on chat + LINE group alerts — 2026-12-11
- Customer Insight + content calendar — 2026-12-27
- Brand book — 2026-12-29
- Marketing plans by special day — 2026-12-30
- Phone app look — 2026-12-30
- VEX parts library + 3D builder — 2026-12-31
- Holidays move booked lessons — 2026-12-31
- Parent app — 2027-01-01
- Bills and receiving money `/billing` — 2027-01-01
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

## Trial follow-up tools — 2026-12-09
Each trial booking keeps a contact log (who called, what was said, when to call back) opened from an icon in the list. "Already enrolled" hint: bookings marked attended whose family enrolled in a course after the trial show "ลงคอร์สแล้ว" with the course names, and the admin confirms with one click (not automatic, siblings share a phone). The "ควรโทรตาม" tab has a call button and booking link per row.

## Customer follow-ups as tabs — 2026-12-09
`/followups` shows three tabs (trial then gone · at risk of quitting · course ending) with the number not called yet on each tab; rows show child and parent with photo, phone and a link to the parent, subject in its colour, and call / log contact / view actions.

## Student photos — 2026-12-09
Admins and teachers take or upload a photo per student (camera on phones), stored privately (links expire after 1 hour, staff only). Photos show next to the child's name everywhere. Reminders: dashboard card "วันนี้ต้องถ่ายรูป N คน" lists kids attending today without a photo, the students list filters "ยังไม่มีรูป (กำลังเรียน)", and the attendance check shows "ยังไม่มีรูป" with a camera button. Kids whose classes have all ended are not chased.

## Unified look for lists, forms and detail pages — 2026-12-09
Parents and students appear the same way everywhere (photo, name, phone or age/grade/school); detail pages and forms are one sheet split into sections with a save bar at the bottom; every table's actions use the same icons (view, edit, delete in red, cancel in amber) with tooltips; tables fit one desktop screen.

## Allergy alert + "kids to look after" tabs — 2026-12-09
Students' allergy notes are read sensibly ("ไม่มี", "-", "No" are not allergies). `/students/allergies` lists every active student with an allergy (search). The dashboard (branch, chosen date) and the teacher page (that teacher's classes) show one box "เด็กที่ต้องดูแล" with tabs: allergic kids attending that day (red warning, what they are allergic to, class time), kids still needing a photo, and birthdays; empty tabs hide. Trial kids are not covered (no student record yet).

## Students list filters + dashboard timetable — 2026-12-09
Students list: school/grade/gender/age under the name, current class with start/status/end, filters by subject and class status plus advanced filters (gender, account, photo), currently studying first. Dashboard: "งานวันนี้" cards (follow-ups, new trials, makeups, unread chats), one date control with a "วันนี้" button, timetable with narrow room columns and subject chips, and a full-screen button (also on the teacher page's day schedule). The follow-ups menu shows how many people are not called yet, per branch.

## Trip settings: maps, routes and page editor — 2026-12-10
Hotel and venue pins on a map (China uses Amap, elsewhere OpenStreetMap): drag to move, revert, full screen, labels never overlap. Each hotel shows the drive distance and time to the venue, also on the parent form. The trip info page is edited like the real page (phone or computer width) or as HTML code. Settings lists fold, new rows get focus, unsaved edits can be cancelled.

## Trip approval, payment and "my form" — 2026-12-10
After a parent sends the trip form they see "form sent" with what they chose, by section, and can edit until the deadline. Staff check and approve each family; only then does the payment tab open (first tab) on the same LINE link, with the branch bank logo, copy buttons for account number and amount, and slip upload first. Parents get a LINE message on approval; after approval only staff can change the family's answers (staff can fill in on the parent's behalf). Admin can adjust the amount per family. Staff can try the whole flow with test data first.

## Installed app opens on chat + LINE group alerts — 2026-12-11
The installed staff app (super admin / branch admin) opens straight on the chat page; going back from a chat room returns to the chat list, also after opening a room from a notification. LINE group messages now alert staff when the group tags the school account, tags @All or a teacher, or writes "แอดมิน"/"admin" — other group chatter stays silent. Dashboard: refresh button sits inside the date control; the "needs a photo" tab follows the chosen date.

## Customer Insight + content calendar — 2026-12-27
Super admin only. "Customer Insight" (`/marketing/insights`) shows what parents ask in chat as a donut with labels pointing out of the slices (14 topics, rooms + %), sample questions per topic, and 10 findings each backed by real chat excerpts (phones/e-mails hidden) with a button to open the chat room. "ปฏิทินคอนเทนต์" (`/marketing/calendar`) shows planned Facebook + Instagram posts coloured by customer step (know → interested → decide → act), filter by step, change status, read caption/angle, open the aoosocial draft.
Limits: findings are a snapshot analysed on 2026-12-27 (new-customer rooms, 6 months), not live; one room can ask several topics so % adds up past 100; posts cannot be added or edited (only status) in the page.

## Brand book — 2026-12-29
Super admin only. "แบรนด์บุ๊ก" (`/marketing/brand-book`, menu ผู้บริหาร) is the CodeLab guideline: logo, colours, fonts, the CodeLab Man mascot, photos, social artwork, website, app, tone of voice, pre-send checklist. 16 mascot animations download as video (1080×1080) or GIF (600×600). On a phone it works like an app: big buttons, one topic per screen, bottom menu, larger text, tap a colour code to copy it, tables shown as cards.
Limits: content is edited in the source file, not in the page. Uses private storage (bucket `brand-docs`), nothing is readable without login.

## Marketing plans by special day — 2026-12-30
Super admin only. "แผนการตลาด" (`/marketing/plans`) lists the year's camps in school breaks (Thai / international schools, draft weeks) and 18 special days with a draft idea, when to start and a status (has a plan / not done yet). A finished plan opens as tabs: overview with rounds to switch on per branch, one tab per theme (mission, sample table, how to build and shoot), scene and shopping list, giveaway with 3D model and print files, promotion with a ready post. Limits: list and plans are written in code, only the chosen rounds are saved from the page.

## Phone app look — 2026-12-30
On a phone the staff app works like a native app: tabs at the bottom, a full menu page, pull down to refresh, forms opening as sheets from the bottom. Pages in the new look: Today, trial bookings, follow-up calls, classes and attendance, chat, teacher home, enrollments, leave/makeup, parents, students and all reports. The computer layout is unchanged.
Limits: settings, basic data, VEX, events, quiz and marketing pages still use the older phone layout.

## VEX parts library + 3D builder — 2026-12-31
Staff search 760 VEX parts (IQ 482, GO 75, V5 203), see size, part number and a 3D model they can turn. The builder opens on a start screen: choose GO, IQ or V5, continue unsaved work or open a saved model. Categories are icons on top, parts come up in a side panel in their real VEX colours, with a "used often" group. They pick a part, point at a hole or pin and it joins by itself (pins, screws, shafts with gears and wheels, tyres on hubs); batteries, brains, clips and sensors go into place too; drag the arrows to move or lift a part, turn, flip, slide, copy, move everything that is joined, undo, save for the team, list the parts needed, save a picture. "Take apart" shows how to build the model step by step with guide lines. GO and IQ parts mix; V5 is separate. A part that would run into another one turns red and cannot be dropped there. Saved models show their set logo and last save, and can be renamed; unsaved changes to a saved model sit on its own card. Works on computer and phone.
Open or insert 3D files (STEP, IGES, STL, OBJ, 3MF, GLB from Onshape, Fusion …): VEX parts are recognised and become real parts, also V5 bars and shafts cut to any length; other shapes are kept as "our own parts". V5 metal can be cut and bent one part at a time (a saw flies in and cuts it), shafts take any length, our own parts any size. IQ and GO plastic cannot be cut.
Sample robots from public Onshape documents (maker named in the model name): Flex 42a9f1f7de42e8b6bbd017f6 · H-Drive ff4832958d428a1d04f1b0f3 · H-Drive IQ 0dfe0ec9e161fbddc6886edc · X-Drive e193cfc730f447d1eb15558f and 8b69bf14649a0c6a31607b17 · 6 wheels 0e2ee7a7876054d8dd9ad031 · 8 omni 15f9b78dcf136d5dd36963a2 · Hero Bot base 908013e85b105fe5df23f60b. Clawbot ed3d64b1ebc4976984dfbf18 (own colours, 12 unknown shapes kept). All nine drive in Preview since 1 Jan 2027: an import adds the axles the maker left out (V5 motors count as 18:1 unless the file says otherwise). By hand: Flex got its lift pivots and claw gear, the middle motor of H-Drive IQ was moved 2 mm onto its shaft.
Robot stats (IQ, GO and V5, 1 Jan 2027): the gauge button shows speed, start, push, side hold, turning, balance, battery and build quality, 0-100 with the real figures, plus what to fix (rubbing, one-sided or loose axles, no brain …); a press selects the parts. Grip, battery life and the 2nd gen brain/battery weights are estimates. V5 brain/battery weights are estimates too. The panel floats beside the tools; each row opens to what it is worked out from.

Templates (1 Jan 2027): the start screen has central templates and own work. A template can be looked at, driven and copied, not changed. Staff publish at once; a student's model waits for a teacher (badge on the menu, "เด็กส่งมาให้ตรวจ").
Limits: staff only (VEX Robotics owns the models) · Fusion .f3d must be exported as STEP first · a STEP file takes 20 s to 2 min to read (114 MB works) · about 220 IQ parts have an estimated colour · about 25 parts without holes or pins only stand where you put them.

## Holidays move booked lessons — 2026-12-31
When a holiday is added after classes are already scheduled, the holidays page shows which lessons fall on it and offers to move them past the closure, extend the course end date and tell the parents on LINE (one short message: the holiday and the next lesson date). Lesson reminders and the teachers' daily summary skip holidays. Limits: parents without LINE linked must be told by phone.

## Parent app — 2027-01-01
Parents open it from LINE: home, schedule, results and "more" tabs, with the family page behind the profile picture. Each course shows progress, end date, balance, branch phone and bank account; renewing, slips and makeup days open a ready-written message in the LINE chat.
"More" explains VEX 3D, VEX Hub and LoopBook with real screens. VEX 3D has a small robot to turn and assemble, and shows the child's code and PIN. Links for the child open in the phone's own browser.
Limits: leave only up to the day before · the 3D builder is for children in a VEX class or team.

## Bills and receiving money `/billing` — 2027-01-01
- One list of everything to collect: bills to schools/companies + courses with a balance. Open a bill (customer remembered, lines, discount, VAT on top/included/none, tax withheld 1-5%, deposit), save as draft or issue, edit, copy last month's, cancel with a reason, print bill. Receive money (deposit, half, all) saves the payment and issues its tax invoice/receipt in one step; cancelling voids the paper in the same month, later months get a credit note. Full history per bill. Super admin + branch admin (own branches).
- Accounting has its own side menu: bills, quotations, one page per paper (`/billing/documents/<kind>`: tax invoice, receipt, deposit, credit note, refund note; print many at once), overseas transfers, issuing companies. Old addresses redirect.
- Quotations `/billing/quotations`: create, edit, print, mark accepted or rejected, turn into a bill in one press.
- "New" button on tax invoice, receipt and deposit pages: takes the money and issues the paper at once. Credit and refund notes are made from an existing paper only.
- The issuing company is chosen on every form; staff see the companies of the branches they have rights to.
- Company settings: the letters in front of each paper number (quotation, bill, receipt, tax invoice, credit note, refund note) can be changed per company; papers already issued keep their number (2027-01-01).
- Deposits get their own paper (deposit receipt, with tax invoice when VAT applies).
- Competition trips: a confirmed slip issues the family's receipt; the trip page and `/billing/payouts` record transfers to organisers and hotels abroad (currency, rate, fee, proof file) and what is left of the trip money.
- Refunds and cancelling (2027-01-01): one dialog for bills, courses and trips: all, half or any amount, with or without closing the bill/course/trip. Money taken with a tax invoice gets a credit note (VAT returned), money taken with a receipt gets a refund note. A refund entered by mistake can be undone; more than was received is refused.
- Trips: VAT 7% on top by default, shown as its own line to families. Overseas transfers carry a ภ.พ.36 state (to decide, needed, not needed, filed + date) and the page totals the VAT still to file.
- A red notice appears where the bank account customers see is not in the issuing company's name.
- Limits: transfers are recorded, not sent; no e-mail sending; no recurring bills (copy instead).
