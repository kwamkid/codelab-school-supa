<!-- toc -->
**Contents** (2)
- 📒 LoopBook prototype (separate app) — 2026-12-12, commits loopbook 3bce27c…aa841e0, codelab e0a923a d8f15e1
- Resume note
<!-- /toc -->

## 📒 LoopBook prototype (separate app) — 2026-12-12, commits loopbook 3bce27c…aa841e0, codelab e0a923a d8f15e1

Repo `~/Projects/codelab/loopbook` → github codelabthailand/loopbook-codelab → loopbook.codelabthailand.com. Decisions: `dev-plan/loopbook.md` "Prototype decisions".

- [x] Build spec `dev-plan/loopbook.md` (e0a923a, d8f15e1)
- [x] Clickable prototype: robots in parallel, rename, "+ หุ่น N", settle on robot card, dark playful theme, IBM Plex only, white-on-red (loopbook ec68751…3717d63)
- [x] Summary timeline + pager, version/part chip colours, bug icon filter (3717d63, 873900e)
- [x] Hold-to-delete logs/photos/parts, part rename + move-on-delete, back-dated log time, team rename, Powered by CodeLab footer (795d723, 5399acd, 29ce643)
- [x] Repo moved to codelabthailand/loopbook-codelab, old kwamkid/loopbook deleted, live on Vercel (873900e)
- [ ] Push loopbook `aa841e0` (pointer cursor on buttons) to origin/main — waits for the owner's "push"

## 📒 LoopBook Phase 1 live build — 2026-12-12, loopbook 86b5969, codelab 1e92c42
- [x] Security first: ~25 CodeLab RPCs + teachers table were readable with the anon key → `assert_staff()` + revokes (1e92c42, applied to production)
- [x] Schema `loopbook` + `lb_*` RPCs + bucket `loopbook-media` applied to CodeLab DB (`20261212_loopbook_schema`), dry-run tested with 2 users
- [x] App live mode: Google sign-in, consent gate, store adapters, media upload, real QR, 5 themes, MeButton (loopbook 86b5969)
- [ ] Owner: add redirect URLs `http://localhost:3100/**` + `https://loopbook.codelabthailand.com/**` in Supabase Auth URL config, then try sign-in end-to-end on a phone
- [ ] Owner: set Vercel env (codelab team) NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY for loopbook, then push loopbook
- [ ] Owner reviews privacy notice wording (`loopbook/lib/terms.ts`)
- [ ] Phase 1 leftovers: PWA manifest + icons

## Resume note
Resume at: owner adds Supabase redirect URLs → test Google sign-in at http://localhost:3100 (create team, log with photo+voice, invite 2nd account). loopbook commits aa841e0+86b5969 wait for push.
### State
loopbook working tree clean; next build passes. Everything else is live.
### Gotchas
Vercel settings for the codelab team can't be reached from this machine (CLI/MCP = team AOO). Supabase MCP sees only org AOO — use psql with codelab's DATABASE_URL. LoopBook users share CodeLab's auth.users: any new SECURITY DEFINER RPC in CodeLab must `perform public.assert_staff()` + revoke anon. See `knowledge/learning/loopbook.md`.
### Read first
`dev-plan/loopbook.md`
