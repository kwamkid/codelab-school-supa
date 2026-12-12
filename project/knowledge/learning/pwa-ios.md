# PWA on iOS — traps
> Installed web app (Add to Home Screen) on iPhone: what broke and why. Full blueprint: aoo-techstack/pwa-push/PWA-PUSH.md.

<!-- toc -->
<!-- /toc -->

---

- 2026-12-08 · iOS 26 blurs the top ~105pt of a standalone web app unless the top-centre point hits a full-width, opaque, sticky/fixed box with no backdrop-filter → `.admin-topbar` sticky + safe-area padding; `statusBarStyle: 'default'`.
- 2026-12-08 · `apple-touch-icon` is cached at install: new icon = delete + reinstall, then re-enable the push switch (new subscription). iOS 26 adds its own glass shading to every icon; a flat white logo still looks shaded.
- 2026-12-08 · App badge: count rooms, not messages (23,851 old unread messages). "Waiting for our reply" (`count_chat_waiting`) beats "unread" — opening a chat without answering keeps it counted.
- 2026-12-08 · Push tap on an old open tab landed on the stale overlay → SW asks the page via MessageChannel (`open-url`, 1.5s ack) and the page navigates itself.
- 2026-12-08 · Dialog autofocus on phone: keyboard + AutoFill bar cover half the dialog; placeholder containing "ชื่อ" makes iOS offer Contacts AutoFill.
- 2026-12-08 · Direct DB host `db.<ref>.supabase.co` is IPv6-only; on an IPv4-only network psql fails with "could not translate host name". Verify an applied RPC via REST `POST /rest/v1/rpc/<fn>` with the secret key instead.
- 2026-12-11 · "Push stopped" reports: first count inbound by room type (1:1 vs group) before suspecting VAPID/subscriptions — groups were silent by design. Test send: script with local VAPID to every push_subscriptions row (201 = delivered to Apple).
- 2026-12-11 · Back from a chat room on the installed app: make the room a history entry (pushState `{chatRoom}`), deep link replaceState to `/chat` first so back lands on the list (app/(admin)/chat/page.tsx).
