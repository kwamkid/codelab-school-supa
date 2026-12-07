'use client'

// Admin editor for one overseas trip: basics, deadline, prices, info page,
// hotels (+ room types) and airport transfers. Saves the whole config in one PUT —
// rows keep their ids so parents' existing picks survive edits.
// trip.id === '' = a new trip: nothing is written until the admin presses บันทึก (POST).
// Bank accounts are per branch (Settings → การชำระเงิน), not per trip.

import { useState } from 'react'
import { toast } from 'sonner'
import Link from 'next/link'
import { Plus, Trash2, Save, Hotel, Bus, Info, Landmark, Receipt } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { NumberInput } from '@/components/ui/number-input'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { TimePicker } from '@/components/ui/time-range-picker'
import { authFetch } from '@/lib/auth-fetch'
import { useAdminJson } from '@/hooks/useAdminJson'
import { bangkokIso, bangkokParts } from '@/lib/format'
import { TripInfoFrame } from '@/components/vex/trips/trip-info-frame'
import { FormSelect } from '@/components/ui/form-select'
import { Checkbox } from '@/components/ui/checkbox'
import { CountryFlag, COUNTRY_OPTIONS } from '@/components/ui/country-flag'
import { LevelBadge } from '@/components/vex/level-badge'
import { LEVELS } from '@/lib/vex/types'
import type { TripConfig, TripHotel, TripTransfer } from '@/lib/vex/trip-types'

type HotelDraft = Omit<TripHotel, 'trip_id' | 'roomTypes'> & { roomTypes: any[] }
type TransferDraft = Omit<TripTransfer, 'trip_id'>

const tmpId = () => `new-${Math.random().toString(36).slice(2, 9)}`
const realId = (id: string) => (id.startsWith('new-') ? undefined : id)

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-base">{label}</Label>
      {children}
      {hint && <p className="text-sm text-gray-500">{hint}</p>}
    </div>
  )
}

export function TripSettingsForm({ trip, onSaved }: { trip: TripConfig; onSaved: (id: string) => void }) {
  const isNew = !trip.id
  const { data: seasonData } = useAdminJson<{ seasons: { code: string; name: string; worlds_end: string | null; current: boolean }[] }>('/api/admin/vex/trips?seasons=1')
  const seasons = seasonData?.seasons || []
  const dl = bangkokParts(trip.deadline)
  const [f, setF] = useState({
    name: trip.name,
    season: trip.season,
    country_code: trip.country_code || '',
    city: trip.city || '',
    levels: trip.levels || [],
    date_start: trip.date_start || '',
    date_end: trip.date_end || '',
    deadline_date: dl.date,
    deadline_time: dl.time || '23:59',
    is_open: trip.is_open,
    coach_fee_per_kid: trip.coach_fee_per_kid,
    meal_count: trip.meal_count,
    meal_price: trip.meal_price,
    info_html: trip.info_html || '',
  })
  const [hotels, setHotels] = useState<HotelDraft[]>(trip.hotels.map((h) => ({ ...h, roomTypes: h.roomTypes.map((r) => ({ ...r })) })))
  const [transfers, setTransfers] = useState<TransferDraft[]>(trip.transfers.map((t) => ({ ...t })))
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }))

  const setHotel = (i: number, patch: Partial<HotelDraft>) => setHotels((hs) => hs.map((h, k) => (k === i ? { ...h, ...patch } : h)))
  const setRoom = (hi: number, ri: number, patch: any) =>
    setHotels((hs) => hs.map((h, k) => (k === hi ? { ...h, roomTypes: h.roomTypes.map((r, j) => (j === ri ? { ...r, ...patch } : r)) } : h)))
  const setTransfer = (i: number, patch: Partial<TransferDraft>) => setTransfers((ts) => ts.map((t, k) => (k === i ? { ...t, ...patch } : t)))

  const save = async () => {
    if (!f.name.trim()) return toast.error('กรุณาใส่ชื่อทริป')
    if (!f.deadline_date) return toast.error('กรุณาเลือกวันเดดไลน์')
    setSaving(true)
    try {
      const body = {
        ...f,
        deadline: bangkokIso(f.deadline_date, f.deadline_time),
        hotels: hotels.map((h) => ({ id: realId(h.id), name: h.name, note: h.note, roomTypes: h.roomTypes.map((r) => ({ id: realId(r.id), name: r.name, capacity: r.capacity, price_per_night: r.price_per_night })) })),
        transfers: transfers.map((t) => ({ ...t, id: realId(t.id) })),
      }
      const res = await authFetch(isNew ? '/api/admin/vex/trips' : `/api/admin/vex/trips/${trip.id}`, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success(isNew ? 'สร้างทริปแล้ว' : 'บันทึกแล้ว')
      onSaved(isNew ? json.id : trip.id)
    } catch (e: any) {
      toast.error(e?.message || 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }

  const transferRows = (dir: 'arrival' | 'departure') =>
    transfers.map((t, i) => ({ t, i })).filter(({ t }) => t.direction === dir)

  return (
    <div className="space-y-6 text-base">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Info className="h-5 w-5 text-blue-500" />ข้อมูลทริป</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field label="ชื่อทริป"><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="ประเทศ / เมืองที่แข่ง">
            <div className="flex items-center gap-3">
              <CountryFlag code={f.country_code} className="h-6" />
              <FormSelect value={f.country_code} onValueChange={(v) => set({ country_code: v })} options={COUNTRY_OPTIONS} placeholder="เลือกประเทศ" searchPlaceholder="ค้นหาประเทศ..." className="flex-1 min-w-0" />
              <Input value={f.city} onChange={(e) => set({ city: e.target.value })} placeholder="เมือง เช่น เซี่ยงไฮ้" className="flex-1 min-w-0" />
            </div>
          </Field>
          <Field label="ซีซั่น" hint="เฉพาะเด็กที่อยู่ในทีม VEX ของซีซั่นนี้ (และระดับที่เลือก) เท่านั้นที่เข้าฟอร์มได้ — เลขทีมใช้ได้ซีซั่นเดียว">
            <FormSelect
              value={f.season}
              onValueChange={(v) => set({ season: v })}
              options={seasons.map((x) => ({ value: x.code, label: `${x.code} · ${x.name}${x.current ? ' (ปัจจุบัน)' : ''}` }))}
              placeholder="ซีซั่นปัจจุบัน"
            />
          </Field>
          <Field label="ระดับที่ไปแข่ง (เลือกได้หลายระดับ)">
            <div className="flex flex-wrap gap-4">
              {LEVELS.map((lv) => (
                <label key={lv} className="flex items-center gap-2 cursor-pointer">
                  <Checkbox checked={f.levels.includes(lv)} onCheckedChange={() => set({ levels: f.levels.includes(lv) ? f.levels.filter((x) => x !== lv) : [...f.levels, lv] })} />
                  <LevelBadge level={lv} />
                </label>
              ))}
            </div>
          </Field>
          <Field label="วันแข่ง">
            <DateRangePicker
              value={{ from: f.date_start || undefined, to: f.date_end || undefined }}
              onChange={(r) => set({ date_start: r?.from || '', date_end: r?.to || '' })}
            />
          </Field>
          <Field label="เดดไลน์แก้ไขฟอร์ม" hint="หลังเวลานี้ผู้ปกครองแก้ไม่ได้ (ยังแจ้งโอนได้)">
            <div className="flex gap-2">
              <DateRangePicker mode="single" value={f.deadline_date || undefined} onChange={(d) => set({ deadline_date: d || '' })} className="flex-1" />
              <TimePicker value={f.deadline_time} onChange={(v: string) => set({ deadline_time: v })} className="w-32" />
            </div>
          </Field>
          <div className="flex items-center gap-3 md:col-span-2">
            <Switch checked={f.is_open} onCheckedChange={(v) => set({ is_open: v })} id="trip-open" />
            <Label htmlFor="trip-open" className="text-base">เปิดรับฟอร์ม (ปิด = ผู้ปกครองแก้ไม่ได้ทันที)</Label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Receipt className="h-5 w-5 text-emerald-600" />ค่าใช้จ่ายต่อเด็ก</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Field label="ค่าครูผู้ดูแล (ต่อเด็ก 1 คน)">
            <NumberInput value={f.coach_fee_per_kid} onValueChange={(v) => set({ coach_fee_per_kid: v || 0 })} suffix="฿" />
          </Field>
          <Field label="อาหารในงาน — จำนวนมื้อทั้งหมด" hint="รวมทุกวันของงาน (ไม่ใช่ต่อวัน) · ผู้ปกครองเลือกเอา/ไม่เอาทั้งชุด คิดเฉพาะเด็ก">
            <NumberInput value={f.meal_count} onValueChange={(v) => set({ meal_count: v || 0 })} suffix="มื้อ" />
          </Field>
          <Field label="ราคาต่อมื้อ">
            <NumberInput value={f.meal_price} onValueChange={(v) => set({ meal_price: v || 0 })} suffix="฿" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Hotel className="h-5 w-5 text-violet-500" />โรงแรม (ราคาต่อห้องต่อคืน)</CardTitle>
          <Button variant="outline" onClick={() => setHotels((hs) => [...hs, { id: tmpId(), name: '', note: '', sort_order: hs.length, roomTypes: [{ id: tmpId(), name: '', capacity: 2, price_per_night: 0 }] }])}>
            <Plus className="h-5 w-5 mr-1" /> เพิ่มโรงแรม
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {hotels.length === 0 && <p className="text-gray-500">ยังไม่มีโรงแรม — ผู้ปกครองจะเลือก “จองที่พักเอง” ได้อย่างเดียว</p>}
          {hotels.map((h, hi) => (
            <div key={h.id} className="rounded-lg bg-gray-50 p-4 space-y-3">
              <div className="flex gap-2">
                <Input value={h.name} onChange={(e) => setHotel(hi, { name: e.target.value })} placeholder="ชื่อโรงแรม" className="flex-1" />
                <Button variant="ghost" size="icon" onClick={() => setHotels((hs) => hs.filter((_, k) => k !== hi))} aria-label="ลบโรงแรม">
                  <Trash2 className="h-5 w-5 text-red-500" />
                </Button>
              </div>
              <Input value={h.note || ''} onChange={(e) => setHotel(hi, { note: e.target.value })} placeholder="หมายเหตุ เช่น รวมอาหารเช้า เดินถึงสนามแข่ง" />
              <div className="space-y-2">
                {h.roomTypes.map((r, ri) => (
                  <div key={r.id} className="grid grid-cols-[1fr_7rem_9rem_auto] gap-2 items-center">
                    <Input value={r.name} onChange={(e) => setRoom(hi, ri, { name: e.target.value })} placeholder="ประเภทห้อง เช่น Twin" />
                    <NumberInput value={r.capacity} onValueChange={(v) => setRoom(hi, ri, { capacity: v })} suffix="คน" />
                    <NumberInput value={r.price_per_night} onValueChange={(v) => setRoom(hi, ri, { price_per_night: v || 0 })} suffix="฿/คืน" />
                    <Button variant="ghost" size="icon" onClick={() => setHotel(hi, { roomTypes: h.roomTypes.filter((_, j) => j !== ri) })} aria-label="ลบประเภทห้อง">
                      <Trash2 className="h-5 w-5 text-gray-400" />
                    </Button>
                  </div>
                ))}
                <Button variant="ghost" onClick={() => setHotel(hi, { roomTypes: [...h.roomTypes, { id: tmpId(), name: '', capacity: 2, price_per_night: 0 }] })}>
                  <Plus className="h-5 w-5 mr-1" /> เพิ่มประเภทห้อง
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Bus className="h-5 w-5 text-amber-500" />รถรับส่งสนามบิน (ราคาต่อครอบครัว)</CardTitle></CardHeader>
        <CardContent className="space-y-6">
          {(['arrival', 'departure'] as const).map((dir) => (
            <div key={dir} className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold">{dir === 'arrival' ? 'ขาไป — รับจากสนามบิน' : 'ขากลับ — ส่งสนามบิน'}</h4>
                <Button variant="outline" onClick={() => setTransfers((ts) => [...ts, { id: tmpId(), direction: dir, city: '', route: '', schedule_note: '', price: 0, min_families: null, sort_order: ts.length }])}>
                  <Plus className="h-5 w-5 mr-1" /> เพิ่มสาย
                </Button>
              </div>
              {transferRows(dir).length === 0 && <p className="text-gray-500">ไม่มีรถ{dir === 'arrival' ? 'รับ' : 'ส่ง'}</p>}
              {transferRows(dir).map(({ t, i }) => (
                <div key={t.id} className="rounded-lg bg-gray-50 p-4 grid gap-2 md:grid-cols-2">
                  <Input value={t.city} onChange={(e) => setTransfer(i, { city: e.target.value })} placeholder="เมือง/สนามบิน เช่น เซี่ยงไฮ้ (PVG)" />
                  <Input value={t.route || ''} onChange={(e) => setTransfer(i, { route: e.target.value })} placeholder="เส้นทาง/จุดขึ้นรถ" />
                  <Input value={t.schedule_note || ''} onChange={(e) => setTransfer(i, { schedule_note: e.target.value })} placeholder="เวลารถออก" />
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <NumberInput value={t.price} onValueChange={(v) => setTransfer(i, { price: v || 0 })} suffix="฿" />
                    <NumberInput value={t.min_families} onValueChange={(v) => setTransfer(i, { min_families: v })} placeholder="ขั้นต่ำ" suffix="ครอบครัว" />
                    <Button variant="ghost" size="icon" onClick={() => setTransfers((ts) => ts.filter((_, k) => k !== i))} aria-label="ลบสาย">
                      <Trash2 className="h-5 w-5 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Landmark className="h-5 w-5 text-blue-600" />บัญชีรับโอน</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          <p>ผู้ปกครองจะเห็นเลขบัญชีของ<b>สาขาที่ทีมของลูกสังกัด</b> (ยอดเงินแยกตามสาขา) — ไม่ต้องกรอกต่อทริป</p>
          <Link href="/settings/payment" className="text-primary underline">แก้เลขบัญชีของแต่ละสาขา (ตั้งค่า → การชำระเงิน)</Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>หน้าข้อมูลงาน (HTML)</CardTitle>
          <Button variant="outline" onClick={() => setPreview((p) => !p)}>{preview ? 'แก้ไข' : 'ดูตัวอย่าง'}</Button>
        </CardHeader>
        <CardContent>
          {preview ? (
            <TripInfoFrame html={f.info_html} />
          ) : (
            <Textarea value={f.info_html} onChange={(e) => set({ info_html: e.target.value })} rows={12} className="font-mono" placeholder="<h2>ข้อมูลงาน</h2> … (ทำจาก PDF/สไลด์ของผู้จัดงาน)" />
          )}
        </CardContent>
      </Card>

      <div className="sticky bottom-0 bg-white/90 backdrop-blur py-3 flex justify-end">
        <Button onClick={save} disabled={saving} size="lg">
          <Save className="h-5 w-5 mr-1" /> {saving ? 'กำลังบันทึก…' : isNew ? 'บันทึก / สร้างทริป' : 'บันทึกการตั้งค่า'}
        </Button>
      </div>
    </div>
  )
}
