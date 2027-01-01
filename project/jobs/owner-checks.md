# Owner checks
> Checks only the owner can do (real device, real shop, money). Never blocks closing a topic.

<!-- toc -->
<!-- /toc -->

---

- [ ] VEX IQ National pages · on phone + Mac, press "คัดลอกเป็นรูป" on /vex-iq-deadlines.html → paste into the LINE group; check the image (Thai font, white logo, colours) looks right
- VEX overseas trip (2026-12-08; 2026-12-10 also check hotel route lines on the phone form): press `/vexteam/trips` on desktop (create trip, edit settings, copy link) and open the LIFF link on a phone after deploy (fill form, send slip) — then confirm/reject the slip in admin
- Central DataTable + date picker (2026-12-08, pushed 185f488): on desktop and a phone, open a few list pages (/parents, /classes, /followups, /reports/business) — sort, hide a column, phone shows cards — and the new date picker (/reports/chat-funnel after the chat session ships it, /holidays add dialog)
- PWA/phone UI (2026-12-08, installed iPhone app): top bar not blurred · push tap opens the room directly · composer text centred · quick-reply dialog not covered by keyboard · chat header colour per platform · dark mode pastels · login red · page titles wrap on parents/enrollments/trial · app badge = waiting-for-reply count
- Re-UI + student photos (2026-12-09): take one real student photo from the dashboard card "วันนี้ต้องถ่ายรูป" → photo appears in /students and the row leaves the card · open the attendance dialog on a 375px phone (status buttons fit, "ยังไม่มีรูป" badge) · student edit page photo section
- LoopBook · on a real phone open https://loopbook.codelabthailand.com/lab, record 1 min of voice → note the KB/min and whether playback works (iOS Safari + Android Chrome + LINE in-app browser)
- LoopBook (2026-12-12) · on a phone at https://loopbook.codelabthailand.com: log with 2 photos + 2 voice clips uploads and plays · record a 2nd clip while clip 1 plays → clip 1 stops · leave and tap + again → form is empty · flag toggle switches TH/EN (menu + /edp) · invite a 2nd Google account by QR
- re-ui · production: back arrow on one line with the title on /classes/new, /parents/new etc. (62dd6a1) and /attendance → open a class: sessions as one framed list (ea9c7ca) — not browser-checked by Claude (dev server start denied)
- VEX Korea trip (2026-12-26): on a real phone open https://app.codelabthailand.com/e/hz25HE outside LINE → LINE login returns to the trip page (not /liff home); inside LINE the sticky ย้อนกลับ/ถัดไป bar sits right above the bottom tabs; hotel map labels don't overlap at phone width
- Trip form (2026-12-27, ddac7f0): after a parent sends the form, "ฟอร์มของฉัน" is the first tab (before ข้อมูลทริป) — not browser-checked by Claude (would need a real submission)
- Customer Insight (2026-12-27, da39e3f): on a real phone open https://app.codelabthailand.com/marketing/insights → tap a topic under the donut, its details scroll into view; https://app.codelabthailand.com/marketing/calendar → tap a step card (only that step stays), open a post and change its status, reload → status kept (filter + status change not pressed by Claude)
- Brand book (2026-12-29, 4bd6eb5): logged in on a real phone open https://app.codelabthailand.com/marketing/brand-book → topic buttons, bottom menu, ก+, tap a colour code to copy, download one video and one GIF (iPhone too) · not opened logged-in by Claude, only the same document in the same sandboxed frame
- CodeLab Man video (2026-12-29): test-send one MP4 from LINE OA to yourself and post one on Facebook → it moves and the background is brand red; a GIF sent from LINE OA may show as a still picture
- Phone app look (2026-12-30, 97558f1): on a real iPhone open https://app.codelabthailand.com/dashboard → every bottom tab, gap above the home bar, keyboard inside a sheet, pull to refresh · one teacher signs in at https://app.codelabthailand.com/teacher
- Enrollment money (2026-12-30, 97558f1): first real enrollment at https://app.codelabthailand.com/enrollments/new → amount received is right (full price, or the deposit typed) · first makeup scheduled from its detail page → saved and the parent gets one LINE message. Claude checked these with saving blocked.
- Holiday dialog (2026-12-31, b630bcc): next time a holiday is added at https://app.codelabthailand.com/holidays → the dialog lists the right classes and new dates before confirming; after confirming, parents get one LINE · never pressed in a browser by Claude
- Next 16 (2026-12-31, 4166b8d): right after it goes live, on a phone in LINE open https://liff.line.me/2007575627-GmKBZJdo → home, schedule, feedback, profile load · the team page opens · a staff member signs in with Google at https://app.codelabthailand.com/login · remove the vercel.app preview line from Supabase Redirect URLs
- Parent app (2027-01-01, 571a2aa): on a real phone in LINE open https://app.codelabthailand.com/liff/apps/vex-3d → the robot turns smoothly with a finger, and the buttons to other apps open Safari/Chrome, not LINE's browser
