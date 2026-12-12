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
- [ ] Test on a phone: photo + voice upload, invite a 2nd Google account by QR
- [x] Vercel env set by owner; pushed aa841e0…333dd0f + Redeploy 94eeb31 (author codelabthailand) → live mode on loopbook.codelabthailand.com
- [ ] Owner reviews privacy notice wording (`loopbook/lib/terms.ts`)
- [x] Phase 1 leftovers: PWA manifest + icons — loopbook 8d7b553 (regenerate with scripts/generate-pwa-icons.mjs)

- [x] Brand: EDP-loop wordmark + icon (components/app/logo.tsx), /edp guide page — loopbook f6110d8, pushed + live
- [x] /edp redesign: scroll-stack sticky cards (ScrollStack + `.stack-*` in globals.css), huge stage word + other-language word top right, page-local ไทย|EN switch (LangSwitch, localStorage `lb:edp-lang`), EN copy in lib/edp.ts (EDP_GUIDE_EN, EDP_COPY) — loopbook 57b3924 (2026-12-12)
- [ ] Push loopbook `57b3924` (/edp redesign) — waits for the owner's push
- [x] App menu (switch team, rename, theme sub-page) + no-team onboarding on /teams — loopbook d8f6dcf + 34e089c (big ChoiceTile buttons), pushed + live; owner to check on the live site (localhost:3000 sign-in bounces to app.codelabthailand.com: redirect URL not allowed for that port)
- [ ] **NEXT — Language switch TH/EN** (owner asked 12 Dec 2026, spec 12 Dec): move every UI string to a central dictionary (th + en) + `lang` column on loopbook.profiles (lb_set_lang RPC, like lb_set_theme) + adapter. UI = **flag toggle in the ☰ menu (🇹🇭 ⇄ 🇬🇧, tap/drag switch, one row — NOT a sub-page)**; use real flag icons (CodeLab has `country-flag-icons` in components/ui/country-flag.tsx — copy the pattern). **The /edp page (lib/edp.ts EDP_GUIDE) and PDPA text (lib/terms.ts) follow the same language** — translate both. Default th. **/edp EN is already written (57b3924)** — when the global lang lands, drive EdpGuide from it and delete the page-local LangSwitch + `lb:edp-lang` key (or keep LangSwitch as the menu toggle's look).
- [x] Test team 'ทีมทดสอบ Claude' deleted (owner approved 12 Dec 2026)

## Resume note
Resume at: phone test of photo/voice upload + 2nd-account invite on https://loopbook.codelabthailand.com. No teams in the DB now: first sign-in shows the onboarding.
### State
loopbook working tree clean; next build passes. Everything else is live.
### Gotchas
Vercel settings for the codelab team can't be reached from this machine (CLI/MCP = team AOO). Supabase MCP sees only org AOO — use psql with codelab's DATABASE_URL. LoopBook users share CodeLab's auth.users: any new SECURITY DEFINER RPC in CodeLab must `perform public.assert_staff()` + revoke anon. See `knowledge/learning/loopbook.md`.
### Read first
`dev-plan/loopbook.md`
