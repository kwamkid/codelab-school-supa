# LoopBook — Build Spec (separate app)

> Decided with the owner 2026-12-12. Screen mock-up: https://claude.ai/artifact/ByyaiQ9meKVeUVYvCUVhcm
> Clickable prototype (mock data, real recorder): repo `~/Projects/codelab/loopbook` (README there).
> The prototype supersedes the mock-up where they differ (robots, logos, skip pickers).
>
> LoopBook = "ถ่ายรูป อัดเสียง กันลืม". Kids (upper primary → lower secondary, ~10–15 y)
> log what happens while building a robot/product so they don't forget by the time they
> write the Engineering Notebook a week later. **It is a log, not a notebook.**

## Decisions (owner, 2026-12-12) — don't re-open without asking

| Topic | Decision |
|---|---|
| Where | **Separate app** (own repo + Vercel project) — **data in CodeLab's Supabase project as schema `loopbook`** (owner 12 Dec 2026, replaces "own Supabase project"). Tables not exposed; browser calls only `public.lb_*` RPCs (membership checked inside) + private bucket `loopbook-media`. Shared `auth.users` → every CodeLab RPC must be staff-guarded (done `20261212_staff_rpc_guard`). No link to CodeLab data. |
| Users | Anyone (CodeLab kids + general public). |
| Login | **Google only** (same Google account kids already have). |
| Roles | **None.** Every team member is equal: log, invite, settle a version, fix a bug. |
| Voice | **Record and keep the audio file only. No speech-to-text** (owner doesn't want to pay). Can add a per-log "ถอดข้อความ" button later — the audio is always kept. |
| Removed | Decision Matrix, test results ("ผ่าน 3 จาก 4"), roles, AI stage guessing. |
| Naming | "Product" = the team's project (UI says "งาน"); inside it **robots** (หุ่น 1, หุ่น 2). |
| Robots (12 Dec) | **Several robots active at once**: improve หุ่น 1 (v1.x) for next month's competition while building หุ่น 2 (v2.0) for one in 2–3 months. |
| Themes (12 Dec) | Kids pick a theme (มืดสนุก · นีออน · ใต้ทะเล · สมุดขาว · ลูกกวาด), kept on the account. Tokens only: `[data-theme]` blocks in globals.css, list in `lib/theme.ts`. |
| Skip pickers (12 Dec) | One team → straight into it; one product → straight to its timeline. Team **logo** upload (initials on a colour if none). |

## Concepts (keep these separate — the owner got confused when they mixed)

```
Team (logo) ── members (equal) ── invite link / QR
 └─ Product            e.g. "หุ่นแข่ง VEX 2026" (usually 1 per team)
     ├─ Modules        labels per product: Claw · Lift · Intake · ฐาน (+ add)
     └─ Robot          หุ่น 1, หุ่น 2 … several ACTIVE at the same time (or parked)
         └─ Version    major = robot number, minor = adjustments
             หุ่น 1: v1.0 → v1.1 → v1.2 → …   (for next month)
             หุ่น 2: v2.0 → v2.1 → …          (in parallel, for later)
              ├─ Logs  photo(s) + voice + optional text, tagged with modules + EDP stage
              └─ Bugs  one bug = one thread of logs (before → fixing → after), per robot
```

**Robot** = one physical robot. "เริ่มหุ่นใหม่" creates หุ่น N+1 at vN.0 and does **not** close the
others. "พักหุ่น" parks a robot that is no longer developed (history kept, can resume). At least one
robot stays active. Always show "หุ่น 1 · v1.2", never a bare "v1.2".

**Version** = one robot's state. Exactly one open version **per robot**; it stays open for days
(4–5 days is normal). A member presses **"v1.2 อยู่ตัวแล้ว · เริ่ม v1.3"** → next minor of that robot
only (undo while the new version has no logs). Versions never bump by themselves.

**Logging with several active robots**: the capture screen shows หุ่น 1 / หุ่น 2 to tap (default =
last used per product); with one active robot nothing to pick.

**Module** = a label, not a version. No per-module version numbers (kids would not know
"what version is our robot"; fixing 2 modules at once would bump 2 numbers). Per-module
history = filter the timeline/versions by module chip.

**Bug** = a thread inside the open version. Fixing a bug never bumps the version.
- Open: tick "เป็นบั๊ก" on a new log → creates the bug; that log is its "ก่อนแก้".
- Update: on the bug page, 3 buttons, each opens camera + mic and appends a log:
  `กำลังแก้` · `ลองแล้ว ยังไม่หาย` · `หายแล้ว` (closes the bug).
- Updates append — never overwrite the "before" photos.
- Unfixed bugs carry over to the next version **of the same robot** (same row, not copied).

**EDP stage** — the 6 stages: identify · brainstorm · select · build · test · improve.
- Bug logs get the stage automatically (kids never pick):

  | Log kind | Stage |
  |---|---|
  | bug opened | identify |
  | กำลังแก้ | build |
  | ลองแล้ว ยังไม่หาย | test |
  | หายแล้ว | test (+ bug → fixed) |
- Ordinary logs: kid taps one of 6 stage buttons (default = last used).

## Stack

- Next.js App Router + TypeScript, Tailwind + shadcn/ui, Sonner. Mobile-first PWA (installable,
  no offline page cache).
- Supabase: Postgres + Auth (Google) + Storage.
- Blueprints to copy from `~/Projects/aoo/aoo-techstack/`:
  `auth/AUTH.md` (sign-in, callback, user-cache, guards), `multi-tenant/MULTI-TENANT.md`
  (RLS-first; **tenant = team**; helpers in schema `private`), `pwa-push/PWA-PUSH.md`
  (manifest/icons only — no push in v1), `ui/*` (layout parts, dropzone, lightbox, modal).
- Owner rules apply: single source for tokens/components, no native controls, text-base,
  44px controls, Thai UI.

## Database (all tables carry `team_id`, RLS = member of that team)

```sql
profiles        (id uuid pk = auth.users.id, display_name text, avatar_url text, created_at)
teams           (id, name, logo_path, created_by, created_at)   -- logo: 256px square JPEG
team_members    (team_id, user_id, joined_at, primary key (team_id, user_id))
team_invites    (id, team_id, token text unique, created_by, expires_at, revoked_at, created_at)

products        (id, team_id, name, created_by, created_at, archived_at)
modules         (id, team_id, product_id, name, sort int, archived_at)

robots          (id, team_id, product_id, number int, name text null,
                 status text check (status in ('active','parked')), created_by, created_at,
                 unique (product_id, number))
versions        (id, team_id, product_id, robot_id, major int /* = robot number */, minor int,
                 status text check (status in ('open','settled')),
                 started_by, started_at, settled_by, settled_at,
                 unique (robot_id, minor))
-- one open version per robot:
create unique index on versions(robot_id) where status = 'open';

bugs            (id, team_id, product_id, robot_id, version_id /* opened in */, title text,
                 module_ids uuid[], status text check (status in ('open','fixed')),
                 opened_by, opened_at, fixed_by, fixed_at, fixed_in_version_id)

logs            (id, team_id, product_id, robot_id, version_id, bug_id null, author_id,
                 kind text check (kind in ('note','bug_open','fixing','not_fixed','fixed')),
                 edp_stage text check (edp_stage in
                   ('identify','brainstorm','select','build','test','improve')),
                 module_ids uuid[], body text, client_id uuid unique, created_at)

log_media       (id, team_id, log_id, kind text check (kind in ('photo','audio')),
                 storage_path text, mime text, bytes int, width int, height int,
                 duration_sec int, sort int, created_at)
```

- `logs.client_id` = uuid made on the phone → retrying an upload never creates a duplicate.
- `bugs.title` defaults to the opening log's text; if the kid typed nothing, "บั๊ก <module> <date>"
  and editable later (voice-only logs are normal).
- EDP stage for bug kinds is set by a trigger from `kind` (one definition, not in the client).

### RPCs (one writer per state change)

| RPC | Does |
|---|---|
| `create_product(team, name, modules[])` | product + modules + หุ่น 1 + v1.0 open |
| `new_robot(product, name?)` | หุ่น N+1 + vN.0 open; other robots untouched |
| `set_robot_status(robot, active\|parked)` | park / resume (≥1 active) |
| `settle_version(robot_id)` | that robot's open version → settled, insert next minor (v1.2→v1.3), atomic |
| `undo_settle(version_id)` | only if the new version has 0 logs: delete it, reopen previous (fixes a wrong press — no roles to guard it) |
| `add_log(...)` | insert log (+ open bug if `bug_open`, + close bug if `fixed`) in one transaction |
| `accept_invite(token)` | adds caller to team if token valid, not expired/revoked |
| `get_product_timeline(product, version?, module?, cursor)` | timeline page, one round-trip |
| `get_versions(product)` | versions + module chips + open/fixed bug counts + open bugs list |

Invites: link + QR, 7-day expiry, any member can create or revoke. Any member can leave;
removing another member is allowed (no roles) but recorded (`removed_by`, soft delete).

## Media

- Private bucket `loopbook-media`, path `<team_id>/<log_id>/<uuid>.<ext>`. Storage RLS:
  first path segment must be a team the caller belongs to. Read via signed URLs (batched).
- **Photos**: many per log. Resize on the phone before upload (canvas → JPEG, long edge
  1600px, ~250–400 KB; reuse the idea of codelab's `lib/utils/image.ts resizeImageToJpeg`).
- **Audio**: `MediaRecorder`, max 3 min. iOS Safari gives `audio/mp4` (AAC), Chrome gives
  `audio/webm` (Opus) — store as-is, play with `<audio>`. ~0.5 MB/min.
  ⚠️ Mic often fails inside the LINE in-app browser → detect and show "เปิดใน Safari/Chrome".
- Upload flow: insert log (with `client_id`) → signed upload URLs → upload files → mark done.
  Pending uploads wait in IndexedDB on the phone (workshop Wi-Fi is bad) and are deleted
  right after upload. Show "รอส่ง N รายการ" until done.

### Storage cost (tell the owner before launch)

One log ≈ 3 photos × 0.3 MB + 1 min audio ≈ 1.4 MB. 30 kids × 3 logs/week × 40 weeks ≈
3,600 logs ≈ **5 GB/year**. Supabase Free = 1 GB (full in ~2 months) → Pro ($25/month, 100 GB)
once real classes use it. Public users multiply this → per-team quota before opening publicly.

## Screens (match the mock-up)

1. **Timeline** (home of a product): version chips, EDP count strip (6 stages), log cards
   (stage tag, module tag, red "บั๊ก" tag, photos, audio player). Big orange + in bottom bar.
2. **บันทึกด่วน**: ① photos (multi) ② big mic button ③ modules (chips, multi, + add)
   ④ EDP stage (6 buttons) ⑤ "เป็นบั๊ก" tick → บันทึก. Target: under 10 seconds.
3. **เวอร์ชัน**: module filter chips; card per version (dates, "แก้: <module>" tags, short
   "what changed" text, unfixed bugs with "แก้แล้ว" + link to the bug thread). Open version has
   "อยู่ตัวแล้ว · เริ่มอันต่อไป" → choose v1.3 / v2.0 / ยังก่อน.
4. **ทีม**: QR + copy/share link, members with log counts (spot who never logs).
5. **เรื่องบั๊ก**: vertical thread before → fixing → tried → fixed; 3 update buttons at the bottom.

Also needed (not in the mock-up): sign-in page, first-run (create or join team, consent),
product list/create, log detail (full-size photos via lightbox, edit text, delete own log).

## Phases

**1 · MVP (use in class)**
- [x] Repo + Vercel project; schema `loopbook` in CodeLab Supabase (`20261212_loopbook_schema`); Google login (loopbook 86b5969)
- [x] Tables + RLS (no policies, RPC-only) + `loopbook.*` helpers; invite link/real QR + accept
- [x] Product → modules → v1.0; บันทึกด่วน with photos + audio + modules + stage (uploads after the row; offline queue = phase 2)
- [x] Timeline with filters (version, module); log detail — reads all of my teams in one `lb_get_state` (pilot scale; paginate server-side when teams grow)
- [x] PWA manifest + icons (loopbook 8d7b553); "open in Safari/Chrome" hint for the LINE browser (sign-in page)

**2 · Bugs + versions**
- [ ] Bug threads (open / fixing / not fixed / fixed), carry-over of unfixed bugs
- [ ] Versions page, `settle_version` + `undo_settle`
- [ ] Offline upload queue + retry

**3 · Nice to have**
- [ ] Export a version (or a bug thread) as a PDF/slide page of photos + dates → paste into the
      Engineering Notebook (CodeLab kids: link it from `vex.teams.notebook_url` by hand)
- [ ] Per-log "ถอดข้อความ" button (paid STT, opt-in)
- [ ] Before opening to the public: per-team storage quota, report/abuse handling

## Open before Phase 1

- [x] Domain / Vercel project name — `loopbook.codelabthailand.com`, repo `codelabthailand/loopbook-codelab`, Vercel team codelabs-projects (2026-12-12)
- [x] PDPA draft in `lib/terms.ts` + `/welcome` (guardian tick) + `/privacy` — owner to review wording (was: most users are minors → privacy notice + guardian acknowledgement at first sign-in;
      media visible to team members only, never public (use the `thai-pdpa` skill to draft)
- [x] Supabase: CodeLab's project (schema `loopbook`), storage counts against its plan
- [ ] Teachers: no roles → a teacher simply joins each team via its invite link

## Prototype decisions (owner, 2026-12-12) — clickable mock in `~/Projects/codelab/loopbook`, live at loopbook.codelabthailand.com

- Dark playful theme, one font: IBM Plex Sans Thai (Kanit dropped). No round pills / template cards: stickers, uneven corners, tilt, smileys, one shape per EDP stage.
- Red background → white text always (`--color-on-red`); robot colours by number, หุ่น 1 = CodeLab red #ef443a.
- Robots: nameable (pencil on the robot card); "+ หุ่น N" tab next to the robot tabs starts the next robot; "ขึ้นเวอร์ชันใหม่" lives on the robot card.
- Bottom nav = Timeline / + / ทีม only; version history + park robot = link on the robot card.
- Timeline = summary view: day header, time + stage shape rail, one-line what-was-done, who/part/voice, photo thumbnails; 8 per page with a pager.
- Filters: versions yellow, parts cyan, bug-only = pinned bug icon with open-bug count.
- Hold (right-click on desktop) = delete for logs, photos, parts; parts in edit mode also rename; deleting a used part asks where its logs move.
- Optional back-dated date/time on a new log, hidden behind a link. Team renamable on the team page.
- "Powered by CodeLab" footer (CodeLab mark) on every page.

## Out of scope (owner said no)

Speech-to-text in v1 · Decision Matrix · structured test results · roles/permissions ·
any link to CodeLab's database · AI guessing the EDP stage.
