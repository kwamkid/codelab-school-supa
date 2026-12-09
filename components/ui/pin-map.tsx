'use client'

// Small interactive map with labelled pins (Leaflet, loaded only in the browser).
// tiles="amap" = AutoNavi/Amap tiles for China — pins must then be GCJ-02 coordinates (what Amap shows);
// Google/OSM are 300–500 m off inside China. tiles="osm" = OpenStreetMap everywhere else.
// Pin look lives in globals.css (.pin-map-pin, .is-active, .is-venue).

import { useEffect, useRef } from 'react'
import 'leaflet/dist/leaflet.css'
import { cn } from '@/lib/utils'

export interface MapPin { id: string; label: string; lat: number; lng: number; kind?: 'venue' | 'place'; active?: boolean }

const TILES = {
  amap: { url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', subdomains: '1234', attribution: '© 高德地图 AutoNavi' },
  osm: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', subdomains: 'abc', attribution: '© OpenStreetMap' },
} as const

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function PinMap({ pins, tiles = 'osm', onPick, className }: { pins: MapPin[]; tiles?: keyof typeof TILES; onPick?: (id: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<any>(null)
  const layer = useRef<any>(null)
  const pickRef = useRef(onPick)
  pickRef.current = onPick
  const fitted = useRef(false)

  // create the map once
  useEffect(() => {
    let dead = false
    import('leaflet').then((L) => {
      if (dead || !box.current || map.current) return
      const m = L.map(box.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false })
      const t = TILES[tiles]
      L.tileLayer(t.url, { subdomains: t.subdomains, attribution: t.attribution, maxZoom: 18 }).addTo(m)
      map.current = m
      layer.current = L.layerGroup().addTo(m)
      m.setView([0, 0], 2)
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
        html: `<div class="pin-map-pin${p.kind === 'venue' ? ' is-venue' : ''}${p.active ? ' is-active' : ''}">${p.kind === 'venue' ? '🏆 ' : ''}${escapeHtml(p.label)}</div>`,
      })
      const mk = L.marker([p.lat, p.lng], { icon, zIndexOffset: p.active || p.kind === 'venue' ? 1000 : 0 }).addTo(layer.current)
      if (p.kind !== 'venue') mk.on('click', () => pickRef.current?.(p.id))
    }
    if (!fitted.current && valid.length) {
      fitted.current = true
      if (valid.length === 1) m.setView([valid[0].lat, valid[0].lng], 15)
      else m.fitBounds(L.latLngBounds(valid.map((p) => [p.lat, p.lng] as [number, number])), { padding: [48, 48], maxZoom: 16 })
    }
  }

  // redraw pins when they change (selection highlight)
  useEffect(() => {
    if (!map.current) return
    import('leaflet').then((L) => draw(L))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(pins)])

  return <div ref={box} className={cn('pin-map', className)} />
}
