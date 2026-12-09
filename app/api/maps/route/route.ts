import { NextRequest, NextResponse } from 'next/server'
import { gcj02ToWgs84, wgs84ToGcj02 } from '@/lib/geo/china-coords'

// Driving route between two points (hotel → venue) for the trip maps: distance, time, line.
// OSRM (OpenStreetMap) — no key. `cn=1` = points are GCJ-02 (Amap): converted to WGS-84 for OSRM
// and the line converted back so it sits on the Amap tiles. Public (LIFF parents use it too):
// only coordinates go in, nothing personal. Answers are cached in memory + by the browser/CDN.

const SERVERS = ['https://router.project-osrm.org', 'https://routing.openstreetmap.de/routed-car']
const cache = new Map<string, { km: number; minutes: number; line: [number, number][] }>()

const point = (s: string | null) => {
  const m = s?.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/)
  if (!m) return null
  const lat = Number(m[1]), lng = Number(m[2])
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [Number(lat.toFixed(5)), Number(lng.toFixed(5))] as [number, number] : null
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const from = point(q.get('from')), to = point(q.get('to'))
  if (!from || !to) return NextResponse.json({ error: 'from/to = lat,lng' }, { status: 400 })
  const cn = q.get('cn') === '1'
  const key = `${from}|${to}|${cn}`
  let hit = cache.get(key)
  if (!hit) {
    const [a, b] = cn ? [gcj02ToWgs84(...from), gcj02ToWgs84(...to)] : [from, to]
    const path = `/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`
    for (const base of SERVERS) {
      try {
        const res = await fetch(base + path, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'trip-map/1.0' } })
        const j = await res.json()
        const r = j?.routes?.[0]
        if (j?.code !== 'Ok' || !r) continue
        const line = (r.geometry.coordinates as [number, number][]).map(([lng, lat]) => {
          const [y, x] = cn ? wgs84ToGcj02(lat, lng) : [lat, lng]
          return [Number(y.toFixed(6)), Number(x.toFixed(6))] as [number, number]
        })
        hit = { km: Math.round(r.distance / 100) / 10, minutes: Math.max(1, Math.round(r.duration / 60)), line }
        if (cache.size > 500) cache.clear()
        cache.set(key, hit)
        break
      } catch { /* next server */ }
    }
  }
  if (!hit) return NextResponse.json({ error: 'route unavailable' }, { status: 502 })
  return NextResponse.json(hit, { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } })
}
