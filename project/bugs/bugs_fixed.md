# Bugs fixed

> Fixed bugs, newest on top: symptom → root cause → fix → links.

<!-- toc -->
**Contents** (4)
- 2026-12-26 — Parent LIFF team page squeezed into two overlapping columns on a computer
- 2026-12-26 — Toasts showed a system font although `.app-toaster { font-family: inherit }` existed
- 2026-12-26 — Parent LIFF: opening a trip link in a browser and logging in landed on /liff home
- 2026-12-26 — Trip hotel maps: route line missing after unfolding a card
<!-- /toc -->

## 2026-12-26 — Parent LIFF team page squeezed into two overlapping columns on a computer
- Cause: portal pages were put in a phone-width column (`.liff-frame`, max-w-md) but `lg:` breakpoints follow the window, not the column, so `PracticeCalendar` still split calendar + request list into `lg:grid-cols-[1fr_360px]` inside ~448px.
- Fix: `PracticeCalendar` prop `stacked` (skips the lg grid/sticky classes), passed from `app/liff/(portal)/team/page.tsx`; /team token page keeps two columns — a738e70.

## 2026-12-26 — Toasts showed a system font although `.app-toaster { font-family: inherit }` existed
Root cause: sonner injects UNLAYERED CSS (`[data-sonner-toaster]{font-family:ui-sans-serif…}`); unlayered rules beat every `@layer components` rule regardless of specificity. Fix: unlayered override `[data-sonner-toaster].app-toaster` at the end of `app/globals.css` — d783a1d.

## 2026-12-26 — Parent LIFF: opening a trip link in a browser and logging in landed on /liff home
Root cause: `withLoginOnExternalBrowser` auto-login returns to the LIFF endpoint root. Fix: portal layout `externalBrowserLogin={false}` so `liff.login({redirectUri: href})` keeps the page — 79fc380. Also LIFF 400 outside LINE ("update to v2.31.1+") fixed by @line/liff 2.32.1 — a22128e.

## 2026-12-26 — Trip hotel maps: route line missing after unfolding a card
Root cause: ResizeObserver set up once captured a stale `draw` closure (old lines). Fix: `drawRef` in `components/ui/pin-map.tsx` — 90d39c8.
