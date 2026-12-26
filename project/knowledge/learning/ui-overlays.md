# UI overlays (full screen, z-index)
> Traps when drawing over the admin shell: fullscreen sheets, dialogs, sidebar layering.

<!-- toc -->
**Contents** (2)
- 2026-12-09 — Full-screen sheet over the admin shell
- 2026-12-10 — Leaflet maps + designMode editor
<!-- /toc -->

---

## 2026-12-09 — Full-screen sheet over the admin shell
- Never `element.requestFullscreen()` on the sheet itself: only its descendants render in the top layer, so Radix dialogs/popovers (portaled to body) become invisible. Request fullscreen on `document.documentElement` and draw the sheet as a fixed portal.
- z-40 is not enough: the desktop sidebar is `z-50` and still paints over a z-40 sheet. Use z-50 portaled to body — later DOM wins at equal z, and dialogs opened afterwards are appended later, so they still land on top.
- Esc: skip closing the sheet while a `[role="dialog"]` is open (first Esc closes the dialog). Leaving browser fullscreen fires `fullscreenchange` → close the sheet too.
- Implementation: `Section expandable` (components/ui/section.tsx, `.section-expanded` in globals.css), commit a61ebc3.

## 2026-12-10 — Leaflet maps + designMode editor
- Leaflet marker "jumps away" on a wobbly click: raise the drag threshold `marker.dragging._draggable.options.clickTolerance` (10px) instead of snapping back.
- Auto-fit on every redraw makes a just-placed pin appear to move: stop fitting once the user touched the map (mousedown/touchstart/wheel).
- Pin labels: measure every label after draw/zoom and choose top/bottom/right/left by overlap cost; keep the dragged pin's side or it flips on drop. Map hidden in a tab needs a ResizeObserver → invalidateSize.
- Screenshot coordinates ≠ CSS px; divide by the scale factor before calling something "offset".
- designMode iframe fires input/selection noise: compare body.innerHTML with the last emitted value before raising "unsaved".

- 2026-12-26 · Third-party libs that inject CSS at runtime (sonner) are unlayered → they beat anything in Tailwind `@layer components`. Override them with an unlayered rule (outside `@layer`), not by raising specificity inside a layer. Same for Tailwind utility classes on a component: a `@layer components` class can't override `bg-primary` from `Button` — use `!` (`@apply !bg-gray-200`).
