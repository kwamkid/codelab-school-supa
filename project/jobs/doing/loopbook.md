<!-- toc -->
**Contents** (3)
- 📒 LoopBook prototype (separate app) — 2026-12-12, commits loopbook 3bce27c…aa841e0, codelab e0a923a d8f15e1
- 📒 LoopBook Phase 1 live build — 2026-12-12, loopbook 86b5969, codelab 1e92c42
- Resume note
<!-- /toc -->

## 📒 LoopBook prototype (separate app) — 2026-12-12, commits loopbook 3bce27c…aa841e0, codelab e0a923a d8f15e1

Repo `~/Projects/codelab/loopbook` → github codelabthailand/loopbook-codelab → loopbook.codelabthailand.com. Decisions: `dev-plan/loopbook.md` "Prototype decisions".

- [x] Build spec `dev-plan/loopbook.md` (e0a923a, d8f15e1)
- [x] Clickable prototype: robots in parallel, rename, "+ หุ่น N", settle on robot card, dark playful theme, IBM Plex only, white-on-red (loopbook ec68751…3717d63)
- [x] Summary timeline + pager, version/part chip colours, bug icon filter (3717d63, 873900e)
- [x] Hold-to-delete logs/photos/parts, part rename + move-on-delete, back-dated log time, team rename, Powered by CodeLab footer (795d723, 5399acd, 29ce643)
- [x] Repo moved to codelabthailand/loopbook-codelab, old kwamkid/loopbook deleted, live on Vercel (873900e)
- [x] Push loopbook `aa841e0` (pointer cursor on buttons) — on origin/main (checked 2026-12-12)

## 📒 LoopBook Phase 1 live build — 2026-12-12, loopbook 86b5969, codelab 1e92c42
- [x] Security first: ~25 CodeLab RPCs + teachers table were readable with the anon key → `assert_staff()` + revokes (1e92c42, applied to production)
- [x] Schema `loopbook` + `lb_*` RPCs + bucket `loopbook-media` applied to CodeLab DB (`20261212_loopbook_schema`), dry-run tested with 2 users
- [x] App live mode: Google sign-in, consent gate, store adapters, media upload, real QR, 5 themes, MeButton (loopbook 86b5969)
- [x] Redirect URLs added by owner; tested on localhost in Chrome: Google sign-in → /welcome → team → product → bug log persisted; neon + paper themes (fixes loopbook 333dd0f)
- [x] Phone test of upload/invite → moved to `jobs/owner-checks.md` (12 Dec 2026)
- [x] Vercel env set by owner; pushed aa841e0…333dd0f + Redeploy 94eeb31 (author codelabthailand) → live mode on loopbook.codelabthailand.com
- [ ] รอคุณแอม: review Thai privacy notice wording (`loopbook/lib/terms.ts` TERMS_SUMMARY/TERMS_FULL)
- [x] Phase 1 leftovers: PWA manifest + icons — loopbook 8d7b553 (regenerate with scripts/generate-pwa-icons.mjs)

- [x] Brand: EDP-loop wordmark + icon (components/app/logo.tsx), /edp guide page — loopbook f6110d8, pushed + live
- [x] /edp redesign: scroll-stack sticky cards (ScrollStack + `.stack-*` in globals.css), huge stage word + other-language word top right, page-local ไทย|EN switch (LangSwitch, localStorage `lb:edp-lang`), EN copy in lib/edp.ts (EDP_GUIDE_EN, EDP_COPY) — loopbook 57b3924 (2026-12-12)
- [x] Pushed loopbook 15 commits `34e089c..0a16394` (12 Dec 2026, incl. one-sound rule `8851b6a`, new-log FreshOnVisit `0a16394`)
- [x] App menu (switch team, rename, theme sub-page) + no-team onboarding on /teams — loopbook d8f6dcf + 34e089c (big ChoiceTile buttons), pushed + live; owner to check on the live site (localhost:3000 sign-in bounces to app.codelabthailand.com: redirect URL not allowed for that port)
- [x] Language switch TH/EN — loopbook `2d53c87` (12 Dec 2026). Central: `lib/i18n/langs.ts` (one row per language: flag/locale/name), `dict.ts` (every UI string per language, TS forces the same shape), `local.ts` (device language), `useT()`. DB `loopbook.profiles.lang` accepts any 2-letter code (migration `20261212_loopbook_lang`). **Add Chinese = 1 row in langs.ts + `zh` block in dict.ts + EDP_GUIDES/EDP_COPY (lib/edp.ts) + TERMS_BY_LANG (lib/terms.ts) + flag svg** — no migration. Flag toggle (tap = next, drag = next/prev) in menu, sign-in, welcome, /edp.
- [x] Central icons — `components/ui/icons.tsx` `I.<meaning>` (owner 12 Dec: icons in one place); pages never import lucide-react; stage glyphs re-exported there.
- [x] Set own starting version (`lb_set_start_version`, only while the robot has 1 version) + "พักหุ่น" wording + solid badge on the versions page — `2d53c87`
- [ ] รอคุณแอม: review the English PDPA translation (`loopbook/lib/terms.ts` TERMS_FULL_EN; Thai is authoritative)
- [x] Test team 'ทีมทดสอบ Claude' deleted (owner approved 12 Dec 2026)
- [x] One sound at a time (`lib/media/one-sound.ts`: recording/playing pauses other clips) `8851b6a`; new-log form empty on every visit (`FreshOnVisit`) `0a16394` — both live
- [x] Pull-to-refresh (`components/app/pull-to-refresh.tsx`, mounted once in layout; soft store reload, html overscroll none) + `Splash` (animated LoopMark centre screen, error = retry) replaces the bare loading text — loopbook ce2e8c0 (13 Dec 2026), typecheck only: dev server not run
- [x] Owner phone feedback round 1 → page column follows the pull (padding on .app-shell, not transform: fixed bottom nav) + root app/loading.tsx = Splash on every route wait (fade-in after 120ms) + sign-in/invite waits use the loop — loopbook d64113a (pushed)
- [x] Round 2: team tap still showed nothing (loading.tsx skipped for prefetched routes) → NavLoader (click on internal <a> → Splash until path changes, 10s give-up) · Splash has no 'loading' word · refresh loop min 1.4s — loopbook 48e213b (pushed)
- [x] Round 3: team tap blank = /teams and /t/[id] auto-redirect (one team / one robot) rendered null during router.replace → Splash instant; pull release → full-screen Splash ≥1.4s — loopbook deb627a (pushed with 79f65ec)
- [x] Round 4: owner has 2 teams; tap showed only the footer at the top = root layout Suspense had no fallback → `fallback={<Splash instant />}` — loopbook 79f65ec (pushed)
- [x] Round 5: owner wants the page kept during pull refresh → Splash `overlay` (see-through) ≥1s — loopbook 7238e67 (pushed)
- [x] Owner tested on phone 13 Dec 2026: pull-to-refresh overlay + loop on team tap pass
- [x] Timeline date badges in Thai day colours (`--color-day-0..6`, `.day-badge`, `dayOfWeek`) + next.config fails a Vercel production build without Supabase env — loopbook 242a588 (13 Dec 2026, pushed)
- [x] (fixed 13 Dec 2026: owner had redeployed old 873900e; promoted ce2e8c0, live bundle verified) Live site shows DEMO: env vars ARE set (Prod+Preview); ce2e8c0 built OK (GitHub status success) but the production domain + loopbook-codelab.vercel.app serve an OLD prototype-era deployment (text removed in 2d53c87) → looks like an Instant Rollback (Vercel then stops auto-promoting). Owner: Promote ce2e8c0 / Undo Rollback at vercel.com/codelabs-projects-e2b2bbf4/loopbook-codelab/deployments. DB data intact (3 teams). Vercel = codelabthailand account, not reachable from the AOO MCP
- [x] loopbook/CLAUDE.md for collaborators + their Claude (PR + merge-commit flow, no DB access, post-push checks, single-source map, decisions, traps) — loopbook adc97aa (pushed)
- [x] Collaborator flow decided (owner 13 Dec 2026): collaborators commit as codelabthailand (repo-local git config, set by themselves), git pull first, branch + PR only; kantanutthien-collab invited — CLAUDE.md loopbook 8b65c02 (pushed)
- [x] Edit a saved log (owner 13 Dec 2026): log detail → แก้ไข → `/p/[id]/log/[logId]/edit` — text, photos/voice add+remove (deleted on Save), parts, EDP step (note only), time; bug_open log renames its bug. RPC `lb_update_log` (`20261213_loopbook_update_log`, applied) — loopbook 1540487, pushed 13 Dec 2026
- [x] Owner tested editing a log on the phone 13 Dec 2026: pass

## Resume note
Resume at: nothing to build — only the owner's wording review of lib/terms.ts (TH + EN). Apply their edits, bump TERMS_VERSION if the Thai text changes (re-consent).
### State
loopbook clean except untracked `design/` (not ours); everything pushed and live (1540487 log edit, owner phone-tested 13 Dec). Collaborator kantanutthien-collab invited (pending); their work arrives as PRs — owner merges.
### Gotchas
New UI text → lib/i18n/dict.ts (th + en), icons → components/ui/icons.tsx `I.*`. Log form fields shared in components/app/log-fields.tsx. Every wait = `Splash` (components/app/splash.tsx: instant / overlay / text), never a bare text line. After a push, verify live mode (see knowledge/learning/loopbook.md); never Redeploy an old Vercel row. lib/store must not import lib/i18n/index (cycle).
### Read first
`dev-plan/loopbook.md` · `loopbook/lib/terms.ts`
