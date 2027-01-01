'use client'

// Admin editor for one overseas trip: basics + venue pin, money (all baht: coach fee / markup),
// hotels (stars, distance, map pin, breakfast/dinner, extra bed) + room types (weekday prices),
// transfers (per person/family, flight/train, hotel guests only), add-on items (lunch per day, insurance),
// notices + refund terms, info page. Saves the whole config in one PUT — rows keep their ids so
// parents' existing picks survive edits; live registrations are re-priced server-side.
// trip.id === '' = a new trip: nothing is written until the admin presses บันทึก (POST).
// Bank accounts are per branch (Settings → การชำระเงิน), not per trip.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import Link from 'next/link'
import { Plus, Trash2, Save, Undo2, Hotel, Bus, Info, Landmark, Receipt, Utensils, MapPin, ScrollText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Section } from '@/components/ui/section'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { NumberInput } from '@/components/ui/number-input'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { TimePicker } from '@/components/ui/time-range-picker'
import { authFetch } from '@/lib/auth-fetch'
import { useAdminJson } from '@/hooks/useAdminJson'
import { bangkokIso, bangkokParts, formatBaht } from '@/lib/format'
import { HtmlEditor } from '@/components/ui/html-editor'
import { FormCard, focusFirstField } from '@/components/ui/form-card'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Pill } from '@/components/ui/pill'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FormSelect } from '@/components/ui/form-select'
import { Checkbox } from '@/components/ui/checkbox'
import { COUNTRY_OPTIONS } from '@/components/ui/country-flag'
import { LevelBadge } from '@/components/vex/level-badge'
import { LocationPicker } from '@/components/ui/location-picker'
import { LEVELS } from '@/lib/vex/types'
import { ITEM_UNIT_LABEL } from '@/lib/vex/trip-pricing'
import type { TripConfig, TripHotel, TripItem, TripTransfer } from '@/lib/vex/trip-types'

type HotelDraft = Omit<TripHotel, 'trip_id' | 'roomTypes'> & { roomTypes: any[] }
type TransferDraft = Omit<TripTransfer, 'trip_id'>
type ItemDraft = Omit<TripItem, 'trip_id'>

const tmpId = () => `new-${Math.random().toString(36).slice(2, 9)}`
const realId = (id: string) => (id.startsWith('new-') ? undefined : id)

const UNIT_OPTIONS = Object.entries(ITEM_UNIT_LABEL).map(([value, label]) => ({ value, label }))

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5 min-w-0">
      <Label className="text-base">{label}</Label>
      {children}
      {hint && <p className="text-sm text-gray-500">{hint}</p>}
    </div>
  )
}

/** "ยกเลิกการแก้ไข" remounts the fields from the saved trip (owner 10 Dec 2026) */
export function TripSettingsForm({ trip, onSaved }: { trip: TripConfig; onSaved: (id: string) => void }) {
  const [round, setRound] = useState(0)
  return <TripSettingsFields key={round} trip={trip} onSaved={onSaved} onReset={() => setRound((n) => n + 1)} />
}

function TripSettingsFields({ trip, onSaved, onReset }: { trip: TripConfig; onSaved: (id: string) => void; onReset: () => void }) {
  const isNew = !trip.id
  const confirm = useConfirm()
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
    // owner 9 Dec 2026: every price is entered and shown in baht (no foreign currency)
    currency: 'THB',
    fx_rate: 1,
    vat_mode: trip.vat_mode || 'exclusive',
    markup_percent: trip.markup_percent || 0,
    markup_per_family: trip.markup_per_family || 0,
    venue_name: trip.venue_name || '',
    venue_lat: trip.venue_lat,
    venue_lng: trip.venue_lng,
    notices: trip.notices || '',
    refund_terms: trip.refund_terms || '',
    info_html: trip.info_html || '',
  })
  const [hotels, setHotels] = useState<HotelDraft[]>(trip.hotels.map((h) => ({ ...h, roomTypes: h.roomTypes.map((r) => ({ ...r })) })))
  const [transfers, setTransfers] = useState<TransferDraft[]>(trip.transfers.map((t) => ({ ...t })))
  const [items, setItems] = useState<ItemDraft[]>(trip.items.map((i) => ({ ...i })))
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }))
  const snapshot = JSON.stringify({ f, hotels, transfers, items })
  const [initial] = useState(snapshot)
  const dirty = snapshot !== initial
  const cancel = async () => {
    if (!dirty) return
    if (await confirm({ title: 'ยกเลิกการแก้ไขทั้งหมด?', description: 'ทุกช่องจะกลับเป็นค่าที่บันทึกไว้ล่าสุด', destructive: true })) onReset()
  }

  // a just-added row: open it, scroll to it, cursor in its first field (owner 10 Dec 2026)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [trDir, setTrDir] = useState<'arrival' | 'departure'>('arrival')
  useEffect(() => {
    if (!focusId) return
    focusFirstField(document.querySelector<HTMLElement>(`[data-row-id="${focusId}"]`))
    setFocusId(null)
  }, [focusId])
  const isNewRow = (id: string) => id.startsWith('new-')

  const setHotel = (i: number, patch: Partial<HotelDraft>) => setHotels((hs) => hs.map((h, k) => (k === i ? { ...h, ...patch } : h)))
  const setRoom = (hi: number, ri: number, patch: any) =>
    setHotels((hs) => hs.map((h, k) => (k === hi ? { ...h, roomTypes: h.roomTypes.map((r, j) => (j === ri ? { ...r, ...patch } : r)) } : h)))
  const setDow = (hi: number, ri: number, dow: string, v: number | null) =>
    setHotels((hs) => hs.map((h, k) => (k === hi ? {
      ...h,
      roomTypes: h.roomTypes.map((r, j) => {
        if (j !== ri) return r
        const next = { ...(r.price_by_dow || {}) }
        if (v == null) delete next[dow]
        else next[dow] = v
        return { ...r, price_by_dow: next }
      }),
    } : h)))
  const setTransfer = (i: number, patch: Partial<TransferDraft>) => setTransfers((ts) => ts.map((t, k) => (k === i ? { ...t, ...patch } : t)))
  const setItem = (i: number, patch: Partial<ItemDraft>) => setItems((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)))

  const newRoom = () => ({ id: tmpId(), name: '', capacity: 2, price_per_night: 0, price_by_dow: {}, breakfast_included: 2, extra_bed_allowed: true })
  const newHotel = (n: number): HotelDraft => ({
    id: tmpId(), name: '', note: '', sort_order: n, stars: '', location_note: '', lat: null, lng: null, map_url: null,
    breakfast_price: null, kid_breakfast_free: false, dinner_price: null, extra_bed_pct: 50, badge: null, roomTypes: [newRoom()],
  })

  const save = async () => {
    if (!f.name.trim()) return toast.error('กรุณาใส่ชื่อทริป')
    if (!f.deadline_date) return toast.error('กรุณาเลือกวันเดดไลน์')
    setSaving(true)
    try {
      const body = {
        ...f,
        deadline: bangkokIso(f.deadline_date, f.deadline_time),
        hotels: hotels.map((h) => ({ ...h, id: realId(h.id), roomTypes: h.roomTypes.map((r) => ({ ...r, id: realId(r.id) })) })),
        transfers: transfers.map((t) => ({ ...t, id: realId(t.id) })),
        items: items.map((i) => ({ ...i, id: realId(i.id) })),
      }
      const res = await authFetch(isNew ? '/api/admin/vex/trips' : `/api/admin/vex/trips/${trip.id}`, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success(isNew ? 'สร้างทริปแล้ว' : 'บันทึกแล้ว · คำนวณยอดของทุกครอบครัวใหม่แล้ว')
      onSaved(isNew ? json.id : trip.id)
    } catch (e: any) {
      toast.error(e?.message || 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }

  const transferRows = (dir: 'arrival' | 'departure') => transfers.map((t, i) => ({ t, i })).filter(({ t }) => t.direction === dir)
  /** every hotel, shown on the venue map for reference */
  const hotelPins = hotels.filter((h) => h.lat != null && h.lng != null).map((h) => ({ id: h.id, label: h.name || 'ที่พัก', lat: h.lat!, lng: h.lng! }))

  return (
    <div className="space-y-8 text-base">
      <Section title="ข้อมูลทริป" icon={Info} iconClassName="text-blue-500">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="ชื่อทริป"><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="ประเทศ / เมืองที่แข่ง">
            <div className="flex items-center gap-3">
              <FormSelect value={f.country_code} onValueChange={(v) => set({ country_code: v })} options={COUNTRY_OPTIONS} placeholder="เลือกประเทศ" searchPlaceholder="ค้นหาประเทศ..." className="flex-1 min-w-0" />
              <Input value={f.city} onChange={(e) => set({ city: e.target.value })} placeholder="เมือง เช่น อี้ซิง" className="flex-1 min-w-0" />
            </div>
          </Field>
          <Field label="ซีซั่น" hint="เฉพาะเด็กที่อยู่ในทีม VEX ของซีซั่นนี้ (และระดับที่เลือก) เท่านั้นที่เข้าฟอร์มได้">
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
          <Field label="วันงาน (ซ้อม–แข่ง)">
            <DateRangePicker value={{ from: f.date_start || undefined, to: f.date_end || undefined }} onChange={(r) => set({ date_start: r?.from || '', date_end: r?.to || '' })} />
          </Field>
          <Field label="เดดไลน์แก้ไขฟอร์ม" hint="หลังเวลานี้ผู้ปกครองแก้ไม่ได้ (ยังแจ้งโอนได้)">
            <div className="flex gap-2">
              <DateRangePicker mode="single" value={f.deadline_date || undefined} onChange={(d) => set({ deadline_date: d || '' })} className="flex-1" />
              <TimePicker value={f.deadline_time} onChange={(v: string) => set({ deadline_time: v })} className="w-32" />
            </div>
          </Field>
          <Field label="ชื่อสนามแข่ง"><Input value={f.venue_name} onChange={(e) => set({ venue_name: e.target.value })} placeholder="เช่น 窑湖国际会展中心" /></Field>
          <div className="md:col-span-2">
            <Field label="ตำแหน่งสนามแข่ง" hint={f.country_code === 'CN' ? 'แผนที่ Amap (高德) — ตรงกับที่ใช้ในจีน' : undefined}>
              <LocationPicker
                value={{ lat: f.venue_lat, lng: f.venue_lng }}
                onChange={(c) => set({ venue_lat: c.lat, venue_lng: c.lng })}
                name={f.venue_name || 'สนามแข่ง'}
                countryCode={f.country_code}
                kind="venue"
                context={hotelPins}
              />
            </Field>
          </div>
          <div className="flex items-center gap-3 md:col-span-2">
            <Switch checked={f.is_open} onCheckedChange={(v) => set({ is_open: v })} id="trip-open" />
            <Label htmlFor="trip-open" className="text-base">เปิดรับฟอร์ม (ปิด = ผู้ปกครองแก้ไม่ได้ทันที)</Label>
          </div>
        </div>
      </Section>

      <Section title="เงิน" icon={Receipt} iconClassName="text-emerald-600" description="ทุกราคาในฟอร์มนี้เป็นบาท — ราคาจากผู้จัดที่เป็นเงินต่างประเทศ ให้แปลงเป็นบาทก่อนกรอก">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="ค่าครูผู้ดูแล (ต่อเด็ก 1 คน)"><NumberInput value={f.coach_fee_per_kid} onValueChange={(v) => set({ coach_fee_per_kid: v || 0 })} suffix="฿" /></Field>
          <Field label="ค่าดำเนินการ %" hint="0 = ไม่คิด"><NumberInput value={f.markup_percent} onValueChange={(v) => set({ markup_percent: v || 0 })} decimals={2} suffix="%" /></Field>
          <Field label="ค่าดำเนินการต่อครอบครัว" hint="0 = ไม่คิด"><NumberInput value={f.markup_per_family} onValueChange={(v) => set({ markup_per_family: v || 0 })} suffix="฿" /></Field>
          <Field label="VAT 7%" hint="บริษัทจด VAT แล้ว ใช้แบบบวกเพิ่มหรือรวมแล้ว">
            <FormSelect
              value={f.vat_mode}
              onValueChange={(v) => set({ vat_mode: v as typeof f.vat_mode })}
              options={[
                { value: 'exclusive', label: 'บวก VAT เพิ่มจากราคาที่กรอก' },
                { value: 'inclusive', label: 'ราคาที่กรอกรวม VAT แล้ว' },
                { value: 'none', label: 'ไม่มี VAT (ออกใบเสร็จ)' },
              ]}
            />
          </Field>
        </div>
      </Section>

      <Section
        title="ที่พัก"
        icon={Hotel}
        iconClassName="text-violet-500"
        description={'ราคาต่อห้องต่อคืน (บาท) · ราคาคืนวันศุกร์/เสาร์ใส่เฉพาะที่ต่างจากปกติ'}
        action={<Button variant="outline" onClick={() => { const h = newHotel(hotels.length); setHotels((hs) => [...hs, h]); setFocusId(h.id) }}><Plus className="h-5 w-5 mr-1" /> เพิ่มที่พัก</Button>}
      >
        {hotels.length === 0 && <p className="text-gray-500">ยังไม่มีที่พัก — ผู้ปกครองจะเลือก “จองที่พักเอง” ได้อย่างเดียว</p>}
        {hotels.map((h, hi) => (
          <FormCard
            key={h.id}
            rowId={h.id}
            num={hi + 1}
            defaultOpen={isNewRow(h.id)}
            title={<Input value={h.name} onChange={(e) => setHotel(hi, { name: e.target.value })} placeholder="ชื่อที่พัก เช่น Yaohu Grand Hotel" className="bg-white font-semibold" />}
            summary={`${h.roomTypes.length} แบบห้อง${h.roomTypes.length ? ` · เริ่ม ${formatBaht(Math.min(...h.roomTypes.map((r) => r.price_per_night || 0)))}` : ''}`}
            actions={<Button variant="ghost" size="icon" onClick={() => setHotels((hs) => hs.filter((_, k) => k !== hi))} aria-label="ลบที่พัก"><Trash2 className="h-5 w-5 text-red-500" /></Button>}
          >
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="ดาว"><Input value={h.stars || ''} onChange={(e) => setHotel(hi, { stars: e.target.value })} placeholder="★★★★★+" /></Field>
              <Field label="ป้าย (ไม่บังคับ)"><Input value={h.badge || ''} onChange={(e) => setHotel(hi, { badge: e.target.value })} placeholder="ใกล้สนามที่สุด" /></Field>
              <Field label="ระยะทาง / ที่ตั้ง"><Input value={h.location_note || ''} onChange={(e) => setHotel(hi, { location_note: e.target.value })} placeholder="50 ม. จากสนาม · ในสวน" /></Field>
              <Field label="ลิงก์แผนที่ (ไม่บังคับ)" hint="ว่าง = สร้างจากพิกัด"><Input value={h.map_url || ''} onChange={(e) => setHotel(hi, { map_url: e.target.value || null })} placeholder="https://…" /></Field>
              <Field label="หมายเหตุ"><Input value={h.note || ''} onChange={(e) => setHotel(hi, { note: e.target.value })} placeholder="รถรับส่งฟรีไปสนาม" /></Field>
              <div className="md:col-span-3">
                <Field label="ตำแหน่งที่พัก · 🏨 ฟ้า = ที่พักนี้ · 🏆 แดง = สนามแข่ง">
                  <LocationPicker
                    value={{ lat: h.lat, lng: h.lng }}
                    onChange={(c) => setHotel(hi, c)}
                    name={h.name || 'ที่พัก'}
                    countryCode={f.country_code}
                    context={f.venue_lat != null && f.venue_lng != null ? [{ id: 'venue', label: `สนามแข่ง · ${f.venue_name || ''}`, lat: f.venue_lat, lng: f.venue_lng, kind: 'venue' }] : []}
                    routeTo={f.venue_lat != null && f.venue_lng != null ? { lat: f.venue_lat, lng: f.venue_lng, label: 'สนามแข่ง' } : null}
                  />
                </Field>
              </div>
              <Field label="อาหารเช้าเพิ่ม (บาท/คน/เช้า)" hint="คนที่เกินจากที่ห้องรวมให้ · ว่าง = ไม่มี">
                <NumberInput value={h.breakfast_price} onValueChange={(v) => setHotel(hi, { breakfast_price: v })} suffix="฿" />
                <label className="field-check mt-2"><Checkbox checked={h.kid_breakfast_free} onCheckedChange={(v) => setHotel(hi, { kid_breakfast_free: v === true })} />เด็กต่ำกว่า 1.2 ม. ทานฟรี</label>
              </Field>
              <Field label="อาหารเย็น (บาท/คน/มื้อ)" hint="ว่าง = ไม่มีให้สั่ง"><NumberInput value={h.dinner_price} onValueChange={(v) => setHotel(hi, { dinner_price: v })} suffix="฿" /></Field>
              <Field label="เตียงเสริม (% ของค่าห้อง)"><NumberInput value={h.extra_bed_pct} onValueChange={(v) => setHotel(hi, { extra_bed_pct: v ?? 50 })} suffix="%" /></Field>
            </div>
            <div className="space-y-2 border-t pt-4">
              <p className="font-semibold">ประเภทห้อง ({h.roomTypes.length})</p>
              {h.roomTypes.map((r, ri) => (
                <div key={r.id} data-row-id={r.id} className="form-card-row grid gap-2 md:grid-cols-[1.5fr_6rem_8rem_8rem_8rem_7rem_auto] items-end">
                  <Field label="ชื่อห้อง"><Input value={r.name} onChange={(e) => setRoom(hi, ri, { name: e.target.value })} placeholder="Double / Twin" /></Field>
                  <Field label="นอนได้"><NumberInput value={r.capacity} onValueChange={(v) => setRoom(hi, ri, { capacity: v })} suffix="คน" /></Field>
                  <Field label="ปกติ / คืน"><NumberInput value={r.price_per_night} onValueChange={(v) => setRoom(hi, ri, { price_per_night: v || 0 })} suffix="฿" /></Field>
                  <Field label="คืนวันศุกร์"><NumberInput value={r.price_by_dow?.['5'] ?? null} onValueChange={(v) => setDow(hi, ri, '5', v)} suffix="฿" placeholder="= ปกติ" /></Field>
                  <Field label="คืนวันเสาร์"><NumberInput value={r.price_by_dow?.['6'] ?? null} onValueChange={(v) => setDow(hi, ri, '6', v)} suffix="฿" placeholder="= ปกติ" /></Field>
                  <Field label="อาหารเช้ารวม"><NumberInput value={r.breakfast_included} onValueChange={(v) => setRoom(hi, ri, { breakfast_included: v || 0 })} suffix="คน" /></Field>
                  <div className="flex items-center gap-2 pb-2">
                    <label className="flex items-center gap-2 whitespace-nowrap"><Checkbox checked={r.extra_bed_allowed !== false} onCheckedChange={(v) => setRoom(hi, ri, { extra_bed_allowed: v === true })} />เตียงเสริม</label>
                    <Button variant="ghost" size="icon" onClick={() => setHotel(hi, { roomTypes: h.roomTypes.filter((_, j) => j !== ri) })} aria-label="ลบประเภทห้อง"><Trash2 className="h-5 w-5 text-gray-400" /></Button>
                  </div>
                </div>
              ))}
              <Button variant="outline" onClick={() => { const r = newRoom(); setHotel(hi, { roomTypes: [...h.roomTypes, r] }); setFocusId(r.id) }}><Plus className="h-5 w-5 mr-1" /> เพิ่มประเภทห้อง</Button>
            </div>
          </FormCard>
        ))}
      </Section>

      <Section title="การเดินทาง" icon={Bus} iconClassName="text-amber-500" description="รถจากสนามบิน / รับส่งสถานีรถไฟ — ราคา 0 = ฟรี">
        <Tabs value={trDir} onValueChange={(v) => setTrDir(v as 'arrival' | 'departure')}>
          {/* tabs + the add button for the open tab on one row (owner 10 Dec 2026) */}
          <div className="tabs-line-bar">
            <TabsList variant="line">
              <TabsTrigger value="arrival">ขาไป <Pill tone="gray" size="sm">{transferRows('arrival').length}</Pill></TabsTrigger>
              <TabsTrigger value="departure">ขากลับ <Pill tone="gray" size="sm">{transferRows('departure').length}</Pill></TabsTrigger>
            </TabsList>
            <Button variant="outline" onClick={() => { const id = tmpId(); setFocusId(id); setTransfers((ts) => [...ts, { id, direction: trDir, city: '', route: '', schedule_note: '', price: 0, min_families: null, sort_order: ts.length, price_unit: 'person', ticket_kind: 'flight', hotel_guests_only: false }]) }}>
              <Plus className="h-5 w-5 mr-1" /> {trDir === 'arrival' ? 'เพิ่มขาไป' : 'เพิ่มขากลับ'}
            </Button>
          </div>
        {(['arrival', 'departure'] as const).map((dir) => (
          <TabsContent variant="line" key={dir} value={dir} className="space-y-3">
            {transferRows(dir).length === 0 && <p className="text-gray-500">ไม่มีตัวเลือก (ผู้ปกครองเลือก “เดินทางเอง” ได้เสมอ)</p>}
            {transferRows(dir).map(({ t, i }, n) => (
              <FormCard
                key={t.id}
                rowId={t.id}
                num={n + 1}
                defaultOpen={isNewRow(t.id)}
                title={<Input value={t.city} onChange={(e) => setTransfer(i, { city: e.target.value })} placeholder="ชื่อตัวเลือก เช่น รถจากสนามบินเซี่ยงไฮ้ (PVG)" className="bg-white font-semibold" />}
                summary={`${t.price > 0 ? formatBaht(t.price) : 'ฟรี'}${t.price > 0 ? ` · ${t.price_unit === 'person' ? 'ต่อคน' : 'ต่อครอบครัว'}` : ''}`}
                actions={<Button variant="ghost" size="icon" onClick={() => setTransfers((ts) => ts.filter((_, k) => k !== i))} aria-label="ลบตัวเลือก"><Trash2 className="h-5 w-5 text-red-500" /></Button>}
              >
                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="เส้นทาง"><Input value={t.route || ''} onChange={(e) => setTransfer(i, { route: e.target.value })} placeholder="PVG → โรงแรม 242 กม." /></Field>
                  <Field label="เวลา / หมายเหตุ"><Input value={t.schedule_note || ''} onChange={(e) => setTransfer(i, { schedule_note: e.target.value })} placeholder="ต้องแจ้งล่วงหน้า 3 วัน" /></Field>
                  <Field label="ให้กรอก"><FormSelect value={t.ticket_kind} onValueChange={(v) => setTransfer(i, { ticket_kind: v as any })} options={[{ value: 'flight', label: 'เที่ยวบิน' }, { value: 'train', label: 'ขบวนรถไฟ' }]} /></Field>
                  <Field label="ราคา (บาท)" hint="0 = ฟรี"><NumberInput value={t.price} onValueChange={(v) => setTransfer(i, { price: v || 0 })} suffix="฿" /></Field>
                  <Field label="คิดราคา"><FormSelect value={t.price_unit} onValueChange={(v) => setTransfer(i, { price_unit: v as any })} options={[{ value: 'person', label: 'ต่อคน' }, { value: 'family', label: 'ต่อครอบครัว' }]} /></Field>
                  <Field label="ขั้นต่ำ (ทั้งทีม)" hint="ว่าง = ไม่มี"><NumberInput value={t.min_families} onValueChange={(v) => setTransfer(i, { min_families: v })} suffix={t.price_unit === 'person' ? 'คน' : 'ครอบครัว'} /></Field>
                  <Field label="ใครใช้ได้">
                    <label className="field-check"><Checkbox checked={t.hotel_guests_only} onCheckedChange={(v) => setTransfer(i, { hotel_guests_only: v === true })} />เฉพาะผู้พักโรงแรมของผู้จัด</label>
                  </Field>
                </div>
              </FormCard>
            ))}
          </TabsContent>
        ))}
        </Tabs>
      </Section>

      <Section
        title="อาหารและรายการเสริม"
        icon={Utensils}
        iconClassName="text-rose-500"
        description="เช่น อาหารกลางวันที่สนาม (เลือกวันได้), ประกัน (บังคับ) — อาหารเช้า/เย็นของโรงแรมตั้งที่ส่วนที่พัก"
        action={<Button variant="outline" onClick={() => { const id = tmpId(); setItems((xs) => [...xs, { id, name: '', note: '', unit: 'person', dates: [], required: false, price: 0, sort_order: xs.length }]); setFocusId(id) }}><Plus className="h-5 w-5 mr-1" /> เพิ่มรายการ</Button>}
      >
        {items.length === 0 && <p className="text-gray-500">ยังไม่มีรายการ</p>}
        {items.map((it, i) => (
          <FormCard
            key={it.id}
            rowId={it.id}
            num={i + 1}
            defaultOpen={isNewRow(it.id)}
            title={<Input value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder="ชื่อรายการ เช่น อาหารกลางวันที่สนาม" className="bg-white font-semibold" />}
            summary={`${formatBaht(it.price)} · ${ITEM_UNIT_LABEL[it.unit]}${it.dates.length ? ` · ${it.dates.length} วัน` : ''}${it.required ? ' · บังคับ' : ''}`}
            actions={<Button variant="ghost" size="icon" onClick={() => setItems((xs) => xs.filter((_, k) => k !== i))} aria-label="ลบรายการ"><Trash2 className="h-5 w-5 text-red-500" /></Button>}
          >
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="ราคา (บาท)"><NumberInput value={it.price} onValueChange={(v) => setItem(i, { price: v || 0 })} suffix="฿" /></Field>
              <Field label="คิดราคา"><FormSelect value={it.unit} onValueChange={(v) => setItem(i, { unit: v as any })} options={UNIT_OPTIONS} /></Field>
              <Field label="บังคับไหม">
                <label className="field-check"><Checkbox checked={it.required} onCheckedChange={(v) => setItem(i, { required: v === true })} />บังคับทุกคน</label>
              </Field>
              <Field label="วันที่ (ไม่บังคับ)" hint="เลือกวัน = คิดต่อวัน ผู้ปกครองติ๊กวันเองได้ · ว่าง = ครั้งเดียว">
                <DateRangePicker mode="multiple" values={it.dates} onChange={(dates) => setItem(i, { dates })} />
              </Field>
              <div className="md:col-span-2">
                <Field label="หมายเหตุ"><Input value={it.note || ''} onChange={(e) => setItem(i, { note: e.target.value })} placeholder="ข้าวกล่อง + ซุป/ผลไม้ พักเที่ยง 1 ชม." /></Field>
              </div>
            </div>
          </FormCard>
        ))}
      </Section>

      <Section title="ข้อความในฟอร์ม" icon={ScrollText} iconClassName="text-gray-600">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="ควรรู้ก่อนกรอก (1 บรรทัด = 1 ข้อ)">
            <Textarea value={f.notices} onChange={(e) => set({ notices: e.target.value })} rows={6} placeholder={'เตียงมีจำกัด จองก่อนได้ก่อน\nถ้าพักนอกสวน เสียค่าเข้าสวน $10/คน/วัน'} />
          </Field>
          <Field label="เงื่อนไขยกเลิก/คืนเงิน (1 บรรทัด = 1 ข้อ)" hint="มีข้อความ = ผู้ปกครองต้องติ๊กรับทราบก่อนส่ง">
            <Textarea value={f.refund_terms} onChange={(e) => set({ refund_terms: e.target.value })} rows={6} />
          </Field>
        </div>
      </Section>

      <Section title="บัญชีรับโอน" icon={Landmark} iconClassName="text-blue-600">
        <p>ผู้ปกครองจะเห็นเลขบัญชีของ<b>สาขาที่ทีมของลูกสังกัด</b> (ยอดเงินแยกตามสาขา) — ไม่ต้องกรอกต่อทริป</p>
        <Link href="/settings/payment" className="text-primary underline">แก้เลขบัญชีของแต่ละสาขา (ตั้งค่า → การชำระเงิน)</Link>
      </Section>

      <Section title="หน้าข้อมูลงาน" icon={MapPin} iconClassName="text-red-500" description="ผู้ปกครองเห็นหน้านี้บนสุดของฟอร์ม — ทำจาก PDF/สไลด์ของผู้จัดงาน">
        <HtmlEditor value={f.info_html} onChange={(info_html) => set({ info_html })} placeholder="ข้อมูลงาน กำหนดการ สถานที่ … (วางข้อความจาก PDF ได้)" />
      </Section>

      <div className="form-save-bar">
        {dirty && <span className="form-save-bar-note">มีการแก้ไขที่ยังไม่บันทึก</span>}
        <Button variant="outline" size="lg" onClick={cancel} disabled={!dirty || saving}>
          <Undo2 className="h-5 w-5 mr-1" /> ยกเลิกการแก้ไข
        </Button>
        <Button onClick={save} disabled={saving} size="lg">
          <Save className="h-5 w-5 mr-1" /> {saving ? 'กำลังบันทึก…' : isNew ? 'บันทึก / สร้างทริป' : 'บันทึกการตั้งค่า'}
        </Button>
      </div>
    </div>
  )
}
