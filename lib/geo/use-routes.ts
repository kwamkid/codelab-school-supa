'use client'

// Driving routes for map pins (hotel → venue): one fetch per pair to /api/maps/route, kept in
// module memory so re-renders, tab switches and other maps on the page reuse it.

import { useEffect, useState } from 'react'
import { tr } from '@/lib/i18n/parent'

export interface RouteInfo { km: number; minutes: number; line: [number, number][] }
export interface RoutePair { key: string; from: { lat: number; lng: number }; to: { lat: number; lng: number } }

const memo = new Map<string, Promise<RouteInfo | null>>()

const pairId = (p: RoutePair, china: boolean) => `${p.from.lat},${p.from.lng}|${p.to.lat},${p.to.lng}|${china}`

const fetchRoute = (p: RoutePair, china: boolean) => {
  const id = pairId(p, china)
  if (!memo.has(id)) {
    const url = `/api/maps/route?from=${p.from.lat},${p.from.lng}&to=${p.to.lat},${p.to.lng}${china ? '&cn=1' : ''}`
    const pr = fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    pr.then((v) => { if (!v) memo.delete(id) }) // failed → try again next time
    memo.set(id, pr)
  }
  return memo.get(id)!
}

/** distance text: "450 ม." · "9.7 กม." */
export const kmText = (km: number) => (km < 1 ? tr('{0} ม.', Math.round(km * 1000)) : tr('{0} กม.', km.toLocaleString('th-TH', { maximumFractionDigits: 1 })))
export const routeText = (r: RouteInfo) => tr('{0} · ขับรถ ~{1} นาที', kmText(r.km), r.minutes)

export function useRoutes(pairs: RoutePair[], china: boolean): Record<string, RouteInfo | null | undefined> {
  const [out, setOut] = useState<Record<string, RouteInfo | null>>({})
  const sig = JSON.stringify(pairs) + china
  useEffect(() => {
    let dead = false
    for (const p of pairs) {
      const id = pairId(p, china)
      fetchRoute(p, china).then((r) => { if (!dead) setOut((o) => (o[id] === r ? o : { ...o, [id]: r })) })
    }
    return () => { dead = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  // a pair whose points changed shows nothing until its new route arrives
  return Object.fromEntries(pairs.map((p) => [p.key, out[pairId(p, china)]]))
}
