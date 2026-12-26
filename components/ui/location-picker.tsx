'use client'

// Place a pin without typing coordinates:
//   no pin yet → click the map to drop it · pin exists → DRAG it (clicks on the map do nothing,
//   so tapping a POI icon can't move it by accident — owner 9 Dec 2026) · or paste an Amap /
//   Google Maps link. "คืนตำแหน่งเดิม" goes back to the saved spot; nothing is stored until the
//   page's own save button. China → Amap tiles, so the pin is GCJ-02 like Amap itself.
// `context` = other pins for reference (venue while placing a hotel, hotels while placing the venue).
// `routeTo` = draw the driving route from this pin to that spot (hotel → venue) + its km / minutes.

import { useState } from 'react'
import { Car, ExternalLink, Hand, MapPin as MapPinIcon, Undo2 } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { PinMap, type MapPin } from '@/components/ui/pin-map'
import { directionsLink, mapLink } from '@/lib/vex/trip-pricing'
import { routeText, useRoutes } from '@/lib/geo/use-routes'

export interface LatLng { lat: number | null; lng: number | null }

/** Reads coordinates from an Amap link (position=lng,lat), a Google link (@lat,lng · q=lat,lng) or plain "lat, lng". */
export function parseLocation(text: string): LatLng | null {
  const s = decodeURIComponent(text.trim())
  const amap = s.match(/[?&](?:position|location|center)=(-?\d+\.\d+),(-?\d+\.\d+)/)
  if (amap) return { lng: Number(amap[1]), lat: Number(amap[2]) }
  const google = s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || s.match(/[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/)
  if (google) return { lat: Number(google[1]), lng: Number(google[2]) }
  const plain = s.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/)
  if (!plain) return null
  let a = Number(plain[1]); let b = Number(plain[2])
  if (Math.abs(a) > 90 && Math.abs(b) <= 90) [a, b] = [b, a] // Amap copies "lng,lat"
  return { lat: a, lng: b }
}

export function LocationPicker({ value, onChange, name, countryCode, kind = 'place', context = [], routeTo }: {
  value: LatLng; onChange: (v: LatLng) => void; name: string; countryCode: string | null | undefined
  /** what is being placed: venue = red 🏆 pin, place = blue 🏨 pin */
  kind?: 'venue' | 'place'
  context?: MapPin[]
  /** e.g. the venue: route from this pin to it */
  routeTo?: { lat: number; lng: number; label: string } | null
}) {
  const [saved] = useState(value) // value when the page loaded = last saved
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const [refit, setRefit] = useState(0)
  const has = value.lat != null && value.lng != null
  const moved = value.lat !== saved.lat || value.lng !== saved.lng
  const pins: MapPin[] = [
    ...context.map((c) => ({ ...c, compact: true })),
    ...(has ? [{ id: 'me', label: name || 'ตำแหน่ง', lat: value.lat!, lng: value.lng!, kind, active: kind !== 'venue', draggable: true }] : []),
  ]
  const china = countryCode === 'CN'
  const pair = has && routeTo ? [{ key: 'r', from: { lat: value.lat!, lng: value.lng! }, to: routeTo }] : []
  const route = useRoutes(pair, china).r
  const lines = route ? [{ id: 'r', points: route.line, label: routeText(route) }] : []
  // with a route target the link opens directions (hotel → venue), otherwise the pin itself
  const here = { lat: value.lat, lng: value.lng, name: name || 'ตำแหน่ง' }
  const link = !has ? null : routeTo ? directionsLink(countryCode, here, { ...routeTo, name: routeTo.label }) : mapLink(countryCode, here)
  const mapName = countryCode === 'CN' ? 'Amap' : 'Google Maps'

  const paste = (t: string) => {
    setText(t)
    if (!t.trim()) return setBad(false)
    const p = parseLocation(t)
    setBad(!p)
    if (p) { onChange(p); setRefit((n) => n + 1) }
  }
  const revert = () => { onChange(saved); setText(''); setBad(false); setRefit((n) => n + 1) }

  return (
    <div className="space-y-2">
      <PinMap
        pins={pins}
        lines={lines}
        tiles={china ? 'amap' : 'osm'}
        onMapClick={has ? undefined : (lat, lng) => onChange({ lat, lng })}
        onPinMove={(id, lat, lng) => id === 'me' && onChange({ lat, lng })}
        refit={refit}
        className="h-80"
      />
      <Input value={text} onChange={(e) => paste(e.target.value)} placeholder={`หรือวางลิงก์ ${mapName} ตรงนี้`} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {bad ? <span className="text-red-600">อ่านตำแหน่งจากลิงก์นี้ไม่ได้ — เปิดลิงก์แล้วก๊อปลิงก์เต็มมาวาง</span>
          : has ? <span className="flex items-center gap-1 text-gray-600"><Hand className="h-4 w-4 text-blue-600" />ลากหมุดเพื่อย้าย</span>
            : <span className="flex items-center gap-1 text-gray-600"><MapPinIcon className="h-4 w-4 text-primary" />ซูมไปที่ตำแหน่ง แล้วคลิก 1 ครั้งเพื่อปักหมุด</span>}
        {route && <span className="flex items-center gap-1 font-medium text-gray-800"><Car className="h-4 w-4 text-blue-600" />ไป{routeTo!.label} {routeText(route)}</span>}
        {moved && <span className="text-amber-700">ย้ายแล้ว · ยังไม่บันทึกจนกว่าจะกด “บันทึกการตั้งค่า”</span>}
        {moved && saved.lat != null && <Button type="button" variant="outline" size="sm" onClick={revert}><Undo2 className="h-4 w-4 mr-1" />คืนตำแหน่งเดิม</Button>}
        {link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">{routeTo ? 'ดูเส้นทางใน' : 'เช็คใน'} {mapName}<ExternalLink className="h-4 w-4" /></a>}
      </div>
    </div>
  )
}
