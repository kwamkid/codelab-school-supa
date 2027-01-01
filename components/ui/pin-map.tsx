'use client'

// Small interactive map with labelled pins (Leaflet, loaded only in the browser).
// tiles="amap" = AutoNavi/Amap tiles for China — pins must then be GCJ-02 coordinates (what Amap shows);
// Google/OSM are 300–500 m off inside China. tiles="osm" = OpenStreetMap everywhere else.
// Pin look lives in globals.css (.pin-map-pin, .is-active, .is-venue, .is-compact, .is-route, data-place).
//
// Owner 9 Dec 2026:
// • labels must never cover each other → after every draw/zoom each label is measured and put on the
//   side of its spot (top · bottom · right · left) that overlaps least with labels, spots and the map edge
//   (priority: pin being edited → selected → venue → others → route distance). Of two close pins the
//   LOWER one gets its label underneath, arrow pointing up. The pin being edited keeps its side once
//   placed, so the label stays under the mouse while/after dragging.
// • "Name (中文名)" labels show as two lines
// • `compact` pins (reference pins around the one being edited) show only their icon, name on hover;
//   full screen (button top right) shows every label
// • `lines` = driving routes (hotel → venue) drawn with a distance bubble
// • a drag only starts after DRAG_MIN_PX of movement (a wobbly click never moves the pin — the old
//   snap-back made the label jump away from the mouse); nothing takes keyboard focus;
//   the view auto-fits only until the user touches the map (placing a pin used to re-centre + zoom)
// • mouse wheel zooms the map (owner 10 Dec 2026 — the page scroll over a map is the price)

import { useEffect, useRef, useState } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n/core'

export interface MapPin { id: string; label: string; lat: number; lng: number; kind?: 'venue' | 'place'; active?: boolean; draggable?: boolean; compact?: boolean }
export interface MapLine { id: string; points: [number, number][]; label?: string }

const DRAG_MIN_PX = 10
const GAP = 7 // label ↔ spot (arrow) — same as the CSS transforms
const PLACES = ['top', 'bottom', 'right', 'left'] as const

const TILES = {
  amap: { url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', subdomains: '1234', attribution: '© 高德地图 AutoNavi' },
  osm: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', subdomains: 'abc', attribution: '© OpenStreetMap' },
} as const

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** "Yaohu Grand Hotel (宜兴窑湖大酒店)" → name + smaller second line */
function labelHtml(text: string) {
  const m = text.match(/^(.+?)\s*[(（]([^()（）]+)[)）]\s*$/)
  if (!m) return `<span class="pin-map-label">${escapeHtml(text)}</span>`
  return `<span class="pin-map-label"><span>${escapeHtml(m[1])}</span><span class="pin-map-sub">${escapeHtml(m[2])}</span></span>`
}

type Rect = { x: number; y: number; w: number; h: number }
/** pins closer than this (same building, e.g. two hotels at one address) share ONE marker listing every name —
 *  two markers there always collided and one name vanished (owner 2026-12-26) */
const SAME_SPOT_M = 80
const metres = (a: MapPin, b: MapPin) => {
  const k = 111_320
  return Math.hypot((a.lat - b.lat) * k, (a.lng - b.lng) * k * Math.cos((a.lat * Math.PI) / 180))
}
function groupSameSpot(pins: MapPin[]): MapPin[][] {
  const groups: MapPin[][] = []
  for (const p of pins) {
    const g = p.kind !== 'venue' && !p.draggable && groups.find((x) => x[0].kind !== 'venue' && !x[0].draggable && metres(x[0], p) < SAME_SPOT_M)
    if (g) g.push(p)
    else groups.push([p])
  }
  return groups
}

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

function rectAt(place: (typeof PLACES)[number], x: number, y: number, w: number, h: number): Rect {
  if (place === 'top') return { x: x - w / 2, y: y - h - GAP, w, h }
  if (place === 'bottom') return { x: x - w / 2, y: y + GAP, w, h }
  if (place === 'right') return { x: x + GAP, y: y - h / 2, w, h }
  return { x: x - w - GAP, y: y - h / 2, w, h }
}

export function PinMap({ pins, lines = [], tiles = 'osm', onPick, onMapClick, onPinMove, refit, className }: {
  pins: MapPin[]; lines?: MapLine[]; tiles?: keyof typeof TILES; onPick?: (id: string) => void
  /** a `draggable` pin was dropped somewhere else */
  onPinMove?: (id: string, lat: number, lng: number) => void
  /** click on empty map → coordinates in the tiles' own system (Amap tiles = GCJ-02) — used by LocationPicker */
  onMapClick?: (lat: number, lng: number) => void
  /** change this value to re-fit the view to the pins (e.g. after pasting a link) */
  refit?: string | number
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<any>(null)
  const layer = useRef<any>(null)
  const labels = useRef<{ marker: any; prio: number; id: string; keep?: boolean; tip?: string }[]>([])
  const kept = useRef(new Map<string, (typeof PLACES)[number]>()) // side of the pin being edited
  // latest draw(): the map-creation effect (ResizeObserver) runs once, so calling `draw` from there
  // used the FIRST render's pins/lines — a route that arrived later vanished when a folded card opened
  const drawRef = useRef<(L: typeof import('leaflet')) => void>(() => {})
  const pickRef = useRef(onPick)
  pickRef.current = onPick
  const clickRef = useRef(onMapClick)
  clickRef.current = onMapClick
  const moveRef = useRef(onPinMove)
  moveRef.current = onPinMove
  const touched = useRef(false) // user has zoomed/dragged/clicked → stop auto-fitting
  const [full, setFull] = useState(false)

  // put every label on the side of its spot where it covers the least
  const layout = () => {
    const m = map.current
    if (!m) return
    const items = labels.current
      .map((l) => ({ ...l, el: l.marker.getElement()?.firstElementChild as HTMLElement | null, pt: m.latLngToContainerPoint(l.marker.getLatLng()) }))
      .filter((l) => l.el)
      .sort((a, b) => b.prio - a.prio)
    const size = m.getSize()
    const isRoute = (l: { id: string }) => l.id.startsWith('route:')
    // what is always visible of every pin = its icon just above the point (route labels have no icon)
    const icon = (pt: { x: number; y: number }): Rect => ({ x: pt.x - 15, y: pt.y - 38, w: 30, h: 38 })
    const icons: (Rect | null)[] = items.map((l) => (isRoute(l) ? null : icon(l.pt)))
    // the map's own buttons (zoom, full screen) are obstacles too — a label under them is unreadable
    const host = box.current?.parentElement
    const origin = m.getContainer().getBoundingClientRect()
    const controls: Rect[] = Array.from(host?.querySelectorAll<HTMLElement>('.leaflet-control-zoom, .pin-map-full-btn') || []).map((el) => {
      const b = el.getBoundingClientRect()
      return { x: b.left - origin.left - 4, y: b.top - origin.top - 4, w: b.width + 8, h: b.height + 8 }
    })
    const placed: Rect[] = [...controls]
    items.forEach((l, i) => {
      delete l.el!.dataset.collapsed // measure with the label shown
      const w = l.el!.offsetWidth, h = l.el!.offsetHeight
      // another pin just above this one → this (lower) one goes underneath first
      const below = items.some((o, j) => j !== i && o.pt.y < l.pt.y && l.pt.y - o.pt.y < h + 2 * GAP + 12 && Math.abs(o.pt.x - l.pt.x) < w)
      const order = l.keep && kept.current.has(l.id) ? [kept.current.get(l.id)!] : below ? (['bottom', 'top', 'right', 'left'] as const) : PLACES
      let best: (typeof PLACES)[number] = order[0], bestCost = Infinity, bestRect: Rect | null = null, bestHit = 0
      for (const place of order) {
        const r = rectAt(place, l.pt.x, l.pt.y, w, h)
        // hit = covers a label already placed or any other pin's icon (both stay visible)
        let hit = 0
        for (const p of placed) hit += overlap(r, p)
        icons.forEach((s, j) => { if (s && j !== i) hit += overlap(r, s) })
        // a label cut by the map edge is as bad as a covered one (owner 2026-12-26: venue name ran off the right)
        const cost = (hit + (w * h - overlap(r, { x: 0, y: 0, w: size.x, h: size.y }))) * 4
        if (cost < bestCost - 0.5) { best = place; bestCost = cost; bestRect = r; bestHit = hit }
      }
      // owner 2026-12-10: labels must NEVER overlap. No clean side → an ordinary pin (hotel, venue) shows its
      // icon only (name on hover/tap, full screen has room), a route label is dropped (the km is in the hotel
      // card). Only the pin being edited / the selected hotel always keep their label — they are placed first.
      const collapse = bestHit > 4 && l.prio <= 2
      if (l.tip) {
        // icon-only pins get their name as a hover tooltip; labelled ones must not (it would repeat the label)
        if (collapse && !l.marker.getTooltip()) l.marker.bindTooltip(escapeHtml(l.tip), { direction: 'top', offset: [0, -30], className: 'pin-map-tip' })
        if (!collapse && l.marker.getTooltip()) l.marker.unbindTooltip()
      }
      // an icon-only pin sits above labels: the selected hotel's label (never collapsed) can't hide it
      if (!isRoute(l)) l.marker.setZIndexOffset(collapse ? 5000 : l.prio * 500)
      if (collapse) {
        l.el!.dataset.collapsed = isRoute(l) ? 'hide' : '1'
        l.el!.dataset.place = 'top'
        return
      }
      l.el!.dataset.place = best
      if (l.keep) kept.current.set(l.id, best)
      placed.push(bestRect!)
    })
  }

  // create the map once
  useEffect(() => {
    let dead = false
    import('leaflet').then((L) => {
      if (dead || !box.current || map.current) return
      const m = L.map(box.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: true, keyboard: false })
      const t = TILES[tiles]
      L.tileLayer(t.url, { subdomains: t.subdomains, attribution: t.attribution, maxZoom: 18 }).addTo(m)
      map.current = m
      layer.current = L.layerGroup().addTo(m)
      m.setView([0, 0], 2)
      m.on('click', (e: any) => clickRef.current?.(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))))
      m.on('zoomend', layout)
      // shown after being hidden (folded card, tab) or resized → Leaflet must re-measure
      const ro = new ResizeObserver(() => { if (map.current === m && box.current?.offsetWidth) { m.invalidateSize(); if (!touched.current) import('leaflet').then((L) => drawRef.current(L)); else layout() } })
      ro.observe(box.current)
      m.on('unload', () => ro.disconnect())
      for (const ev of ['mousedown', 'touchstart', 'wheel']) box.current.addEventListener(ev, () => { touched.current = true }, { passive: true })
      drawRef.current(L)
    })
    return () => {
      dead = true
      map.current?.remove()
      map.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles])

  const draw = (L: typeof import('leaflet')) => {
    const m = map.current
    if (!m || !layer.current) return
    layer.current.clearLayers()
    labels.current = []
    const valid = pins.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    const routes = lines.filter((l) => l.points.length > 1)

    for (const r of routes) {
      L.polyline(r.points, { color: '#1e293b', weight: 7, opacity: 0.25, interactive: false }).addTo(layer.current)
      L.polyline(r.points, { color: '#2563eb', weight: 4, opacity: 0.9, interactive: false }).addTo(layer.current)
      if (r.label) {
        const mid = r.points[Math.floor(r.points.length / 2)]
        const icon = L.divIcon({ className: '', iconSize: [0, 0], iconAnchor: [0, 0], html: `<div class="pin-map-pin is-route">🚗<span>${escapeHtml(r.label)}</span></div>` })
        labels.current.push({ marker: L.marker(mid, { icon, interactive: false, keyboard: false, zIndexOffset: 100 }).addTo(layer.current), prio: 0, id: `route:${r.id}` })
      }
    }

    for (const group of groupSameSpot(valid)) {
      const p = group.length > 1 ? { ...group[0], active: group.some((g) => g.active), compact: false } : group[0]
      // a shared marker: one line per pin, each line picks its own pin
      const body = group.length > 1
        ? `<span class="pin-map-group">${group.map((g) => `<span class="pin-map-group-row${g.active ? ' is-active' : ''}" data-pin="${escapeHtml(g.id)}">🏨${labelHtml(g.label)}</span>`).join('')}</span>`
        : labelHtml(p.label)
      const icon = L.divIcon({
        className: '',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        html: `<div class="pin-map-pin${p.kind === 'venue' ? ' is-venue' : ''}${p.active && group.length === 1 ? ' is-active' : ''}${group.length > 1 ? ' is-group' : ''}${p.draggable ? ' is-draggable' : ''}${p.compact ? ' is-compact' : ''}">${group.length > 1 ? '' : p.kind === 'venue' ? '🏆' : '🏨'}${body}</div>`,
      })
      const prio = p.draggable ? 4 : p.active ? 3 : p.kind === 'venue' ? 2 : 1
      const mk = L.marker([p.lat, p.lng], { icon, keyboard: false, draggable: !!p.draggable, zIndexOffset: prio * 500 }).addTo(layer.current)
      const tip = group.map((g) => g.label).join('\n')
      labels.current.push({ marker: mk, prio, id: p.id, keep: !!p.draggable, tip: p.compact ? undefined : tip })
      if (p.compact) mk.bindTooltip(escapeHtml(p.label), { direction: 'top', offset: [0, -30], className: 'pin-map-tip' })
      if (p.kind !== 'venue') mk.on('click', (e: any) => {
        const row = (e.originalEvent?.target as HTMLElement | null)?.closest?.('[data-pin]') as HTMLElement | null
        pickRef.current?.(row?.dataset.pin || p.id)
      })
      if (p.draggable) {
        // Leaflet starts a marker drag after 3 px — raise it so a wobbly click never moves the pin
        const d = (mk as any).dragging?._draggable
        if (d) d.options.clickTolerance = DRAG_MIN_PX
        mk.on('dragend', () => {
          const ll = mk.getLatLng()
          moveRef.current?.(p.id, Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)))
        })
      }
    }

    const all: [number, number][] = [...valid.map((p) => [p.lat, p.lng] as [number, number]), ...routes.flatMap((r) => r.points)]
    const sz = m.getSize()
    // not laid out yet (hidden step/tab) → fitting now zooms out to the world; the ResizeObserver redraws later
    if (!touched.current && all.length && sz.x > 0 && sz.y > 0) {
      if (all.length === 1) m.setView(all[0], 14)
      // room for labels beside edge pins, but never more than a slice of a small map
      else m.fitBounds(L.latLngBounds(all), { padding: [Math.min(80, sz.x * 0.15), Math.min(64, sz.y * 0.15)], maxZoom: 16 })
    }
    layout()
  }
  drawRef.current = draw

  useEffect(() => {
    if (refit === undefined) return
    touched.current = false
    if (map.current) import('leaflet').then((L) => draw(L))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refit])

  // redraw when pins/lines change (selection highlight, new route)
  useEffect(() => {
    if (!map.current) return
    import('leaflet').then((L) => draw(L))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(pins), JSON.stringify(lines)])

  // full screen: resize Leaflet to the new box, show everything again, Esc closes
  useEffect(() => {
    const m = map.current
    if (!m) return
    m.invalidateSize()
    touched.current = false
    import('leaflet').then((L) => draw(L))
    if (!full) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full])

  return (
    <div className={cn('pin-map', full && 'pin-map-full', !full && className)}>
      <div ref={box} className="pin-map-canvas" />
      <Tooltip label={full ? tr('ย่อกลับ (Esc)') : tr('ดูแผนที่เต็มจอ')}>
        <Button type="button" variant="outline" size="icon" className="pin-map-full-btn" onClick={() => setFull((f) => !f)}>
          {full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
        </Button>
      </Tooltip>
    </div>
  )
}
