'use client'

// Small interactive map with labelled pins (Leaflet, loaded only in the browser).
// tiles="amap" = AutoNavi/Amap tiles for China — pins must then be GCJ-02 coordinates (what Amap shows);
// Google/OSM are 300–500 m off inside China. tiles="osm" = OpenStreetMap everywhere else.
// Pin look lives in globals.css (.pin-map-pin, .is-active, .is-venue, .is-compact, .is-route, data-place).
//
// Owner 9 Dec 2026:
// • labels must never cover each other → after every draw/zoom each label is measured and put on the
//   side of its spot (top · bottom · right · left) that overlaps least with labels and spots already placed
//   (priority: pin being edited → selected → venue → others → route distance)
// • `compact` pins (reference pins around the one being edited) show only their icon, name on hover;
//   full screen (button top right) shows every label
// • `lines` = driving routes (hotel → venue) drawn with a distance bubble
// • a click on a draggable pin that wobbles < DRAG_MIN_PX snaps back; nothing takes keyboard focus;
//   the view auto-fits only until the user touches the map (placing a pin used to re-centre + zoom)

import { useEffect, useRef, useState } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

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

type Rect = { x: number; y: number; w: number; h: number }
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
  const labels = useRef<{ marker: any; prio: number }[]>([])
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
    const spots: Rect[] = items.map((l) => ({ x: l.pt.x - 6, y: l.pt.y - 6, w: 12, h: 12 }))
    const placed: Rect[] = []
    items.forEach((l, i) => {
      const w = l.el!.offsetWidth, h = l.el!.offsetHeight
      let best: (typeof PLACES)[number] = 'top', bestCost = Infinity, bestRect: Rect | null = null
      for (const place of PLACES) {
        const r = rectAt(place, l.pt.x, l.pt.y, w, h)
        let cost = 0
        for (const p of placed) cost += overlap(r, p)
        spots.forEach((s, j) => { if (j !== i) cost += overlap(r, s) * 4 })
        if (cost < bestCost - 0.5) { best = place; bestCost = cost; bestRect = r }
      }
      l.el!.dataset.place = best
      placed.push(bestRect!)
    })
  }

  // create the map once
  useEffect(() => {
    let dead = false
    import('leaflet').then((L) => {
      if (dead || !box.current || map.current) return
      const m = L.map(box.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, keyboard: false })
      const t = TILES[tiles]
      L.tileLayer(t.url, { subdomains: t.subdomains, attribution: t.attribution, maxZoom: 18 }).addTo(m)
      map.current = m
      layer.current = L.layerGroup().addTo(m)
      m.setView([0, 0], 2)
      m.on('click', (e: any) => clickRef.current?.(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))))
      m.on('zoomend', layout)
      for (const ev of ['mousedown', 'touchstart', 'wheel']) box.current.addEventListener(ev, () => { touched.current = true }, { passive: true })
      draw(L)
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
        labels.current.push({ marker: L.marker(mid, { icon, interactive: false, keyboard: false, zIndexOffset: 100 }).addTo(layer.current), prio: 0 })
      }
    }

    for (const p of valid) {
      const icon = L.divIcon({
        className: '',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        html: `<div class="pin-map-pin${p.kind === 'venue' ? ' is-venue' : ''}${p.active ? ' is-active' : ''}${p.draggable ? ' is-draggable' : ''}${p.compact ? ' is-compact' : ''}">${p.kind === 'venue' ? '🏆' : '🏨'}<span class="pin-map-label">${escapeHtml(p.label)}</span></div>`,
      })
      const prio = p.draggable ? 4 : p.active ? 3 : p.kind === 'venue' ? 2 : 1
      const mk = L.marker([p.lat, p.lng], { icon, keyboard: false, draggable: !!p.draggable, zIndexOffset: prio * 500 }).addTo(layer.current)
      labels.current.push({ marker: mk, prio })
      if (p.compact) mk.bindTooltip(escapeHtml(p.label), { direction: 'top', offset: [0, -30], className: 'pin-map-tip' })
      if (p.kind !== 'venue') mk.on('click', () => pickRef.current?.(p.id))
      if (p.draggable) {
        let start: { ll: any; pt: any } | null = null
        mk.on('dragstart', () => { start = { ll: mk.getLatLng(), pt: m.latLngToContainerPoint(mk.getLatLng()) } })
        mk.on('dragend', () => {
          const ll = mk.getLatLng()
          // a click that wobbled a few px is not a move
          if (start && m.latLngToContainerPoint(ll).distanceTo(start.pt) < DRAG_MIN_PX) { mk.setLatLng(start.ll); layout(); return }
          moveRef.current?.(p.id, Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)))
        })
      }
    }

    const all: [number, number][] = [...valid.map((p) => [p.lat, p.lng] as [number, number]), ...routes.flatMap((r) => r.points)]
    if (!touched.current && all.length) {
      if (all.length === 1) m.setView(all[0], 14)
      else m.fitBounds(L.latLngBounds(all), { padding: [56, 56], maxZoom: 16 })
    }
    layout()
  }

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

  // full screen: resize Leaflet to the new box, show everything again, wheel zoom on, Esc closes
  useEffect(() => {
    const m = map.current
    if (!m) return
    m.invalidateSize()
    touched.current = false
    import('leaflet').then((L) => draw(L))
    if (full) m.scrollWheelZoom.enable(); else m.scrollWheelZoom.disable()
    if (!full) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full])

  return (
    <div className={cn('pin-map', full && 'pin-map-full', !full && className)}>
      <div ref={box} className="pin-map-canvas" />
      <Tooltip label={full ? 'ย่อกลับ (Esc)' : 'ดูแผนที่เต็มจอ'}>
        <Button type="button" variant="outline" size="icon" className="pin-map-full-btn" onClick={() => setFull((f) => !f)}>
          {full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
        </Button>
      </Tooltip>
    </div>
  )
}
