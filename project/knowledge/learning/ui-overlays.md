# UI overlays (full screen, z-index)
> Traps when drawing over the admin shell: fullscreen sheets, dialogs, sidebar layering.

<!-- toc -->
**Contents** (1)
- 2026-12-09 — Full-screen sheet over the admin shell
<!-- /toc -->

---

## 2026-12-09 — Full-screen sheet over the admin shell
- Never `element.requestFullscreen()` on the sheet itself: only its descendants render in the top layer, so Radix dialogs/popovers (portaled to body) become invisible. Request fullscreen on `document.documentElement` and draw the sheet as a fixed portal.
- z-40 is not enough: the desktop sidebar is `z-50` and still paints over a z-40 sheet. Use z-50 portaled to body — later DOM wins at equal z, and dialogs opened afterwards are appended later, so they still land on top.
- Esc: skip closing the sheet while a `[role="dialog"]` is open (first Esc closes the dialog). Leaving browser fullscreen fires `fullscreenchange` → close the sheet too.
- Implementation: `Section expandable` (components/ui/section.tsx, `.section-expanded` in globals.css), commit a61ebc3.
