'use client'

// Pick a place without typing coordinates: click the map to drop the pin, or paste an
// Amap / Google Maps link (or "lat, lng") into the box. China → Amap tiles, so the pin is in
// GCJ-02 like Amap itself (Google coords inside China are 300–500 m off).
// `context` = other pins shown for reference (e.g. the venue while placing a hotel).

import { useState } from 'react'
import { ExternalLink, MapPin as MapPinIcon, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { PinMap, type MapPin } from '@/components/ui/pin-map'
import { mapLink } from '@/lib/vex/trip-pricing'

export interface LatLng { lat: number | null; lng: number | null }

/** Reads coordinates from an Amap link (position=lng,lat · p=…,lat,lng), a Google link (@lat,lng · q=lat,lng) or plain "lat, lng". */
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

export function LocationPicker({ value, onChange, name, countryCode, context = [] }: {
  value: LatLng; onChange: (v: LatLng) => void; name: string; countryCode: string | null | undefined; context?: MapPin[]
}) {
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const [refit, setRefit] = useState(0)
  const has = value.lat != null && value.lng != null
  const pins: MapPin[] = [...context, ...(has ? [{ id: 'me', label: name || 'ตำแหน่ง', lat: value.lat!, lng: value.lng!, active: true }] : [])]
  const link = has ? mapLink(countryCode, { lat: value.lat, lng: value.lng, name: name || 'ตำแหน่ง' }) : null

  const paste = (t: string) => {
    setText(t)
    if (!t.trim()) return setBad(false)
    const p = parseLocation(t)
    setBad(!p)
    if (p) { onChange(p); setRefit((n) => n + 1) }
  }

  return (
    <div className="space-y-2">
      <PinMap pins={pins} tiles={countryCode === 'CN' ? 'amap' : 'osm'} onMapClick={(lat, lng) => onChange({ lat, lng })} refit={refit} className="h-64" />
      <div className="flex items-center gap-2">
        <Input value={text} onChange={(e) => paste(e.target.value)} placeholder={countryCode === 'CN' ? 'วางลิงก์ Amap หรือคลิกบนแผนที่' : 'วางลิงก์ Google Maps หรือคลิกบนแผนที่'} className="flex-1 min-w-0" />
        {has && <Button type="button" variant="ghost" size="icon" onClick={() => onChange({ lat: null, lng: null })} aria-label="ล้างหมุด"><X className="h-5 w-5 text-gray-500" /></Button>}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 text-sm text-gray-500">
        {bad ? <span className="text-red-600">อ่านตำแหน่งจากข้อความนี้ไม่ได้</span>
          : has ? <span className="flex items-center gap-1"><MapPinIcon className="h-4 w-4 text-primary" />ปักแล้ว · คลิกที่อื่นเพื่อย้าย</span>
            : <span>ยังไม่ได้ปัก · ซูมแล้วคลิกตรงตำแหน่ง</span>}
        {link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">เช็คใน {countryCode === 'CN' ? 'Amap' : 'Google Maps'}<ExternalLink className="h-3.5 w-3.5" /></a>}
      </p>
    </div>
  )
}
