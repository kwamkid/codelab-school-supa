'use client'

// Small interactive map with labelled pins (Leaflet, loaded only in the browser).
// tiles="amap" = AutoNavi/Amap tiles for China — pins must then be GCJ-02 coordinates (what Amap shows);
// Google/OSM are 300–500 m off inside China. tiles="osm" = OpenStreetMap everywhere else.
// Pin look lives in globals.css (.pin-map-pin, .is-active, .is-venue, .is-compact).
// `compact` pins (reference pins around the one being edited) show only their icon — the name is a
// hover tooltip — so labels don't cover each other; full screen (button top right) shows every label.
// Owner 9 Dec 2026: a click on a draggable pin moved it a few px and the page jumped → drags under
// DRAG_MIN_PX snap back, nothing in the map takes keyboard focus, and the view auto-fits only until
// the user touches the map (placing the first pin used to re-centre + zoom → "the pin jumps").

import { useEffect, useRef, useState } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export interface MapPin { id: string; label: string; lat: number; lng: number; kind?: 'venue' | 'place'; active?: boolean; draggable?: boolean; compact?: boolean }

const DRAG_MIN_PX = 10

const TILES = {
  amap: { url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', subdomains: '1234', attribution: '© 高德地图 AutoNavi' },
  osm: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', subdomains: 'abc', attribution: '© OpenStreetMap' },
} as const

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function PinMap({ pins, tiles = 'osm', onPick, onMapClick, onPinMove, refit, className }: {
  pins: MapPin[]; tiles?: keyof typeof TILES; onPick?: (id: string) => void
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
  const pickRef = useRef(onPick)
  pickRef.current = onPick
  const clickRef = useRef(onMapClick)
  clickRef.current = onMapClick
  const moveRef = useRef(onPinMove)
  moveRef.current = onPinMove
  const fitted = useRef(false)
  const [full, setFull] = useState(false)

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
      // once the user touches the map, the view is theirs: a pin placed/moved must not re-centre or zoom it
      for (const ev of ['mousedown', 'touchstart', 'wheel']) box.current.addEventListener(ev, () => { fitted.current = true }, { passive: true })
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
    const valid = pins.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    for (const p of valid) {
      const icon = L.divIcon({
        className: '',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        html: `<div class="pin-map-pin${p.kind === 'venue' ? ' is-venue' : ''}${p.active ? ' is-active' : ''}${p.draggable ? ' is-draggable' : ''}${p.compact ? ' is-compact' : ''}">${p.kind === 'venue' ? '🏆' : '🏨'}<span class="pin-map-label">${escapeHtml(p.label)}</span></div>`,
      })
      const mk = L.marker([p.lat, p.lng], { icon, keyboard: false, draggable: !!p.draggable, zIndexOffset: p.compact ? 2000 : p.active || p.draggable ? 1000 : p.kind === 'venue' ? 500 : 0 }).addTo(layer.current)
      if (p.compact) mk.bindTooltip(escapeHtml(p.label), { direction: 'top', offset: [0, -30], className: 'pin-map-tip' })
      if (p.kind !== 'venue') mk.on('click', () => pickRef.current?.(p.id))
      if (p.draggable) {
        let start: { ll: any; pt: any } | null = null
        mk.on('dragstart', () => { start = { ll: mk.getLatLng(), pt: m.latLngToContainerPoint(mk.getLatLng()) } })
        mk.on('dragend', () => {
          const ll = mk.getLatLng()
          // a click that wobbled a few px is not a move
          if (start && m.latLngToContainerPoint(ll).distanceTo(start.pt) < DRAG_MIN_PX) { mk.setLatLng(start.ll); return }
          moveRef.current?.(p.id, Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)))
        })
      }
    }
    if (!fitted.current && valid.length) {
      fitted.current = true
      if (valid.length === 1) m.setView([valid[0].lat, valid[0].lng], 14)
      else m.fitBounds(L.latLngBounds(valid.map((p) => [p.lat, p.lng] as [number, number])), { padding: [64, 64], maxZoom: 15 })
    }
  }

  useEffect(() => {
    if (refit === undefined) return
    fitted.current = false
    if (map.current) import('leaflet').then((L) => draw(L))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refit])

  // redraw pins when they change (selection highlight)
  useEffect(() => {
    if (!map.current) return
    import('leaflet').then((L) => draw(L))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(pins)])

  // full screen: resize Leaflet to the new box, wheel zoom on, Esc closes
  useEffect(() => {
    const m = map.current
    if (!m) return
    m.invalidateSize()
    fitted.current = false // the box changed size → show every pin again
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
