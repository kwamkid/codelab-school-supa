# CodeLab School Supa - Project Guide

## Tech Stack
- **Framework:** Next.js (App Router)
- **Database:** Supabase (PostgreSQL + PostgREST)
- **Auth:** Supabase Auth (email/password)
- **UI:** shadcn/ui + Radix UI + Tailwind CSS + Lucide React icons
- **Forms:** React Hook Form + Zod
- **State:** React Query, Context API (Branch, Loading, Makeup)
- **Charts:** Recharts
- **Calendar:** FullCalendar (used in class detail), Dashboard uses custom Time×Room grid
- **Toast:** Sonner
- **Export:** html2canvas
- **LINE:** @line/liff, @line/bot-sdk

## Architecture

### Data Access Pattern
```
Client Component → fetch() → API Route (/api/admin/mutation) → Supabase Service Role → DB (RLS bypassed)
```
- `adminMutation` pattern: client calls `/api/admin/mutation` with service role to bypass RLS
- ALLOWED_TABLES whitelist in `app/api/admin/mutation/route.ts`
- Use `as any` casts for tables not in generated Database types

### Critical: Supabase Client Limitation
Supabase JS client `.eq()` does NOT work on tables not in generated Database types (e.g. `invoices`, `credit_notes`).
Use direct PostgREST fetch for server-side API routes. See `app/api/admin/invoices/route.ts` for the pattern.

## Shared Components

### UI Components (`components/ui/`)
| Component | File | Description |
|-----------|------|-------------|
| Button | `components/ui/button.tsx` | Primary orange (#F4511E), variants: default/destructive/success/outline/outline-danger/outline-success/ghost-danger/secondary/ghost/link; never a `bg-*` class on a Button (AlertDialogAction takes `variant` too) |
| Chip | `components/ui/chip.tsx` | Every pressable filter/choice pill (`on`, `soft`, `size="sm"`) |
| ChoiceCard | `components/ui/choice-card.tsx` | Pick one of 2-3 big options (title + note) |
| PasswordInput | `components/ui/password-input.tsx` | Password field with show/hide |
| Dialog | `components/ui/dialog.tsx` | Modal dialogs |
| AlertDialog | `components/ui/alert-dialog.tsx` | Confirmation dialogs |
| Card | `components/ui/card.tsx` | Card container |
| DataTable | `components/ui/data-table.tsx` | **Every list table** (owner 2026-12-08, port of aoocommerce): sort/resize/reorder/hide columns (saved per `storageKey`), client `pageSize` or `serverPaging`, selection, inline `edit`, `renderExpanded`; **phone = one card per row** |
| Table | `components/ui/table.tsx` | Raw shadcn table — only for print templates / grids; lists use DataTable |
| Pagination | `components/ui/pagination.tsx` | Table pagination |
| Badge | `components/ui/badge.tsx` | Status/tag badges |
| Input | `components/ui/input.tsx` | Text input |
| Textarea | `components/ui/textarea.tsx` | Multi-line input |
| Select | `components/ui/select.tsx` | Radix select dropdown |
| FormSelect | `components/ui/form-select.tsx` | Select with form support |
| Checkbox | `components/ui/checkbox.tsx` | Checkbox |
| Switch | `components/ui/switch.tsx` | Toggle switch |
| RadioGroup | `components/ui/radio-group.tsx` | Radio buttons |
| Tabs | `components/ui/tabs.tsx` | Tab navigation |
| Label | `components/ui/label.tsx` | Form labels |
| Form | `components/ui/form.tsx` | React Hook Form integration |
| Calendar | `components/ui/calendar.tsx` | Calendar widget |
| DateRangePicker | `components/ui/date-range-picker.tsx` | Every date field (range/single/multiple). Range/single = aoo-techstack picker (`date-picker-core.tsx` + `floating-panel.tsx` + `lib/date-range-presets.ts`, 8 Dec 2026): 2 months + shortcuts, phone bottom sheet, พ.ศ. |
| TimeRangePicker | `components/ui/time-range-picker.tsx` | Time range picker |
| Command | `components/ui/command.tsx` | Command palette/autocomplete |
| AutocompleteInput | `components/ui/autocomplete-input.tsx` | Text autocomplete |
| SearchInput | `components/ui/search-input.tsx` | Search bar with icon |
| DropdownMenu | `components/ui/dropdown-menu.tsx` | Dropdown menus |
| Popover | `components/ui/popover.tsx` | Floating panels |
| Avatar | `components/ui/avatar.tsx` | User avatars |
| Progress | `components/ui/progress.tsx` | Progress bars |
| Alert | `components/ui/alert.tsx` | Alert messages |
| EmptyState | `components/ui/empty-state.tsx` | Empty state placeholder |
| Loading | `components/ui/loading.tsx` | Loading spinner |
| Sonner | `components/ui/sonner.tsx` | Toast notifications |
| PageHeader | `components/ui/page-header.tsx` | Page title section |
| BranchSelector | `components/layout/branch-selector.tsx` | Branch selection dropdown |
| BranchBadge | `components/ui/branch-badge.tsx` | **Every visible branch name** (owner 2026-12-09): Pill in the branch's chart colour (BRANCH_COLORS order), `branchId` and/or `name`, one cached branch list (`useBranchList`) — never plain text, never a request per badge |
| ActionButton | `components/ui/action-button.tsx` | Multi-action button |
| StudentSearchSelect | `components/ui/student-search-select.tsx` | Student search dropdown |
| SubjectSearchSelect | `components/ui/subject-search-select.tsx` | Subject search dropdown |
| GradeLevelCombobox | `components/ui/grade-level-combobox.tsx` | Grade level selector |
| ProvinceCombobox | `components/ui/province-combobox.tsx` | Province selector |
| SchoolNameCombobox | `components/ui/school-name-combobox.tsx` | School name autocomplete |

### Shared Business Components (`components/shared/`)
| Component | File | Description |
|-----------|------|-------------|
| ParentSearchInput | `components/shared/parent-search-input.tsx` | Parent phone/name search |
| SubjectSelector | `components/shared/subject-selector.tsx` | Subject selection with age validation |
| TrialBookingForm | `components/shared/trial-booking-form.tsx` | Trial session booking form |
| CompactEnrollmentForm | `components/shared/compact-enrollment-form.tsx` | Lightweight enrollment form |

### Custom Hooks (`hooks/`)
| Hook | File | Description |
|------|------|-------------|
| useAuth | `hooks/useSupabaseAuth.tsx` | Auth state, login, logout, permissions, role checks |
| useChatRealtime | `hooks/useChatRealtime.ts` | Chat message/conversation subscriptions |
| useDocumentPrint | `hooks/useDocumentPrint.ts` | Print/export document utilities |

### Context Providers (`contexts/`)
| Context | File | Description |
|---------|------|-------------|
| BranchContext | `contexts/BranchContext.tsx` | `useBranch()` → selectedBranchId, setSelectedBranchId |
| LoadingContext | `contexts/LoadingContext.tsx` | Global loading state |
| MakeupContext | `contexts/MakeupContext.tsx` | Makeup class workflow state |

### Key Services (`lib/services/`)
| Service | File | Key Methods |
|---------|------|-------------|
| enrollments | `lib/services/enrollments.ts` | getEnrollments, createEnrollment, updateEnrollment |
| trial-bookings | `lib/services/trial-bookings.ts` | getTrialBookings, updateTrialSession(sessionId, data) |
| classes | `lib/services/classes.ts` | getClasses, getClassSchedules, fixEnrolledCount |
| parents | `lib/services/parents.ts` | searchParentsUnified, createParent, checkParentPhoneExists |
| students | `lib/services/students.ts` | getStudents, createStudent |
| teachers | `lib/services/teachers.ts` | getTeachers, createTeacher |
| subjects | `lib/services/subjects.ts` | getSubjects, createSubject |
| branches | `lib/services/branches.ts` | getBranches, getBranch |
| rooms | `lib/services/rooms.ts` | getRoomsByBranch, getRoomAvailability |
| makeup | `lib/services/makeup.ts` | createMakeupRequest, getMakeupClassesByStudent |
| payment-transactions | `lib/services/payment-transactions.ts` | createPaymentTransaction, getPaymentTransactions |
| receipts | `lib/services/receipts.ts` | createReceipt, getReceipt, voidReceipt |
| admin-users | `lib/services/admin-users.ts` | getAdminUser, createAdminUser |
| chat | `lib/services/chat.ts` | getConversations, getMessages, sendMessage, sendBatchMessage, markConversationRead, getQuickReplies, createQuickReply, updateQuickReply |
| events | `lib/services/events.ts` | getEvents, createEvent, getEventSchedules, createEventSchedule, getEventRegistrations |
| admin-mutation | `lib/admin-mutation.ts` | Generic mutation helper (table, operation, data, match) |

## File Organization
```
app/
├── (admin)/          # Admin pages (dashboard, enrollments, classes, etc.)
├── (public)/         # Public pages (login)
├── api/              # API routes
│   ├── admin/        # Admin APIs (mutation, chat, invoices)
│   ├── auth/         # Auth APIs (lookup)
│   └── webhooks/     # Webhook handlers (LINE, Facebook)
├── liff/             # LINE LIFF pages
components/           # 130+ files, domain-organized
├── ui/               # 40+ shadcn/Radix components
├── shared/           # Reusable business components
├── enrollments/      # Enrollment wizard + payment
├── trial/            # Trial booking management
├── chat/             # Chat/LINE messaging
├── invoices/         # Receipts, tax invoices, credit notes
├── settings/         # Settings sub-pages
├── liff/             # LINE mobile components
└── [domain]/         # Other domain components
hooks/                # Custom React hooks
contexts/             # Context providers
lib/
├── services/         # 45+ domain services
├── supabase/         # Supabase client setup
├── utils.ts          # cn(), formatDate(), formatDateWithDay()
├── admin-mutation.ts # Generic admin mutation helper
├── fb/               # Facebook API
└── line/             # LINE LIFF
types/
├── models.ts         # All domain model types
└── supabase.ts       # Auto-generated DB types
```

## Key Rules
- New pages must use `text-base` (16px), NOT `text-sm`/`text-xs`
- Tables use `text-sm` (14px) — set in shared `components/ui/table.tsx`
- `AdminUser.branchIds` (plural array), NOT `branchId`
- `updateTrialSession(sessionId, data)` takes 2 args
- `BranchContext` provides `selectedBranchId`, NOT `branches` array — load via `getBranches()`
- Settings are sub-pages under `/settings/*`, not tabs
- Use `useRef` guard for preventing double-submit
- `adminMutation` route supports operations: `insert`, `update`, `delete`, `upsert`, `select` (with `order` option)
- Super admin can edit all class fields regardless of status (`getEditableFields(classData, isSuperAdmin)`)
- When super admin changes schedule fields → `regenerateClassSchedules()` auto-regenerates future schedules
- Rooms use soft delete (`is_active = false`), never hard delete
- Class **names are NOT unique** — cron `update-class-status` appends ` (จบแล้ว)` to the name when marking a class completed (idempotent; 204 old classes backfilled 2026-07-20, originals in DB table `backup_class_names_20260719`)
- "ลายกคลาส" (shift) records `classes.last_shift_date` → class detail shows an amber banner + "ยกเลิกการเลื่อน" (`undoShiftClassFromSession`) valid until that date passes or a shifted session gets checked; regenerates from the shift date inclusive so original dates come back exactly
- Teacher avatars resolve via RPCs `get_active_teachers_with_avatar` / `get_teacher_with_avatar` (profile_image → linked admin_user's Google avatar) — a plain `.from('teachers')` read has empty profile_image for everyone; `getTeachers`/`getActiveTeachers`/`getTeacher` all use the RPCs
- Dashboard uses RPC `get_daily_timetable(p_date, p_branch_id)` for single-query data loading
- Do NOT change existing `.toISOString()` patterns in services — they work correctly with the current data flow

## Event System
- Event registration API: `app/api/events/register/route.ts` — inserts into `event_registrations` + `event_registration_students` + `event_registration_parents`
- Per-branch quota: `event_schedules.max_attendees_by_branch` (jsonb) — each branch has its own quota, `max_attendees` is total sum
- Location: if `locationType === 'branch'` → auto-generates location from branch names, LIFF uses branch lat/lng for Google Maps link; if external → uses `event.locationUrl`
- LIFF registration page: phone lookup auto-fills parent/student data via `searchParentsUnified()`
- `fullDescription` shown as expandable section in LIFF registration page
- Event images: uploaded to Supabase Storage bucket `event-images`, upload happens on form save (not on file select)

## Chat System
- Supabase Storage buckets: `event-images` (5MB, images), `chat-media` (25MB, images+video)
- Upload API: `app/api/upload/route.ts` — supports `bucket` param to select storage bucket
- Chat send API: `app/api/admin/chat/send/route.ts` — supports `mediaUrls` array for batch send
- LINE batch: max 5 messages per push request, auto-splits if more → saves LINE credits
- FB/IG: sends messages rapidly for image grouping (album effect)
- Quick Replies: `chat_quick_replies` table with `images` (jsonb array) + `image_url` columns
- Quick Reply Dialog: `components/chat/quick-reply-dialog.tsx` — list/create/edit/preview modes, multi-image dropzone
- `sendBatchMessage()` sends text blocks + images in 1 API request; DB stores each block/image as separate message
- Conversation list sorts by `lastMessageAt` only (NOT unread-first) to prevent jumping when marking read
- Sidebar unread badge = `useChatUnreadTotal()` (hooks/useChatRealtime.ts): re-counts 0.8s after conversation events on the shared feed + 2-min poll
- **Outbound = parts (Dec 2026):** composer/quick replies send `OutboundPart[]` (text|image|video|file) in ONE request to `/api/admin/chat/send` → `CHAT_SEND_ADAPTERS` in `lib/chat/outbound-parts.ts` (one adapter per platform, route never switches on kind) → one chat_messages row per part (sent/failed per part). **LINE has no file message** → PDF goes out as a Flex card + "เปิดไฟล์" button; IG has no documents → link text. `chat-media` bucket accepts PDF/Office/zip (25MB).
- Composer (`message-input.tsx`): multi-attach, drag-drop anywhere in the room (`MessageArea` → `inputRef.addFiles`), Ctrl+V, `/` = inline quick-reply picker (inserts into the box, editable). Quick replies have `files` (jsonb) + variables `{{ชื่อผู้ปกครอง}} {{ชื่อเด็ก}} {{สาขา}} {{ชื่อแอดมิน}}` — registry `lib/chat/quick-reply-vars.ts`, resolved on insert, unresolved tokens block send (never send raw `{{…}}` to a parent).
- **Chat realtime + cache are central (Dec 2026, aoo pattern):** `lib/chat/realtime-feed.ts` = ONE channel `chat-feed` (all chat_messages + chat_conversations INSERT/UPDATE) shared by the chat page and the sidebar badge (`subscribeChatFeed`, ref-counted; reconnect fires `CHAT_RESYNC_EVENT`) — never open another chat channel. `lib/chat/chat-store.ts` = module-memory store (survives leaving /chat; never Web Storage — PII): rooms' messages (`applyMessage` = the one reducer for realtime rows, `mergeFresh` for revalidate), list snapshot, funnel snapshot, `patchConversation(row)` patches list rows straight from the payload (DB fetch only for a conversation not in the list). Funnel re-fetch only on new chat / `funnel_manual_at` change / opening a room. Show cached → revalidate; hover row 150ms = prefetch.
- **Phone frame (Dec 2026, aoocommerce AppShell port):** admin frame height = `--app-shell-h` (visualViewport, `hooks/useAppShellViewport.ts`) — never `100vh`/`100dvh` for full-height pages (iOS: taller than the screen, keyboard pushed the page up, header vanished). Classes `.app-shell/.admin-main/.chat-shell/.pb-safe` in globals.css; `html.keyboard-open` drops the bottom safe area. Phone + open room: chat page sets `html.chat-room-open` → app top bar hidden, room header is the top. Composer: ⚡📎 always visible (the phone › fold hid the keyboard — owner removed it 8 Dec 2026); textarea auto-height must add borders to scrollHeight or the text sits off-centre.
- FB echoes (on since 8 Dec 2026): text-less echoes (Meta automation, cards/templates) are saved with the card text or `[การ์ด/ข้อความอัตโนมัติจากเพจ]`, metadata `{echo, appId, attachmentType, templateType}` — never an empty bubble.
- Global CSS shrinks every `button:active` 5% — on full-width rows that pulls the far edge from under the pointer and the click is lost; add class `press-flat` (globals.css) to full-width toggle rows/list items.
- Realtime catch-up: `useChatResync` (hooks/useChatRealtime.ts) fires on channel re-SUBSCRIBED / tab back after >5s hidden / `online` → page re-fetches newest conversations + messages and merges (postgres_changes never replays a gap).
- **Stale page (Dec 2026):** `StalePageOverlay` (`components/ui/stale-page-overlay.tsx`, mounted once in admin layout) — tab hidden ≥10 min or clock jump (laptop lid) → full-screen "หน้านี้เปิดค้างไว้นาน" + โหลดหน้าใหม่ / ไว้ทีหลัง (never auto-reloads: unsent text). Pages with state outside the URL register `setStaleReloadUrl()` — chat returns to `/chat?c=<conversationId>` (deep link opens that room). Nothing typed on the page → reloads silently instead of showing the overlay. Push tap: `sw.js` posts `open-url` to the open app (MessageChannel ack, 1.5s fallback navigate) → stale = full load of the target, fresh = soft nav; same-path pages handle `OPEN_URL_EVENT` in place (chat opens the room).
- **รอคำตอบจากผู้ปกครอง** = `chat_pending_items` (topic, due_date, open|done|cancelled, who/when created+closed, optional `source_message_id`) via `/api/admin/chat/pending-items` (actor stamped server-side). Trigger keeps `chat_conversations.open_pending_count/oldest_pending_at` → list badge + "รอคำตอบ" filter (DB-wide, oldest wait first) ride the conversations realtime feed. UI `components/chat/pending-items.tsx`: panel card (presets, history, reopen) + amber strip above composer; hover our message → "รอคำตอบ"; open item shows "ผู้ปกครองตอบแล้ว" when an inbound arrived after it — never auto-closed (migration `20261207_chat_files_and_pending_items`).
- Conversation search is 2-step: in-memory over loaded rows first, then DB on demand. Name/phone via "ค้นหาเพิ่มเติมในฐานข้อมูล" button (`searchConversations`); tag filter auto-queries DB (`getConversationsByTags`, `.overlaps`). Picking a DB-only result fetches+adds it to the list.
- **Course funnel + ad source (Dec 2026, migration `20261207_chat_funnel`):** stage is computed in SQL `chat_funnel_rows` (internal) from real data — family = contact.parent_id + parents.line_user_id + parent_line_recipients, plus trial_bookings phone-digit match → trial_sessions → enrollments → classes. Order: new → interested → trial_booked → trial_attended → enrolled (unpaid) → paid → ending (class ends ≤30d, nothing after) → renewed; exits not_interested / unreachable / no_show. Admin sets only `chat_conversations.funnel_manual` (interested|not_interested|unreachable) + `funnel_interest_subject_ids`; a manual exit loses to any newer data event. Staff RPCs `get_chat_funnel(ids)` / `get_chat_funnel_ids(stage,campaign,limit)` / `get_chat_ad_campaigns()`; write via `/api/admin/chat/funnel`. Labels/tones in `lib/chat/funnel.ts`, UI in `components/chat/funnel-panel.tsx` (FunnelPill, AdBadge, AdReferralCard above the thread, FunnelCard in the side panel). ⚠️ Most FB chats are not linked to a parent/phone → stay "ทักเข้ามา" until a trial/enrollment is made for them.
- **Ad pictures are copied to our storage** (`chat-media/ads/<ad_id>.<ext>`, `persistAdImage` in `lib/fb/ad-referral.ts`) — fbcdn `photo_url`/`video_url` expire; video ads have no photo_url so it falls back to Marketing API `creative{image_url,thumbnail_url}`. Backfill: `scripts/backfill-ad-images.ts`.

## PWA + Web Push (Dec 2026, port of aoocommerce — blueprint `aoo-techstack/pwa-push/PWA-PUSH.md`)
- Installable: `app/manifest.ts` (start `/dashboard`) · icons `public/icons/*` from `scripts/generate-pwa-icons.mjs` (needs `sharp`, not a dependency — run with sharp from another project) · `appleWebApp` in root layout · `public/sw.js` = push + notificationclick ONLY (no offline cache) · middleware matcher excludes `sw.js` + `manifest.webmanifest`.
- Devices: table `push_subscriptions` (one row per endpoint, `admin_user_id`, service role only) via `/api/push/subscribe` (POST/DELETE, requireStaff) · `/api/push/test`. Browser side `lib/push/client.ts` (state machine incl. `ios-needs-install`; `ensurePushSubscription()` silently re-subscribes on app open).
- **Sending = `notifyStaff({ branchIds, push, bell? })` (`lib/server/staff-notify.ts`) only** — active super_admin + branch_admin of those branches (empty branch_ids = all); `bell` also inserts `notifications` rows (user_id = auth user id) for the top-bar bell. Fire-safe, awaited (Vercel freezes after the response). Low level `sendPushToAdmins` (`lib/server/push.ts`) deletes 404/410 endpoints.
- Triggers today: inbound chat (`processInboundMessage`, tag per conversation → `/chat?c=`; LINE groups only when they call us — @OA (`isSelf`), @All, @ an active teacher's LINE id, or แอดมิน/admin in the text: `groupCallsUs`, mentions kept in message metadata, owner 9 Dec 2026) · new online trial booking (`/api/liff/trial-booking` → bell + push → `/trial/<id>`, notification_type `trial_booking`).
- **App-icon number** = one definition `lib/push/badge.ts` `countBadgeChats` = SQL `count_chat_waiting(3)` (1:1 rooms whose last message ≤3 days is inbound + `chat_message_needs_reply` = waiting for OUR reply, not "unread"; falls back to unread rooms if the RPC is missing — migration `20261208_chat_waiting_badge`) + unread bell rows. Server sends it with every push (`badge` field, `sw.js` setAppBadge); bell re-syncs via `syncAppBadge` when chat/bell changes. iOS: installed app only.
- Bell = `components/layout/notification-bell.tsx` (list + "แจ้งเตือนบนเครื่องนี้" switch, polls 60s). The old in-layout bell read an empty table.
- Env (local + Vercel): `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (https/mailto URI). Missing → push silently skipped. Subscriptions are per origin: install from the real domain only.

## LINE Display Name & Parent ↔ Chat Linking (Jun 2026)
- `parents` table has **NO `updated_at` column** — never write it in parents updates (silently broke `linkParentToLine` before). Migration `20260606_add_parent_line_display_name` added `parents.line_display_name`.
- Parent LINE identity split: `parents.display_name` = entered name; `parents.line_display_name` = real LINE profile name; `parents.picture_url` = avatar. `mapToParent` in `lib/services/parents.ts` maps all three.
- Real LINE name/avatar live in `chat_contacts.display_name`/`avatar_url` (keyed by `platform_user_id` = LINE userId).
- Auto-link `chat_contacts` ↔ `parents` by LINE id (both directions): webhook `findOrCreateContact` on new contact, `linkParentToLine` on LIFF register, `linkContactToParent` syncs name/avatar onto parent.
- `get_daily_timetable` RPC returns `teacher_image` = `COALESCE(teachers.profile_image, Google avatar via admin_users→auth.users)` and `total_sessions`.

## Attendance ("เช็คชื่อ") System
- Detailed checker is a shared component `components/attendance/attendance-checker.tsx` (`<AttendanceChecker classId scheduleId onSaved onCancel showHeader>`) — used by both the full page `app/(admin)/attendance/[classId]/[sessionId]/page.tsx` and the modal.
- `components/attendance/attendance-dialog.tsx` — opened from `/attendance` list (row/จัดการ click), starts at the selected date's session; "เลือกคาบอื่น" switches to a session-picker view inside the same modal. Pass `scheduleId` = `cls.todaySchedule.id` (already on the list row).
- Save logic centralized in `saveAttendanceWithMakeup()` (`lib/services/attendance.ts`): saves attendance + auto creates/cancels makeup per settings (`getMakeupSettings` → `allowMakeupForStatuses` default `['absent','sick','leave']`, `autoCreateMakeup`, `makeupLimitPerCourse`).
- Status meaning: present/late = attended (NO makeup, shows Teacher Feedback shown to parents); absent/leave/sick = makeup auto-created (differ only by recorded reason). UI status order: มา/สาย/ขาด/ลา/ป่วย.
- Dashboard modal also checks attendance inline: regular class → full checker; makeup/trial → quick มาเรียน/ขาด (`recordMakeupAttendance` / `updateTrialSession`).
- **Teacher feedback + photos (Jun 2026):** `AttendanceChecker` shows a feedback textarea + 1 photo (present/late students). Photos are resized client-side (`lib/utils/image.ts` `resizeImageToJpeg`, canvas→JPEG, iPhone-safe), **staged in memory only** and uploaded **on save** (bucket `attendance-photos`, public). Don't upload on add. Stored in `attendance.photos text[]` (migration `20260608_attendance_photos`).
- On save, `saveAttendanceWithMakeup` snapshots old feedback/photos and enqueues a LINE notification **only for students whose feedback/photos changed** (no spam; re-edit re-sends) → see LINE Notification Queue below.
- Admin `/attendance` list status badge colors: green=มาครบ, yellow=มาไม่ครบ, orange=ขาดหมด, red=ยังไม่เช็ค ("came" = present+late). Shows the substitute teacher's name (not just a "แทน" badge) via `actualTeacher` resolved from `cls.todaySchedule.actualTeacherId`.
- Teacher class filter MUST use `adminUser.teacherId` (the linked `teachers.id`), NOT `adminUser.id` — they differ for newer teacher accounts. Using the wrong id shows 0 classes + infinite spinner.

## Executive reports (เมนูกลุ่ม "ผู้บริหาร", super_admin only — Oct 2026)
- `/reports/business` **รายงานผู้บริหาร** ← RPC `get_business_dashboard(p_from,p_to)` (migration `20261009_business_dashboard_rpc`, live ไม่มี cache). ยอดขาย = `collected + unpaid + unrecorded` จากคอร์สชุดเดียวกัน (บวกกันพอดี); "รับเงินจริง" = payment_transactions ตามวันรับเงิน (คนละฐาน). ครอบครัวใหม่รวมทุกสาขาใช้ `familiesAll`/`newFamiliesInRange` (บวกรายสาขาจะนับซ้ำ).
- ส่วน **คลาสเรียน** (`components/reports/executive-classes.tsx`): snapshot วันนี้ กำลังเรียน/กำลังจะเริ่ม 60 วัน (ป้ายแดงถ้าต่ำกว่า min_students)/จบเดือนนี้ + เปิดใหม่รายเดือน (เทียบเดือนก่อน & ปีก่อน — series ย้อน 12 เดือนก่อน p_from) + อัตราเต็มห้อง + **อัตราเรียนต่อ** (จบคลาสแล้วลงคลาสอื่นเริ่มใน -30/+60 วัน). นักเรียนต่อคลาส = enrollments ไม่ dropped (อย่าเชื่อ `classes.enrolled_count`). + **ยอดขายต่อคลาส** (revenue ÷ คลาสที่เปิด), **รายได้ล่วงหน้า** (`forwardRevenue` = คลาสยังไม่เริ่ม), **เด็กเสี่ยงเลิกเรียน** (`atRiskStudents` = enrollment active ในคลาส started ที่ ≥2 คาบล่าสุดที่เช็คชื่อไม่ได้มา).
- **Conversion** (shared with `/followups`) = trial `attended` แล้วครอบครัว (เบอร์ digits-only `trial_bookings.parent_phone = parents.phone`) มี enrollment ไม่ dropped ในวันทดลองหรือหลังจากนั้น หรือ `trial_sessions.converted`. ช่อง converted/สถานะ booking แอดมินแทบไม่กด — ห้ามใช้เป็นตัวนับหลัก.
- `/reports/payment-gaps` **ยอดที่ยังไม่ได้ลง** ← `get_payment_gaps()`: enrollment `payment_status='paid'` แต่ `paid_amount < final_price` (78 รายการ ฿1.83M ข้อมูลเก่า เมืองทองฯ — **owner confirmed paid 1 Jan 2027 → `20270103_data_old_courses_paid`**) + ค้างชำระจริง.
- `/reports/usage` **สถิติการใช้งาน** ← `admin_page_views` (admin layout POST `/api/admin/track-view` ทุกการเปิดหน้า, จัดกลุ่มตาม `menu_href` ไม่ใช่ชื่อเมนู) → `get_menu_usage(p_days)`. ใช้ตัดสินใจตัด/ย้ายเมนูรายงาน (รอสถิติ 2–4 สัปดาห์จาก 9 ต.ค. 69).
- **`/followups` ติดตามลูกค้า** (เมนูหลัก ใต้ แชท · super_admin + branch_admin, API `/api/admin/followups` clamp สาขา): 3 งาน — ทดลองแล้วหาย (`get_trial_followups`) / เสี่ยงเลิกเรียน (`get_at_risk_students`, ขาดติดกัน ≥N คาบที่เช็คชื่อ) / จะจบคอร์ส (`get_ending_students`, คลาส started จบใน N วัน, `renewedTo` = ลงต่อแล้ว). บันทึกผลลงตารางเดียว `customer_followups` (kind+ref_id+**episode**: trial=session id, at_risk=วันเริ่มขาดรอบนี้, ending=วันจบคลาส) → สถานะ ยังไม่ติดต่อ/ติดต่อแล้ว(+เหตุผล)/ติดต่อไม่ได้, รอบใหม่ = กลับเป็นยังไม่ติดต่อ. รายงานผู้บริหารมีการ์ดสรุป "ยังไม่ติดต่อกี่คน" (`components/reports/executive-followups.tsx`). migration `20261010_customer_followups`.
- "Trial then gone" list lives only on `/followups` (`get_trial_followups(p_branch_ids uuid[], p_days)`, one row per child per booking, cancelled/converted bookings left out); the duplicate tab on `/trial` was removed 30 Dec 2026.
- **Trial contact log + enrolled hint (9 Dec 2026)**: notes per booking in `trial_contact_logs` (`/api/admin/trial/contact-logs`, `components/trial/contact-log.tsx` — `realContactNote()` hides the old walk-in filler `Walk-in - ติดต่อโดยตรง`). Bookings at `completed` whose family (phone match) enrolled after the trial come from RPC `get_trial_enrolled_after` (`/api/admin/trial/enrolled-after`, `components/trial/enrolled-after.tsx`) → status cell shows "ลงคอร์สแล้ว" + courses, primary icon = confirm → `converted`. Never auto-converted (owner chose confirm, 9 Dec 2026: family-level match counts siblings).
- `/reports/chat-funnel` **กรวยขายจากแชท** (super_admin) ← `get_chat_funnel_report(p_from,p_to)` via `/api/admin/reports/chat-funnel`: chats started in range grouped by first-touch ad campaign → ad, counted per stage + revenue after chat.
- `/reports/chat-admins` **ประสิทธิภาพแอดมินแชท** + `/reports/chat-export` **Export แชทให้ AI** (super_admin, Dec 2026, port of aoocommerce /reports/chat-admins) ← migration `20261208_chat_admin_performance`: `chat_reply_turns(from,to,channels)` = one definition of a turn (customer burst → first outbound after it; LINE groups skipped; non-admin outbound <1 min = auto-reply) · `chat_message_needs_reply(type,content)` = closing words/stickers/emoji → "ไม่ต้องตอบ" not missed · missed is charged to the admin who last answered that room (else `assigned_to`) · reply time counts **business hours only** (`settings.key='chat_hours'` {open,close,days dow 0=Sun}, edited from the clock button on the report → `PUT /api/admin/chat/hours`; `chat_business_seconds()`; no row = wall clock) · `chat_messages.platform_message_id` is UNIQUE (partial, migration `20261208_chat_message_unique_mid`): inbound webhook retries are dropped, our /chat send merges into an echo that landed first (aoocommerce pattern, `insertOutboundMessage`), echoes never overwrite (`mergeOnConflict:false`) · `get_chat_admin_report` (one jsonb: summary/admins/hours/weekdays) · `get_chat_missed_turns` · `get_chat_export` (transcripts; customers anonymised + phone/email masked in the route unless names=1). Who answered = `chat_messages.sender_id` = `admin_users.id` — `/api/admin/chat/send` now always stamps the signed-in admin + real name (never client-supplied).
- ⚠️ **Replies made outside /chat are invisible**: LINE OA Manager replies never reach the webhook; FB page was never subscribed to `message_echoes` (app + page both lack it; FB webhook now skips echoes of our own sends by app_id/mid — enable echoes only after that code is on production). Last 60 days = ~0 outbound rows → the report only becomes meaningful once the team answers from /chat (page shows an amber warning when <20% of turns have a seen reply).

## Student photos (private, 9 Dec 2026)
- Bucket `student-photos` is PRIVATE (owner: children's photos never public). `students.profile_image` stores the storage PATH, not a URL. Upload/delete `POST|DELETE /api/admin/students/[id]/photo`; read via `POST /api/admin/students/photo-urls` (signed 1h, one storage call). Client `lib/student-photos.ts` batches + caches in memory (never Web Storage); `StudentInfo` resolves paths itself, raw `<img>` must use `StudentPhotoImg`.
- "Needs a photo" = active student, no photo, enrolled in a class not completed/cancelled with end_date ≥ today → RPC `get_students_needing_photo(p_date, p_branch_ids, p_teacher_id)` (migration `20261209_student_photos`) → dashboard `PhotoTodoCard` (kids attending today), `/students?photo=missing`, `StudentPhotoNudge` in the attendance checker.

## Student allergies (9 Dec 2026)
- `students.allergies` is free text; "ไม่มี", "-", "No", "ไม่แพ้…" are NOT allergies → always go through `allergyText()` (`lib/allergy.ts`) in TS and `public.allergy_text()` in SQL (same regex — change both). List page `/students/allergies` (active students, `?q=`).
- Daily alert `AllergyTodayList` (`components/dashboard/allergy-today-card.tsx`) = a tab of `CareTabs` on the dashboard (branch, selected date) and `/teacher` (that teacher's sessions) ← `/api/admin/students/allergy-today` → RPC `get_allergy_students_on(p_date, p_branch_ids, p_teacher_id)` (regular sessions minus leave + scheduled makeups; migration `20261209_allergy_today`). Trial kids are not covered (no students row).

## Billing (1 Jan 2027)
- `/billing` = bills to schools/companies + courses with a balance; `/billing/documents/[kind]` = every issued paper, `/billing/quotations`, `/billing/payouts` (overseas transfers, `vex.trip_payouts`, `lib/server/payouts.ts`, records only). Money in/out of a bill or course goes only through `lib/server/billing.ts` (`PAYMENT_SOURCES` adapters → SQL functions: payment + document + balance in one transaction), never an insert into `payment_transactions` from the browser. Totals: `lib/billing/totals.ts` only. UI: `ReceivePaymentDialog` for all sources (bill, enrolment, trip: a confirmed trip slip also goes through billing).
- One form for every kind: `components/billing/bill-form.tsx` + `FORM_KINDS` (`lib/billing/labels.ts`); tax invoice/receipt/deposit = `billing_create_paid` (bill + money + paper in one transaction). Company ↔ branch: `CompanyFields`/`CompanyFilter`/`useBillingCompany`, scoped on the server by `companyOptions()`.
- Money going back = `refundPayment` (`lib/server/billing.ts`, `refund` in each `PAYMENT_SOURCES` adapter) + `RefundDialog` for bill, course and trip; the SQL splits it over the papers (tax invoice → credit note, receipt → refund note). Never a negative payment row by hand. Trips: `vat_mode` default `exclusive`, VAT only in `priceTrip`. Overseas transfers: `pp36` states in `PP36_STATES`. `wrongHolders()` + `AccountHolderNotice` = bank account not in the issuing company's name.
- Accounting has its own sidebar: a group with `ownSidebar: true` in `app-menu.ts` takes over the sidebar on its pages ("เมนูหลัก" goes back).
- Printing: map in `components/invoices/document-data.ts`, one template `document-template.ts`, `useDocumentPrint()` + `<PrintDialogs>`.

## Teacher Home Page (`/teacher`)
- One-stop page for `role=teacher`: today's classes + makeup + trial, with per-card **check-in button** (opens shared `AttendanceDialog`) and **open-slide button**.
- Data via RPC `get_teacher_daily_schedule(p_teacher_id, p_date, p_branch_id)` (migration `20260608_teacher_daily_schedule_rpc`). Honors `COALESCE(class_schedules.actual_teacher_id, classes.teacher_id)` so **both teacher-change cases** (per-session substitute + permanent `changeClassResources`) show up on the right teacher's page after refresh.
- RPC returns `subject_id`, `total_sessions`, `material_id`. Slide link = match `teaching_materials` by `subject_id` + `session_number` (active only); makeup resolves the session from `original_schedule_id`. Button → `/teaching/slides/{subjectId}/{materialId}`; disabled "ยังไม่มีสไลด์" when no `material_id`.
- **`CareTabs` (`components/dashboard/care-tabs.tsx`, owner 9 Dec 2026)** = ONE box "เด็กที่ต้องดูแล" with tabs แพ้ · ต้องถ่ายรูป · วันเกิด (each list = `AllergyTodayList`/`PhotoTodoList`/`BirthdayList`, reports its count via `onCount`; empty tabs hidden, box hidden when all empty, allergy opens first). Dashboard = all 3, `/teacher` = `showPhoto={false}`. Never stack them back as separate cards.
- **Birthday list is shared** (`components/dashboard/birthday-card.tsx` `BirthdayList`): dashboard = branch from context; `/teacher` passes `teacherId` → RPC `get_upcoming_birthdays(p_branch_id, p_days, p_teacher_id)` keeps only that teacher's sessions (migration `20261209_upcoming_birthdays_teacher_filter`).
- **Layout (owner 9 Dec 2026)**: header → monthly KPI (`TeacherKpiSummary`) → day stats → birthdays → selected day full cards → next 6 days compact (`UpcomingDays`, click a day = jump) → `TeacherKpiAdvice` last. 7 days come from ONE RPC `get_teacher_schedule_range(p_teacher_id, p_from, p_days, p_branch_id)` wrapping `get_teacher_daily_schedule` (migration `20261209_teacher_schedule_range_rpc`). Teacher birthdays = classes the teacher owns or a session they substitute.
- **"ผลงานของฉัน"** (`components/teacher/my-kpi-card.tsx`) ← `GET /api/teacher/my-kpi?month=` = the teacher's own row of `get_teacher_monthly_report` (same numbers as /reports/teacher-monthly). KPI types, `grade()` and `teacherAdvice()` (what to fix, worst first) live in `lib/teacher-kpi.ts` — one definition for both pages. Session chips jump the page to that day.
- **Executive view (Dec 2026)**: super_admin opens `/teacher` (menu ผู้บริหาร → หน้าครู, route rule teacher+super_admin) and picks a teacher with shared `TeacherSelect` (`components/ui/teacher-select.tsx`, avatars via `TeacherAvatar` + `FormSelect` option `icon`). APIs take `teacherId` only from super_admin (`resolveViewTeacherId` in `lib/server/teacher-self.ts`); others always get their own.
- Sidebar: `ลาและชดเชย` (`/makeup`) and `คลาสเรียน` (`/classes`) are hidden from `role=teacher` (`requiredRole: ['super_admin','branch_admin']`). Menu-only for these two — not in `lib/auth/route-access.ts` (reports/accounting/users/executive ARE route-guarded).

## LINE Notification Queue (outbox) — central LINE noti
- All new LINE notifications go through an outbox: table `line_notification_queue` (migrations `20260608_line_notification_queue` + `_generalize`). Columns: `type` (feedback|makeup|custom), `schedule_id`/`student_id` (feedback), `ref_id`+`payload` (generic), `status` (pending|sent|failed), `retry_count` (max 5). RLS on, service-role only. Whitelisted in `ALLOWED_TABLES`.
- Enqueue = reliable awaited `adminMutation` insert (so it can't be lost). Processor `lib/supabase/services/line-queue.ts` `processLineQueue()` dispatches by type, sends via LINE push (text + image), marks sent/failed, retries. **feedback rows also `logNotification(...)`** so they appear in the log page.
- Triggers: immediate best-effort `POST /api/admin/notifications/process` (fire-and-forget after save) + hourly safety-net cron `GET /api/cron/process-line-queue?secret=<CRON_SECRET>` (registered on cron-job.org). Sends are NOT real-time-guaranteed but never lost (cron drains pending).
- Makeup "scheduled" notification now enqueues `type:'makeup'` (was broken Firebase). Cron reminders (class/makeup-reminder/event/payment ทุกวันจันทร์) send directly server-side — fine, already working.
- Settings toggle `enableFeedbackNotifications` (LINE settings → การแจ้งเตือนอัตโนมัติ, sub-toggle under `enableNotifications`); processor skips feedback when off.
- **แจ้งเตือนครู (18 ส.ค. 26)**: cron `/api/cron/reminders` **Part 6** = สรุป "ตารางพรุ่งนี้" ให้ครูทุกคน **ข้อความเดียวครบ 4 ประเภท**: คลาสปกติ (+**รายชื่อคนลา** = makeup_classes pending|scheduled ผูกกับคาบนั้น, กติกาเดียวกับ get_class_reminders) / เรียนชดเชย (`makeup_teacher_id`) / ทดลองเรียน (`trial_sessions.teacher_id`) / **ซ้อม VEX** ของทีมที่ครูดูแล (`vex.practices` + `vex.teams.coach_teacher_id`, group เป็นรายทีม+ช่วงเวลา พร้อมรายชื่อเด็ก) — `lib/supabase/services/teacher-digest.ts` + RPC `get_teacher_daily_digest(p_date)` (migrations `20260818_teacher_daily_digest_rpc` → `_add_makeup_trial`); ครูสอนแทนใช้ `actual_teacher_id`. **การเตือนซ้อมล่วงหน้าไม่ส่งแยกแล้ว** (cron Part 6 เดิมถูกยุบเข้ามาที่นี่) เหลือเฉพาะ `notifyCoachPractice` ที่ยิงทันทีตอนอนุมัติ/นัดซ้อม. RPC กรองในตัว: ครู `is_active` + `line_user_id ~ '^U[0-9a-f]{32}$'` → ครูที่ยังไม่ผูก/ลาออกไม่ได้รับ, ครูที่พรุ่งนี้ไม่มีคลาสก็ไม่ได้รับ. ส่งเป็น **Flex bubble** (header สี `#f05a5a` เดียวกับ classReminder ของผู้ปกครอง, การ์ดต่อคลาส: เวลา/ครั้งที่ · วิชา · สาขา-ห้อง · จำนวน · ลา สีส้ม) + altText ตัด 400 ตัว.
- **`enqueueLineMessages(lineUserIds, messages)` / `enqueueLineText(ids, text)`** (`lib/supabase/services/line-queue.ts`) = helper กลางสำหรับ sender ที่ประกอบข้อความเอง — insert คิวแถวละผู้รับ + ยิง `processLineQueue()` ทันที (cron รายชั่วโมงเป็นตาข่ายรอง). VEX practice + teacher digest ใช้ตัวนี้ ห้ามเขียน insert คิวเองซ้ำ.
- **เช็คว่าใครแอด LINE OA แล้ว (18 ส.ค. 26)**: ผูก LINE ≠ ส่งถึง — ถ้าไม่ได้แอด OA (หรือบล็อก/ลบเพื่อน) push เงียบหายโดยไม่มี error ที่มองเห็น. เช็คได้ทางเดียวคือ `GET /v2/bot/profile/{userId}` → 200 = เพื่อน, 404 = ไม่ใช่ (`lib/line/friendship.ts` — คืน `unknown` เมื่อเช็คไม่ได้ **ห้ามตีความว่าไม่เป็นเพื่อน**). แคชผลไว้ที่ `parents.line_friend_state` (migration `20260818_line_friendship_cache`) เพราะหน้ารายชื่อมี 200+ แถว ยิงสดไม่ไหว — อัปเดตโดย cron Part 8 (`scanParentFriendship`, ยิงทีละ 8 กัน rate limit) + ปุ่ม "ตรวจสอบสถานะ LINE" ในหน้า `/parents`. UI: การ์ดสถิติ "ยังไม่แอด LINE OA" + ป้ายแดง "ยังไม่แอด" ใต้ไอคอน LINE ในตาราง (เฉพาะ `not_friend` เท่านั้น — null/unknown ไม่ติดป้าย). ครูใช้กลไกเดียวกันในหน้าบังคับ (`line-gate.tsx` ขั้น 2).
- **Notification logs view = Reports menu → "Notification Logs" (`/reports/notification-logs`)**, NOT under Settings.
- LIFF parent "Teacher Feedback" page `/liff/feedback` reads via server route `POST /api/liff/feedback` (service role, avoids LIFF RLS issues), shows feedback text + photos.

## Multi-recipient LINE Noti (พ่อ+แม่) + Secondary LIFF Accounts (Jul 2026)
- ตาราง `parent_line_recipients`: ผู้รับ LINE เพิ่มเติมของครอบครัว (invite token → ตอบรับ). `parents.line_user_id` ยังเป็นผู้รับหลัก. RLS service-role only, whitelisted ใน ALLOWED_TABLES.
- **กติกา: sender LINE ตัวใหม่ทุกตัวต้อง fan-out ผ่าน `getParentLineIds(parentId, primaryLineId)`** (`lib/supabase/services/line-notifications.ts`) — ห้ามส่งหา `parents.line_user_id` ตรง ๆ. **Fan-out ครบทุกตัวแล้ว (29 ก.ค. 26)**: class-reminder (cron+RPC), makeup, feedback (ผ่าน `line-queue.ts` — สร้าง payload เองไม่ได้ใช้ sendFeedbackNotification), schedule-change, payment-reminder, VEX practice (`lib/vex/notify.ts` — enqueue คิว custom แถวละผู้รับ), trial confirmation/reminder, event reminder (trial/event ใช้ `getParentLineIds(undefined, lineId)` — คนจองที่ไม่มี parents row ได้ id เดียวเหมือนเดิม). ข้อยกเว้นเดียว: แชท (1:1 conversation ไม่ใช่ noti). ทวงค่าเรียน: cron Part 5 ส่งทุก**วันจันทร์** (เวลาไทย) ให้ enrollment active ที่ค้างชำระ (`final_price − paid_amount > 0`) ของคลาส published/started, กันซ้ำ 6 วันผ่าน notification_logs (`student_id`+`class_id`), ข้อความใช้ชื่อวิชา+ยอดค้าง (ไม่มี due date — `sendPaymentReminder` dueDate เป็น optional). แจ้งเปลี่ยนตาราง: route `/api/admin/notifications/schedule-change` (requireStaff) แจ้งผู้ปกครองทุกคนในคลาส — ผูกกับ "ลายกคลาส"/"ยกเลิกการเลื่อน" ใน `lib/services/classes.ts` (`notifyScheduleChange` fire-and-forget). Log แยกรายผู้รับใน notification_logs (คนที่ 2+ ติดป้าย "ผู้รับเพิ่มเติม").
- เชิญ: LIFF โปรไฟล์ (shareTargetPicker → line.me/R/share → clipboard) หรือหน้าแอดมินผู้ปกครอง (`components/parents/line-recipients-card.tsx` — copy link + QR; ปุ่มแชร์ desktop ใช้ไม่ได้ ถูกถอดแล้ว). ตอบรับผ่าน `/liff?recipientInvite=<token>` — หน้า home ต้อง accept ให้เสร็จ**ก่อน**โหลดข้อมูล (เคยแข่งกันแล้วแว้บ "ยังไม่ได้ลงทะเบียน"), กดลิงก์ซ้ำ = เข้าแอปเงียบ ๆ (ลิงก์คือทางเข้าเดียวของผู้ถูกเชิญ).
- **Account รอง** ใช้ portal ได้เต็ม (ดูตาราง/feedback/แจ้งลา) ผ่าน `resolveFamilyLineId()`/`getParentByLine()` fallback ใน `liff-data.ts` — RPC เดิมไม่ถูกแก้. โปรไฟล์ read-only (`viewerIsSecondary` จาก `/api/liff/profile`): ซ่อนแก้ไข/เพิ่มนักเรียน/จัดการผู้รับ. จัดการผู้รับ = account หลัก + แอดมินเท่านั้น.
- **Account รอง = "ผู้ปกครองร่วม" ใช้ระบบได้เต็ม (24 ส.ค. 26)**: ดูตาราง/feedback/**แจ้งลา+ยกเลิกลา**/รายงานนักเรียน ได้เหมือน account หลัก (ผ่าน `getParentByLine` fallback) — จำกัดเฉพาะ **ข้อมูลครอบครัว** (แก้โปรไฟล์หลัก/เพิ่มนักเรียน/จัดการผู้รับ) ที่ยังเป็นของ account หลัก. `parent_line_recipients` เก็บ `full_name`/`phone`/`email` ของผู้รับเอง — กรอกในหน้าโปรไฟล์ LIFF (`scope:'recipient'` ที่ `/api/liff/profile-update` → `updateRecipientSelf`), ฟอร์มเปิดเองถ้ายังไม่มีเบอร์, ตอบรับคำเชิญเสร็จเด้งมากรอก; การ์ดผู้รับฝั่งแอดมินโชว์เบอร์/อีเมล + เตือนถ้ายังไม่กรอก.
- **`makeup_classes.requested_by` เป็น uuid** — โค้ดเก่าเขียนสตริง `'parent-liff'` ลงไป ทำให้ **แจ้งลาผ่าน LIFF พังทุกครั้ง** (0 ใบลาใน DB จนถึง 24 ส.ค. 26). ช่องทาง+ผู้กดอยู่ที่ `requested_via` ('liff'|'admin'|'attendance') + `requested_by_line_id`/`requested_by_name`/`requested_by_role` ('primary'|'secondary') — เช็ค "ลาเอง" ด้วย `requestedVia === 'liff'` **ห้าม** เทียบ requestedBy กับสตริงอีก. RPC `get_liff_makeup` ส่ง `requestedVia/requestedByName/requestedByRole` กลับมาแล้ว.
- **ลิงก์ทีมแบบเก่า (`/team/...`) พาเข้าแอปผู้ปกครองแล้ว (30 ส.ค. 26)**: ถ้าคนเปิดเป็นผู้ปกครองที่ลงทะเบียนแล้ว (รวมผู้ปกครองร่วม) → `components/vex/portal-redirect.tsx` พาไป `/liff/team`; คนที่ยังไม่ลงทะเบียนยังใช้หน้าเดิมได้. **`getVexParentByLineId` ต้อง fallback ไป `parent_line_recipients` ด้วย** — เดิมเช็คแต่ `parents.line_user_id` ผู้ปกครองร่วมเปิดลิงก์ทีมแล้วโดนไล่ให้ "ลงทะเบียนใหม่" ทุกครั้ง → กดสมัครซ้ำ = **ได้นักเรียนซ้ำเพิ่มทุกรอบ** (บ้านหนึ่งได้ลูกซ้ำ 5 แถวใน 1 เดือน). `registerParentWithStudent`/`createStudentForParent` มี `findExistingStudent` (ชื่อเล่น+วันเกิด) กันซ้ำแล้ว.
- **`liff_activity_log`** = ใครทำอะไรผ่าน portal (`leave.request`/`leave.cancel`/`profile.update`/`recipient.update`) พร้อม actor name + LINE id + role — service-role only, เขียนผ่าน `logLiffActivity()` ใน `liff-data.ts` (best-effort, log พังห้ามทำรายการหลักพัง). ยกเลิกลา = ลบแถว makeup ทิ้ง → log คือร่องรอยเดียวที่เหลือ.
- **LINE push ไม่ถึงคนที่ยังไม่เพิ่มเพื่อน OA** — หน้า home มีแบนเนอร์ชวนแอด (`liff.getFriendship()` + `/api/liff/oa-info` ดึง add-friend URL จาก bot/info, cache 1 ชม.).
- **LIFF id ต้องมาจาก `lib/line/liff-id.ts`** (env `NEXT_PUBLIC_LIFF_ID` ไม่ได้ตั้งทั้ง local/Vercel — fallback hardcode `2007575627-GmKBZJdo`) — สร้าง URL จาก env ตรง ๆ เคยได้ลิงก์เชิญพัง `liff.line.me/?...` มาแล้ว.

## Auth / Login
- **No middleware / `proxy.ts`** (removed 1 Jan 2027, ran on every request and ate the Vercel Active CPU quota): the login lives in localStorage, never in cookies, so there is no session to refresh there. Guards = admin layout + each API route. Do not add one back for auth.
- **Google-only login.** Email/password form is hidden behind `SHOW_PASSWORD_LOGIN = false` in `app/(public)/login/page.tsx` (flip to re-enable). To fully disable, also turn off Email provider in Supabase Auth.
- `useSupabaseAuth`: `signInWithGoogle` (PKCE, redirectTo `/login`), membership guard `enforceAccess` signs out + bounces non-members/inactive. Invite flow at `/invite/[token]`.
- `admin_users.teacher_id` links a login → `teachers` profile; exposed as `adminUser.teacherId`.

## Firebase: fully removed (2026-07-20)
- No firebase dependency in package.json; all former leftovers migrated to Supabase (link-tokens/data-cleaning/factory-reset/useSettings 2026-07-06) or deleted (auth/action page, teacher-migration page, add-rights-dialog 2026-07-20).
- Intentional compat shims that STAY: `user.uid` alias in `useSupabaseAuth`, Firestore-Timestamp handling in `lib/utils.ts` formatDate, BranchContext clearing old non-UUID localStorage ids.
- The working notifier is `lib/supabase/services/line-notifications.ts` (server-side, `createServiceClient`); client code must enqueue/use API routes, not import it directly.

## Dashboard Timetable (Time×Room grid)
- Dashboard also shows upcoming-birthday alerts (RPC `get_upcoming_birthdays`, migration `20260718_upcoming_birthdays_rpc`).
- `components/dashboard/daily-timetable.tsx` — full-width table (`w-full`, room cols `min-w-[150px]`); each cell: subject + `(sessionNumber/totalSessions)` inline, de-emphasised class code, teacher avatar (2-char fallback). makeup/trial show student name in the count slot. Dark-mode variants added.
- `components/dashboard/class-detail-dialog.tsx` — compact date `formatThaiShortDate` ("6 มิ.ย. 69 HH:MM - HH:MM"); change teacher in-place (`change-teacher-dialog.tsx` exports `ChangeTeacherPanel`): per-session via `actualTeacherId` (`updateClassSchedule`) or whole-class via `changeClassResources` from this session onward; warns (not blocks) on teacher conflict via `checkAvailability`.

## Shared UI conventions
- **ห้าม native HTML control/dialog (เจ้าของสั่ง 9 ต.ค. 69)** — `title=`→`Tooltip`, `<select>`→`FormSelect`, date/time input→`DateRangePicker`/`TimeRangePicker`, `<input>/<textarea>`→`Input`/`Textarea` (forwardRef แล้ว — React 18), checkbox/radio→`Checkbox`/`RadioGroup`, `confirm()`→`useConfirm()` (`components/ui/confirm-dialog.tsx`), `alert()`→`toast`. ยกเว้น `<input type="file" hidden>`. รายละเอียด + ของกลางทั้งหมด (`lib/format.ts`, `lib/chart-theme.ts`, `useAdminJson`, `KpiCard`/`ChartCard`/`RateCell`/`Pill`/`StickyBar`/`LoadingOverlay`, class `.num/.pill/.sticky-bar/.loading-overlay`) อยู่ใน `.claude/rules/design-system.md`
- **Security (10 ต.ค. 69)**: ทุก `/api/admin/*` ต้องมี guard (`requireStaff`/`requireSuperAdmin`/`requireStaffScope`/`requireSettingsManager` ใน `lib/server/admin-auth.ts`, รายงานใช้ `requireReportScope` `lib/server/report-scope.ts`) และ client ต้องเรียกด้วย `authFetch` — เคยมี 70 route เปิดโล่ง. RLS: policy ของ `authenticated` ต้องใช้ `(select public.is_staff())` **ห้าม `true`** (Google login เปิดให้ใครก็สมัครได้ → authenticated ≠ staff; migration `20261010_rls_staff_only`). **SECURITY DEFINER RPC ทุกตัว** (12 Dec 2026, `20261212_staff_rpc_guard` + `_teachers_staff_only`): Postgres ให้ EXECUTE กับ PUBLIC เป็นค่าเริ่มต้น → anon key เรียกได้ (เคยหลุดชื่อ+วันเกิดเด็ก, อีเมลทีมงาน, เลขบัญชีครู) — RPC ที่ browser ฝั่งแอดมินเรียกต้อง `perform public.assert_staff();` บรรทัดแรก + `revoke execute … from public, anon`; RPC ที่ server เรียกอย่างเดียว revoke จาก anon+authenticated. LIFF ห้ามอ่าน/เขียน parents/students จาก browser — ผ่าน `/api/liff/*` เท่านั้น (anon policies ถูกถอดใน `20261010_close_anon_pii`).
- **Auth guard**: route guard กลาง `lib/auth/route-access.ts` (admin layout บังคับ — พิมพ์ URL ตรงก็เข้าไม่ได้) + `<RoleGate roles>` ห่อหน้า + API เช็คเองเสมอ (`requireStaffScope` คืน `branchIds` ให้ clamp แอดมินสาขา)
- `components/ui/tooltip.tsx` — Radix tooltip. Use `<Tooltip label="...">{trigger}</Tooltip>` for ALL hover tooltips (NOT html `title`). Ported from aoo-techstack (8 Dec 2026): own portal, no Radix, `display:contents` wrapper → trigger needs no forwardRef; mobile long-press; disabled-able button → `box="inline-flex"`. Pass `label=""` to render children with no tooltip (used for sidebar nav: tooltip only when collapsed).
- **มาตราส่วนคอนโทรล (24 ส.ค. 26): ปุ่ม/ช่องกรอกปกติสูง `h-11` (44px)** ให้พอดีกับตัวหนังสือ 16px — `Button` default `h-11 px-5`, sm `h-9`, lg `h-12`, icon `size-11`; `Input`/`Select`/`FormSelect`/`DateRangePicker`/`TimeRangePicker`/`NumberInput` = `h-11`, `TabsList` = `h-12`. อย่าใส่ `h-7`/`h-8` ทับปุ่มเอง (เจ้าของทักว่า "ปุ่มโดนบีบ" — ของเดิม 40px). `Button` size `sm` is `text-sm` (default size stays `text-base`). เจ้าของอ่านหน้าจอจริงแล้วบ่นบ่อยว่า **เล็กไป** — หน้าใหม่ใช้ default size + `text-base` ไว้ก่อน อย่าใส่ `size="sm"`/`text-sm` เพราะเห็นว่าดูกระชับ
- **No card-in-card (owner 9 Dec 2026, all pages)**: anything that draws its own box (DataTable, KpiCard grid, alert boxes, inner item cards) never sits inside `Card` — Card's `py-6` left an empty band above every wrapped table and doubled phone padding. Titled block = `<Section title count description action>` (`components/ui/section.tsx`, no frame).
- **ปุ่มย้อนกลับ = `<PageHeader backHref="/..." />`** → ลูกศร ghost icon อยู่ **บรรทัดเดียวกับ title** (แบบเดียวกับ `/quizzes/scores`, `/quizzes/categories`) ห้ามวางปุ่ม "กลับ" ลอยเหนือ title (แบบเก่าใน `teaching-materials`/`trial/[id]` เป็นของเดิม อย่าเอาไปทำหน้าใหม่).
- `DateRangePicker` (`mode="single"`) supports `withStepper` → `‹ [picker] ›` prev/next-day buttons; `mode="multiple"` = multi-date selection (used by VEX add-practice).
- **`Skeleton` / `SkeletonText` / `SkeletonRows` / `SkeletonChips` / `LiffPageHeader` (`components/ui/skeleton.tsx`)** — โครงหน้าจอระหว่างรอข้อมูล ใช้แทนสปินเนอร์เต็มจอเวลาสลับแท็บใน LIFF (แท็บล่างกดแล้วต้องเห็นโครงหน้าทันที ไม่ใช่จอโหลดเปล่า). ประกอบให้ใกล้เคียงหน้าจริง (จำนวนแถว/ความสูงพอกัน) ไม่งั้นหน้ากระโดดตอนข้อมูลมา.
- **`StudentBadge` / `StudentChips` (`components/ui/student-badge.tsx`)** — ชื่อเด็กใช้สีประจำตัว (hash จากชื่อ) มี 2 น้ำหนัก `soft` (ป้ายทั่วไป) / `solid` (ตอนถูกเลือก) และ 3 ขนาด sm/md/lg. **แถบเลือกลูกทุกหน้าใช้ `<StudentChips>`** — ห้ามปั้นปุ่มเอง (เดิมหน้าตารางเรียนใช้ Button, หน้าทีมใช้ span → เด็กคนเดียวกันคนละสีคนละทรง).
- `StatusFilterTabs` — shared status-card filter row (ชำระแล้ว/รอชำระ/ยกเลิก/ทั้งหมด style); trial, makeup, and VEX practice pages use it — don't hand-roll status cards.
- `AutocompleteInput` supports `clearOnSelect` (multi-pick mode: picking clears the input, keeps focus for the next search) + `freeInput={false}` to only accept dropdown picks.
- `Popover` (`components/ui/popover.tsx`) **ไม่มี border** (เจ้าของไม่ชอบเส้นขอบ — ใช้ `shadow-lg` แบ่งขอบแทน อย่าเติมกลับ) และระวัง class Tailwind v4-only ใน shadcn ที่ก๊อปมาใหม่ (repo เป็น v3 — `outline-hidden` เคยทำ focus ring ฟ้าโผล่).
- **Phone app shell (30 Dec 2026)**: bottom tabs + `/menu` + sheet dialogs + pull to refresh; menu items live in `components/layout/app-menu.ts` only — rules in `.claude/rules/design-system.md` "Phone app shell".
- Sidebar (`app/(admin)/layout.tsx`): desktop-collapsible to an icon rail (`sidebarCollapsed`, persisted in localStorage); toggle button lives in the top bar.

## LIFF Parent Portal (redesign 31 Dec 2026)
- **Look (31 Dec 2026)**: tabs หน้าหลัก · ตารางเรียน · ผลงาน (`/liff/feedback`) · เพิ่มเติม (NOT a page: `components/liff/more-sheet.tsx` slides up over the current page, one row + one-line explanation each, owner 1 Jan 2027: VEX team (`/liff/team`, only families with a team kid, `useHasTeam`), VEX 3D, VEX Hub, LoopBook → each opens `/liff/apps/<key>` = what it is + way in + `components/liff/app-tour.tsx` (one mock, screens slide sideways, one per swipe however hard, never tied to scroll distance; a phone mock must stay the LAST block of the page, a computer just scrolls with it (arrows/sideways swipe); frame = shared `components/ui/device-frame.tsx` `DeviceFrame` phone (iPhone) | computer, `device` per app in `lib/liff-apps.ts`: VEX 3D = computer; shots 780×1696 with the top 100px left plain for the status bar, computer 1536×960); under the VEX 3D computer sits `RobotDemo` (`components/liff/robot-demo.tsx` + `lib/vex/demo-stage.ts`, data `lib/vex/demo-robot.ts`): turn + 6-step assembly of our example IQ robot, 14 GLBs signed only for registered parents (`/api/liff/vex-builder` action `demo`); words + pictures in `lib/liff-apps.ts`, `public/apps/shots` (demo or public data only); links sent on to a child go through `outsideLink()` so LINE opens Safari/Chrome: Google sign-in fails in LINE's browser. Dialogs of the parent app are bottom sheets on EVERY screen size: `useAppShellViewport({ sheets: 'always' })`, staff = phones only); ครอบครัว (`/liff/profile`) = `ProfileButton` top right of every tab (owner 1 Jan 2027); leave/makeup + `/liff/course/[enrollmentId]` are sub-pages. `components/liff/liff-look.tsx` puts `liff-theme` + `app-sheets` on `<html>` (dialogs = bottom sheets) and mounts PullToRefresh on **`document.body`** (body is the scroller, `document.scrollingElement.scrollTop` is always 0). Shared blocks: `components/liff/parts.tsx` (LiffSection, LiffRow, DateBlock, LiffOptions, LineButton, ManBand), `course-card`/`course-bricks`, `renew-sheet`, `pay-sheet`, `team-next`; classes `.liff-*`, `.course-brick`, `.line-btn`, `.vex-tabs` in globals.css. Man pictures `public/brand/man/` (never mirrored).
- **Courses** `/api/liff/courses` (`liff-courses.ts`, hook `useFamilyCourses`): progress, end date, balance, branch phone + bank account, latest work per kid. Renewing, slips and makeup days are NOT self-service: the sheet writes a message and opens the OA chat (`lib/line/oa-chat.ts`). Leave in the app only up to the day before (server rule); same day = LINE button.
- **Checking without a dev server**: bundle the pages with esbuild + stubs and feed saved JSON of the read-only `liff-data` functions (dev stub needs hostname `localhost`).
Bottom-tab mobile app for parents. Lives in route group `app/liff/(portal)/` (URLs unchanged: `/liff`, `/liff/schedule`, `/liff/feedback`, `/liff/makeup`, `/liff/profile`).
- **Layout** `app/liff/(portal)/layout.tsx`: mounts `LiffProvider` **ONCE** (App Router layout persists across tab switches → LIFF inits once, no re-`updateParent(lastLogin)` per nav) + renders `components/liff/bottom-nav.tsx` (tabs above). Each page renders its own colored header (`bg-primary text-white p-4 pt-6`) with title (+ back via `router.back()` on sub-pages; tabs have no back).
- **Home** = dashboard (`(portal)/page.tsx`): greeting + avatar→profile, pending-makeup alert, next class, latest feedback. Makeup/profile reached from here.
- **Data access (CRITICAL):** LIFF parents auth via LINE, **not Supabase Auth** → browser anon client is RLS-blocked on enrollments/class_schedules/makeup_classes. ALL reads go through **server routes** `app/api/liff/*` (service role) that resolve identity from a **verified LINE ID token**:
  - `lib/line/verify-liff-token.ts` — `resolveLiffUser(req, body)`: verifies `Authorization: Bearer <liff.getIDToken()>` against LINE (`client_id` = numeric prefix of `NEXT_PUBLIC_LIFF_ID` = `2007575627`), caches results 10 min; **falls back to unverified `body.lineUserId`** if no/invalid token (so it works even if `openid` scope is off). ⚠️ every mutation/read body must still send `lineUserId` for the fallback.
  - `lib/line/liff-fetch.ts` — client `liffFetch(path, body)` attaches the Bearer token; use it on every LIFF page (NOT direct Supabase services).
  - `lib/supabase/services/liff-data.ts` — unified server data layer; `getHomeSummary` / `getParentScheduleEvents` / `getFeedbackData` / `getMakeupData` / `getProfileData` each call **ONE Postgres RPC** (`get_liff_home` / `get_liff_schedule` / `get_liff_feedback` / `get_liff_makeup` / `get_liff_profile`) → 1 DB round-trip (was 10–20 sequential queries). RPCs do the JOINs + return JSON (camelCase keys); presentation logic (event colours/status, makeup quota/stats) stays in TS. Mutations: `requestLeave` / `cancelLeave` (+ `updateParentProfile`) with per-student ownership checks. `getPendingMakeupCount` is the only plain query.
- **Client cache** `lib/line/liff-cache.ts`: in-memory (module scope) so switching tabs shows last data instantly then revalidates silently — pages init state from cache and only show the loader when there's no data yet (never `setLoading(true)` on revalidate).
- **เพิ่มกิจกรรมลงปฏิทินเครื่อง**: ไม่มี URL scheme กลางที่พารายละเอียดไปได้ (iOS `calshow:` เปิดได้แค่แอปเปล่า ๆ) → ต้องเสิร์ฟไฟล์ `text/calendar`. `GET /api/calendar/vex-event?id=` คืน .ics (all-day, DTEND **exclusive +1 วัน**, VALARM เตือนล่วงหน้า 1 วัน, พับบรรทัดตาม RFC เพราะชื่อไทย 3 ไบต์/ตัวเกิน 75 octet ง่าย) — ไม่ต้อง auth เพราะ OS เป็นคนโหลด. ฝั่ง UI: iOS ใช้ .ics, ที่เหลือใช้ `googleCalendarUrl()` (`lib/utils.ts`) และ **ต้องเปิดผ่าน `liff.openWindow({external:true})`** เพราะ webview ของ LINE ดาวน์โหลดไฟล์ไม่ได้.
- **แท็บล่างใช้ `components/liff/bottom-tab-bar.tsx` (`<BottomTabBar tabs>`) ร่วมกัน 2 ที่** — แอปผู้ปกครอง (`components/liff/bottom-nav.tsx`) และ /team (`app/team/team-bottom-nav.tsx`); ไฟล์ทั้งสองเหลือแค่รายการแท็บ. แท็บ "ทีม" โผล่เฉพาะบ้านที่มีลูกอยู่ทีม — จำคำตอบใน `localStorage['liff:has-team']` แล้วอ่านคืนใน `useLayoutEffect` (ก่อนวาด) ไม่งั้นจะเห็น 3 แท็บแล้วเด้งเป็น 4 ทุกครั้งที่เปิดแอป.
- **หัวหน้าจอทุกหน้าใช้ `components/liff/page-header.tsx` (`<LiffPageHeader title onBack action />`)** — แถบสีแบรนด์ + **โลโก้ CodeLab สีขาว** (ใช้ `logo-just-logo.svg` + `filter: brightness(0) invert(1)` ไม่ต้องมีไฟล์โลโก้ขาวแยก) + ชื่อหน้า. ห้ามปั้น `<div className="bg-primary text-white p-4 pt-6">` เองอีก (เดิม 7 หน้าเขียนเองทีละที่ ระยะ/ขนาดเพี้ยนกัน).
- **Conventions:** never show class **codes** to parents — show `subjectName` (class `name` is the code, e.g. `VEXIQ1-2026MAY-SUN-MOR2`). Student name → shared `components/ui/student-badge.tsx`. One full-screen loader everywhere: `Loading`/`PageLoading` (logo + "กำลังโหลด...", size `lg`, `z-[60]` so it covers the bottom nav). Parent name is `display_name` (editable) vs `line_display_name` (real LINE name) — shown separately on profile.
- **Gotchas:** `enrollments` has TWO FKs to `classes` (`class_id` + `transferred_from`) → PostgREST `classes(*)` embed is ambiguous, must hint `classes!enrollments_class_id_fkey(*)`. Light theme had `--secondary/--muted/--accent` set to dark navy → outline/ghost buttons flashed dark on press; fixed with a scoped `.liff-theme` override (in `globals.css`, applied on `app/liff/layout.tsx`) — also softens borders for a frame-light look. Marking a session "present" auto-removes its makeup (present = attended), so the dashboard makeup alert is data-driven (0 → hidden).

## VEX Hub link (1 Jan 2027)
- VEX Hub (`~/Projects/codelab/vex-scout`) opens on the right teams when the link carries them: always build it with `vexHubLink(teams)` (`lib/vex/hub-link.ts`). Parents: `/liff/apps/vex-hub` with `useFamilyTeams()` (same request as `useHasTeam`); teachers: `VexHubRow` on `/teacher` ← `/api/teacher/vex-teams` (`vex.teams.coach_teacher_id`).

## VEX Builder is a system of its own (2 Jan 2027)
- Everybody builds at https://vexbuilder.codelabthailand.com (repo `vex-builder`); `/3d` and `/vexteam/builder` only redirect there (`next.config.js`). Addresses: `lib/vex/builder-link.ts`. Nothing was saved by students here before the move.
- Menu "VEX Builder": super_admin → `/vexteam/builder-users` = who signed in there + their right (ซูเปอร์แอดมิน `admin` · ครู `coach` · คนทั่วไป `player` · นักเรียน = came in by PIN, never staff). Rules and data live in that system; our server asks with a note signed by `STUDENT_TICKET_SECRET` (`lib/server/vex-builder.ts`, also the student ticket). Staff first sign in once at `/?staff=1` there (Google is hidden for everybody else).
- The old builder's code below (`app/3d`, `app/api/student/vex`, `app/api/admin/vex/builds`, `components/vex/builder`) is unreachable and waits to be deleted; `lib/server/student-session.ts` `signInStudent` and `vex.students_with_builder` stay in use.

## Students' 3D builder (`/3d`, 1 Jan 2027, replaced: see above)
- Sign-in = `students.student_code` (the real one, "442" = "CL0442") + PIN **we generate** (owner 1 Jan 2027: 6 characters, letters + digits, no 0 O 1 I L, `lib/vex/pin.ts`). Made the first time the parent opens the app (`hooks/useBuilderKids.ts`, shown by `components/liff/builder-code.tsx` on `/liff/apps/vex-3d`, `/api/liff/vex-builder`, SQL `vex.student_pins`); stored readable (`vex.student_logins.pin`, service role only) so parents can always look it up; parents can only ask for a new one. `pin_hash` + `student_pin_set` are left over from the first version, drop later.
- Allowed: active kids with a subject named "VEX" in a class that runs, starts later or ended ≤30 days ago, or in a team of this season → SQL `vex.students_with_builder(ids)`, the only definition. Checked on every request (`readStudent` in `lib/server/student-session.ts`); a new PIN ends old sign-ins.
- Codes run in sequence, so wrong tries are counted in SQL BEFORE the check: 5 per child → 15 min lock, 40 per address per 15 min.
- Same `Builder` component as staff: addresses through `vexApi()` (`lib/vex/builder-api.ts`), never a literal `/api/admin/vex/…` in the builder. Students: own models (`vex.builds.student_id`, max 50) + live central templates to copy; their own go to the centre after a teacher approves (`lib/server/vex-builds.ts`), no file import, drafts keyed per student. Staff list leaves student models out.

## VEX Team Module
- Admin `/vexteam` — sidebar submenu ทีม (admin) / การแข่งขัน / ตารางซ้อม (**ครู role teacher เห็นด้วย, view-only**) / **คำขอซ้อม** (`/vexteam/practices/requests`, admin เท่านั้น, badge ค้างอนุมัติ poll `/api/admin/vex/practices?status=proposed` ทุก 2 นาที + event `vex-practices-changed`), branch-scoped. **`requireViewer`** ใน `lib/vex/api.ts` = staff ทุก role (รวมครู) อ่าน GET practices/teams/events/roster ได้; mutations ยังเป็น `requireAdmin`; หน้า events ซ่อนปุ่มสร้าง/แก้/ลบสำหรับครู.
- ข้อมูลอยู่ใน **Postgres schema แยก `vex.*`** (ไม่ใช่ public) — types/labels ที่ `lib/vex/types.ts`, levels: iq_elem/iq_ms/v5_ms/v5_hs (v5_uni ยังอยู่ใน DB enum แต่ตัดจาก UI). Helpers ใน `lib/vex/`: api, audit (vex.audit_log), notify (LINE), tokens, public-team, team-session, liff-context, event-timeline. API routes ใต้ `app/api/admin/vex/*` (staff) + public team routes.
- **Team portal `/team` = LIFF app ตัวที่ 2** (`NEXT_PUBLIC_VEX_LIFF_ID` = `2007575627-H1S0B2mi`, endpoint `/team`) — `app/team/` มี layout + LiffUpgradeGate (`?li=1` marker) + line-gate + team-bottom-nav; `externalBrowserLogin=false` (ดู memory: liff-login-redirect-traps). ลิงก์ทีม resolve ด้วย **secret token เท่านั้น** — team number ใน slug เป็นแค่ cosmetic (เปลี่ยนชื่อทีมแล้วลิงก์เก่าไม่พัง).
- **ปฏิทินซ้อม = `components/vex/practice-calendar.tsx` ใช้ร่วมกัน 2 ที่** (/team ลิงก์ token + แท็บทีมในแอปผู้ปกครอง `/liff/team`): prop `kids` = เด็ก**ทั้งทีม** (ไว้โชว์ชื่อบนปฏิทิน/ตัวกรอง — ไม่งั้นของบ้านอื่นขึ้นเป็น `-`), `proposableKids` = จำกัดคนที่เสนอซ้อมให้ได้ (ไม่ส่ง = ทั้งทีม ซึ่งเป็นค่าที่ใช้จริงทั้ง 2 ที่ — เจ้าของยืนยัน 24 ส.ค. 26 ว่า **จองแทนเพื่อนร่วมทีมได้**). ฟอร์มเสนอซ้อม**เลือกได้หลายคน × หลายวัน** (ชิป `StudentMultiChips` + ปุ่มทั้งทีม) สร้าง 1 คำขอต่อคนต่อวัน; server กันข้ามทีม (`assertKidInMyTeam`) และแก้/ลบยังทำได้เฉพาะคำขอที่ตัวเองสร้าง. คอลัมน์ปฏิทินต้องมี `min-w-0` (แถบชิปเป็น overflow-x-auto จะดันหน้าล้นขวาบนมือถือ). รายการใต้ปฏิทินแยกเป็นแท็บ รออนุมัติ/อนุมัติแล้ว/ไม่อนุมัติ (ค่าเริ่มต้นเปิดแท็บที่มีของรออนุมัติก่อน).
- ตารางซ้อม: ผู้ปกครอง**จิ้มเลือกหลายวันบนปฏิทิน** (toggle, ไม่ต้องติดกัน) → ฟอร์มเดียวส่งเป็นคำขอแยกรายวัน → สถานะ proposed → แอดมิน อนุมัติ/แก้เวลา+อนุมัติ ("บันทึก + อนุมัติ") → LINE noti; แอดมินเพิ่มซ้อมเอง = auto-approved (`add-practice-dialog.tsx` — ค้นเด็ก, multi-date, ทั้งทีม). **ปฏิทินฝั่ง team เห็นซ้อมของทั้งทีม** (summary API ไม่กรอง parent_id — เคยกรองแล้วบ้านอื่น/แอดมินเพิ่มมองไม่เห็น) แต่แก้/ลบได้เฉพาะของตัวเอง (`viewerParentId` + server เช็ค ownership). การแข่งขันมี RSVP → admin roster page (ทีม×นักเรียน matrix + CSV export); **แอดมินคลิกช่องในตารางเพื่อแก้ RSVP แทนผู้ปกครองได้** (วน ยังไม่ตอบ→ไป→ไม่ไป, optimistic+rollback) ผ่าน `POST /api/admin/vex/events/attendance` (requireAdmin, เช็ค event_levels ตามระดับทีม, stamp `updated_by='แอดมิน <ชื่อ>'`, ไม่ทับ `parent_id` เดิม) — ครูยังดูอย่างเดียว. ฝั่งแอดมิน: `/vexteam/practices` = **ปฏิทิน view** (group ก้อนละทีม — hover/แตะทั้งการ์ดขึ้น NamesPopover รายชื่อครบ; กรองทีมเดียว = ชื่อเด็กล้วน), หน้าอนุมัติแยกที่ `/requests` (การ์ดโชว์ "ส่งคำขอเมื่อ"). **ปฏิเสธต้องกรอกเหตุผล** (`vex.practices.reject_reason`, server 400 ถ้าว่าง) → แนบใน LINE noti + โชว์ทั้งลิสต์แอดมินและหน้า team, ล้างอัตโนมัติเมื่อ revert สถานะ.
- **Engineering Notebook — 2 ลิงก์ต่อทีม**: `vex.teams.notebook_url` = ฉบับกำลังทำ (Canva/Slides), `notebook_submit_url` = ฉบับส่งจริง (PDF บน Drive) — migrations `20260818_vex_team_notebook_url` + `_submit_url`. กรอกในฟอร์มสร้าง/แก้ทีม (zod `.url()`), การ์ดทีมมี 2 ลิงก์เปิดแท็บใหม่ (น้ำเงิน=กำลังทำ, เขียว=ฉบับส่ง) ทีมที่ยังไม่ใส่ขึ้นข้อความเทา "ยังไม่มีเล่มกำลังทำ / ยังไม่ส่ง PDF". **เมนู `EN Submit` (`/vexteam/notebooks`)** = ตารางรวมลิงก์ทุกทีมไว้ copy ตอนกรอกฟอร์มส่ง — แอดมินแก้ลิงก์ inline ได้ในตาราง (PATCH teams ทีละช่อง, Enter = บันทึก, Esc = ยกเลิก) — ช่องที่มีลิงก์แล้ว**ยุบเหลือปุ่มไอคอน คัดลอก/เปิด/แก้ + ชื่อโดเมน** (ช่องกรอกโผล่เฉพาะตอนว่างหรือกดแก้ ไม่งั้นตารางล้นจอจนปุ่ม copy หลุดออกนอกสายตา), ครูดูอย่างเดียว; กรอง ยังไม่ส่ง/ส่งแล้ว/ทุกทีม (StatusFilterTabs) + ระดับ + ค้นหา, แถวที่ยังไม่ส่ง PDF พื้นเหลืองอ่อน. **หน้า `/vexteam` (ทีม) ครูเข้าดูได้แล้ว (view-only)** — `canManage` ซ่อนปุ่มสร้าง/แก้/ลบ/เพิ่ม-ลบสมาชิก/ลิงก์ทีม.
- **ครูผู้ดูแลทีม + แจ้งเตือนครู (18 ส.ค. 26)**: `vex.teams.coach_teacher_id` (= `public.teachers.id`, ครูหลัก 1 คน/ทีม, migration `20260818_vex_team_coach`) — เลือกในฟอร์มสร้าง/แก้ทีม, ลิสต์ทีมโชว์ "ครูผู้ดูแล" (ทีมที่ยังไม่ระบุขึ้นเตือนสีเหลือง), ตารางซ้อมโชว์ชื่อครูใน popover + มี checkbox "เฉพาะทีมที่ฉันดูแล" (ครูติ๊กอัตโนมัติ, เทียบ `adminUser.teacherId` ไม่ใช่ `adminUser.id`).
- **ครูผูก LINE เอง**: ปุ่มในหน้า `/teacher` → `GET /api/teacher/line-link` → LINE OAuth (reuse callback `/api/auth/callback/line` โดย state ใส่ `p:'teacher_link'` + `t:teacherId` ที่ resolve จาก Supabase session ฝั่ง server — ไม่ต้อง register redirect_uri ใหม่) → เขียน `teachers.line_user_id`. สถานะ/ยกเลิกที่ `/api/teacher/line-status` (GET/DELETE). ⚠️ `teachers.line_user_id` มีของเก่าที่คนกรอกเป็นอีเมล/LINE ID ปนอยู่ — **ทุกที่ที่เช็ค/ส่งต้องผ่าน `isLineUserId()` (`lib/line/line-user-id.ts`, U+32hex)** ห้ามเชื่อ truthy. ผูกแล้วยังต้องแอด OA เป็นเพื่อน (แบนเนอร์ชวนแอดโผล่หลังผูกสำเร็จ).
- **Noti ครู** (`lib/vex/notify.ts`): `notifyCoachPractice` ยิงตอนอนุมัติคำขอ/แอดมินนัดซ้อม + `sendCoachPracticeReminders(date)` สรุป "พรุ่งนี้มีใครมาซ้อม" ข้อความเดียวต่อครู เรียกจาก cron `/api/cron/reminders` **Part 6**. เงียบสนิทถ้าทีมไม่มีครูหรือครูยังไม่ผูก LINE.
- **ทริปแข่งต่างประเทศ (8 ธ.ค. 26)**: แอดมิน `/vexteam/trips` สร้างทริป → คัดลอกลิงก์ `liff.line.me/<PARENT_LIFF_ID>/trip/<id>` → ส่งไลน์กรุ๊ป → ผู้ปกครองกรอกที่ `app/liff/(portal)/trip/[id]` (9 Dec 2026 rework, migration `20261209_vex_trips_detail`: first ฝากครู vs ไปด้วยกัน → kids/adults/child followers with passport + ≥1.2 m + diet → travel dates → hotel cards + `PinMap` (China = Amap tiles + GCJ-02 coords, never Google) → several rooms + extra beds (`room_picks` jsonb), extra breakfast, hotel dinner by night → transfers per person/family, flight/train, hotel-guests-only → `trip_items` (per-date optional like lunch, required like insurance) → refund terms tick. Prices in `trips.currency` × `fx_rate` → baht rounded up; room night price by weekday `price_by_dow`; coach fee/markup/admin `adjustments` in baht; kids with the coach: admin sets room note + adjustment) แก้ได้ถึง `deadline` → แจ้งโอนเข้า**บัญชีของสาขา** (ดึงจาก `branch_payment_settings` ของสาขาทีมลูก — `trip_registrations.branch_id`, ยอดแยกตามสาขา, ทริปไม่มีช่องบัญชีเอง) (สลิปเก็บ bucket private `vex-trip-slips`, แอดมินดูผ่าน signed URL) → แอดมินยืนยันสลิป/บันทึกคืนเงิน. ตาราง `vex.trips/trip_hotels/trip_room_types/trip_transfers/trip_registrations/trip_travelers/trip_payments` (migrations `20261208_vex_trips` + `_country_levels`: `country_code` ISO + `city` + `levels vex.vex_level[]` แทน destination). ธงประเทศ = `components/ui/country-flag.tsx` (`CountryFlag`/`CountryLabel`/`COUNTRY_OPTIONS`, ไอคอน SVG จาก `country-flag-icons` ไม่ใช่อีโมจิ — import เฉพาะประเทศที่อยู่ในลิสต์ เพิ่มประเทศ = 1 import + 1 แถว). **เงินคิดที่ `lib/vex/trip-pricing.ts` ที่เดียว** (`priceTrip` ใช้ทั้งฟอร์มและ server, `tripBalance` → unpaid/partial/pending/paid/refund). data layer `lib/vex/trips.ts`, API `/api/liff/trip` (action data/save/cancel/slip) + `/api/admin/vex/trips[/id[/payments]]`. เมนู sidebar มี badge = สลิปรอตรวจ. สร้างทริป = `/vexteam/trips/new` (ยังไม่กดบันทึก = ไม่สร้าง) · ลบทริปได้เฉพาะ super_admin. **เฉพาะเด็กที่อยู่ทีม VEX ของซีซั่นทริป (+ระดับที่เลือก) เข้าฟอร์มได้** — เลขทีมใช้ได้ซีซั่นเดียว (reuse หลัง VEX Worlds): `vex.seasons` + `vex.current_season()`, `teams.season` unique (team_number, level, season), `trips.season`, `trip_travelers.team_id`. อีเวนต์ก็มี season (trigger ตั้งจาก date_start) · API ทีม/อีเวนต์/roster รับ `?season=` (ไม่ส่ง = ซีซั่นปัจจุบัน, `all` = ทุกซีซั่น) · `SeasonSelect` (`components/vex/season-select.tsx`) ในหน้า ทีม/การแข่งขัน/EN Submit · แอปผู้ปกครองเห็นแค่ซีซั่นปัจจุบัน (กรองที่ `resolveFamilyKids`) ไม่มีคำว่าซีซั่น. ไม่ผูกกับ RSVP `vex.attendance`.
- รายงาน `/reports/vex-team` — โรงเรียน/อายุ/คอร์สที่เคยเรียนของเด็กในทีม, single RPC (migration `20260718_vex_team_report_rpc`).
