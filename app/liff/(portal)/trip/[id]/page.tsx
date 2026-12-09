'use client'

// ฟอร์มทริปแข่งต่างประเทศในแอปผู้ปกครอง — เปิดจากลิงก์ที่แอดมินส่งในไลน์กรุ๊ป (liff.line.me/<id>/trip/<tripId>)
// ลำดับ (owner 2026-12-09): ลูกไปแบบไหน (ฝากครู / ไปด้วยกัน) → ผู้เดินทาง + พาสปอร์ต → วันเดินทาง →
// ที่พัก (แผนที่ปักหมุด · หลายห้อง · เตียงเสริม · อาหารเช้า/เย็น) → การเดินทาง → อาหาร/รายการเสริม → สรุปยอด + เงื่อนไข → แจ้งโอน
// แก้ได้จนถึงเดดไลน์ · ราคาคิดจาก lib/vex/trip-pricing.ts ตัวเดียวกับ server · ราคาต่างประเทศแปลงเป็นบาท

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { AlertTriangle, BedDouble, Bus, CalendarRange, Car, Check, Copy, Hotel, Info, Lock, MapPin, Plus, Trash2, Upload, Utensils, Users, Wallet } from 'lucide-react'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffPageHeader } from '@/components/liff/page-header'
import { Skeleton, SkeletonRows } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NumberInput } from '@/components/ui/number-input'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { TimePicker } from '@/components/ui/time-range-picker'
import { StudentMultiChips } from '@/components/ui/student-badge'
import { QtyStepper } from '@/components/ui/qty-stepper'
import { ToggleChips } from '@/components/ui/toggle-chips'
import { PinMap, type MapPin as Pin } from '@/components/ui/pin-map'
import { routeText, useRoutes } from '@/lib/geo/use-routes'
import { Pill } from '@/components/ui/pill'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { TripInfoFrame } from '@/components/vex/trips/trip-info-frame'
import { CountryLabel } from '@/components/ui/country-flag'
import { LevelBadge } from '@/components/vex/level-badge'
import { liffFetch } from '@/lib/line/liff-fetch'
import { resizeImageToJpeg } from '@/lib/utils/image'
import { bangkokToday, formatBaht, formatMoney, thaiDateLabel, thaiDateTimeLabel, thaiNaiveDateTimeLabel, thaiWeekdayDateLabel, THAI_WEEKDAYS_SHORT } from '@/lib/format'
import {
  ITEM_UNIT_LABEL, itemUnitCount, mapLink, nightDates, passportTooSoon, priceTrip, roomFit, toBaht, tripHeads,
  TRIP_PAY_STATE_LABEL, type tripBalance,
} from '@/lib/vex/trip-pricing'
import type { TripConfig, TripHotel, TripRegistration, TripRoomType, TripTransfer, TripTravelerInput } from '@/lib/vex/trip-types'
import { cn } from '@/lib/utils'

/** only kids on a VEX team of the trip's season (server filters) */
interface FamilyStudent { id: string; name: string; nickname: string | null; birthdate: string | null; teamNumber: string; teamName: string }
interface TripData {
  trip: TripConfig
  editable: boolean
  family: { name: string; phone: string; students: FamilyStudent[] }
  registration: TripRegistration | null
  balance: ReturnType<typeof tripBalance> | null
  /** bank account(s) of the family's branch (Settings → การชำระเงิน) */
  payTo: { branchId: string; branchName: string; accounts: { bankName: string; accountName: string; accountNumber: string }[] } | null
}

type Person = Omit<TripTravelerInput, 'kind' | 'student_id'> & { tall: boolean; diet: string }
const emptyPerson = (tall = true): Person => ({ passport_name: '', passport_number: '', passport_expiry: '', birth_date: '', tall, diet: '' })
const SELF = 'self'
const NONE = 'none'

function Section({ icon: Icon, title, step, children, className }: { icon: any; title: string; step?: number; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('bg-white px-4 py-5 space-y-4', className)}>
      <h2 className="text-lg font-semibold flex items-center gap-2">
        {step ? <span className="num inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary text-base text-white">{step}</span> : <Icon className="h-5 w-5 text-primary" />}
        {title}
      </h2>
      {children}
    </section>
  )
}

/** a radio "card": whole row tappable */
function ChoiceCard({ value, disabled, children, active }: { value: string; disabled?: boolean; active: boolean; children: React.ReactNode }) {
  return (
    <label className={cn('press-flat flex items-start gap-3 rounded-lg border p-3', active ? 'border-primary bg-primary/5' : 'border-gray-200 bg-white', disabled && 'opacity-50')}>
      <RadioGroupItem value={value} disabled={disabled} className="mt-1" />
      <span className="flex-1 min-w-0">{children}</span>
    </label>
  )
}

function PersonFields({ value, onChange, disabled, tripEnd, askTall }: { value: Person; onChange: (p: Person) => void; disabled: boolean; tripEnd: string | null; askTall: boolean }) {
  const set = (patch: Partial<Person>) => onChange({ ...value, ...patch })
  return (
    <div className="grid gap-3">
      <div className="space-y-1">
        <Label className="text-base">ชื่อ-นามสกุลตามพาสปอร์ต (ภาษาอังกฤษ)</Label>
        <Input value={value.passport_name} onChange={(e) => set({ passport_name: e.target.value.toUpperCase() })} placeholder="SOMCHAI JAIDEE" disabled={disabled} autoCapitalize="characters" />
      </div>
      <div className="space-y-1">
        <Label className="text-base">เลขพาสปอร์ต</Label>
        <Input value={value.passport_number} onChange={(e) => set({ passport_number: e.target.value.toUpperCase() })} placeholder="AA1234567" disabled={disabled} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-base">วันหมดอายุ</Label>
          <DateRangePicker mode="single" value={value.passport_expiry || undefined} onChange={(d) => set({ passport_expiry: d || '' })} disabled={disabled} />
        </div>
        <div className="space-y-1">
          <Label className="text-base">วันเกิด</Label>
          <DateRangePicker mode="single" value={value.birth_date || undefined} onChange={(d) => set({ birth_date: d || '' })} disabled={disabled} />
        </div>
      </div>
      {passportTooSoon(value.passport_expiry || null, tripEnd) && (
        <p className="text-red-600 flex items-center gap-1"><AlertTriangle className="h-4 w-4" />พาสปอร์ตเหลืออายุไม่ถึง 6 เดือนหลังวันเดินทาง อาจเข้าประเทศไม่ได้</p>
      )}
      {askTall && (
        <label className="flex items-center gap-3">
          <Checkbox checked={value.tall} onCheckedChange={(v) => set({ tall: v === true })} disabled={disabled} />
          สูง 1.2 เมตรขึ้นไป <span className="text-gray-500">(ต่ำกว่านี้ทานอาหารเช้าโรงแรมฟรี)</span>
        </label>
      )}
      <div className="space-y-1">
        <Label className="text-base">อาหารพิเศษ / แพ้อาหาร</Label>
        <Input value={value.diet} onChange={(e) => set({ diet: e.target.value })} placeholder="เช่น ฮาลาล, แพ้กุ้ง (ไม่มีเว้นว่าง)" disabled={disabled} />
      </div>
    </div>
  )
}

/** "ปกติ $110 · ศ. $130 · ส. $150" */
function roomPriceText(r: TripRoomType, money: (v: number) => string) {
  const parts = [`ปกติ ${money(r.price_per_night)}`]
  for (const [dow, v] of Object.entries(r.price_by_dow || {}).sort()) parts.push(`${THAI_WEEKDAYS_SHORT[+dow]} ${money(v)}`)
  return parts.join(' · ')
}

export default function TripFormPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const confirm = useConfirm()
  const { profile, isLoading: liffLoading } = useLiff()
  const [data, setData] = useState<TripData | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // form state
  const [mode, setMode] = useState<'coach' | 'family' | ''>('')
  const [kidIds, setKidIds] = useState<string[]>([])
  const [kidInfo, setKidInfo] = useState<Record<string, Person>>({})
  const [adults, setAdults] = useState<Person[]>([])
  const [children, setChildren] = useState<Person[]>([])
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [travel, setTravel] = useState<{ from?: string; to?: string }>({})
  const [hotelId, setHotelId] = useState('')
  const [roomQty, setRoomQty] = useState<Record<string, { qty: number; extra: number }>>({})
  const [stay, setStay] = useState<{ from?: string; to?: string }>({})
  const [breakfastExtra, setBreakfastExtra] = useState(true)
  const [dinnerDates, setDinnerDates] = useState<string[]>([])
  const [dinnerQty, setDinnerQty] = useState(0)
  const [leg, setLeg] = useState<Record<'arrival' | 'departure', { id: string; ticket: string; date: string; time: string }>>({
    arrival: { id: '', ticket: '', date: '', time: '' }, departure: { id: '', ticket: '', date: '', time: '' },
  })
  const [items, setItems] = useState<Record<string, { on: boolean; dates: string[]; qty: number }>>({})
  const [terms, setTerms] = useState(false)
  const [note, setNote] = useState('')

  const fill = useCallback((d: TripData) => {
    setData(d)
    const r = d.registration
    const live = r?.status === 'submitted' ? r : null
    const trav = live?.travelers || []
    const kids = trav.filter((t) => t.kind === 'kid')
    const toPerson = (t: any): Person => ({ passport_name: t.passport_name, passport_number: t.passport_number, passport_expiry: t.passport_expiry, birth_date: t.birth_date, tall: t.tall !== false, diet: t.diet || '' })
    setKidIds(kids.map((k) => k.student_id!).filter(Boolean))
    const ki: Record<string, Person> = {}
    for (const s of d.family.students) ki[s.id] = { ...emptyPerson(), birth_date: s.birthdate || '' }
    for (const k of kids) ki[k.student_id!] = toPerson(k)
    setKidInfo(ki)
    setMode(live ? (live.parent_accompanies ? 'family' : 'coach') : '')
    setAdults(trav.filter((t) => t.kind === 'adult').map(toPerson))
    setChildren(trav.filter((t) => t.kind === 'child').map(toPerson))
    setContactName(r?.contact_name || d.family.name)
    setContactPhone(r?.contact_phone || d.family.phone)
    const t = d.trip
    setTravel({ from: live?.travel_from || undefined, to: live?.travel_to || undefined })
    setHotelId(live ? live.hotel_id || (live.parent_accompanies ? SELF : '') : '')
    const rq: Record<string, { qty: number; extra: number }> = {}
    for (const p of live?.room_picks || []) rq[p.room_type_id] = { qty: p.qty, extra: p.extra_beds }
    setRoomQty(rq)
    setStay({ from: live?.check_in || undefined, to: live?.check_out || undefined })
    setBreakfastExtra(live ? live.breakfast_extra !== false : true)
    setDinnerDates(live?.dinner_dates || [])
    setDinnerQty(live?.dinner_qty || 0)
    setLeg({
      arrival: { id: live?.arrival_transfer_id || (live ? NONE : ''), ticket: live?.arrival_flight || '', date: live?.arrival_at?.slice(0, 10) || '', time: live?.arrival_at?.slice(11, 16) || '' },
      departure: { id: live?.departure_transfer_id || (live ? NONE : ''), ticket: live?.departure_flight || '', date: live?.departure_at?.slice(0, 10) || '', time: live?.departure_at?.slice(11, 16) || '' },
    })
    const it: Record<string, { on: boolean; dates: string[]; qty: number }> = {}
    for (const item of t.items.filter((x) => !x.required)) {
      const p = live?.item_picks?.find((x) => x.item_id === item.id)
      it[item.id] = p ? { on: true, dates: p.dates, qty: p.qty } : { on: !live, dates: [...item.dates], qty: 0 }
    }
    setItems(it)
    setTerms(!!live?.terms_accepted_at)
    setNote(live?.note || '')
  }, [])

  const call = useCallback(async (body: any) => {
    return liffFetch<TripData & { success: boolean }>('/api/liff/trip', { lineUserId: profile?.userId, tripId: id, ...body })
  }, [profile?.userId, id])

  useEffect(() => {
    if (liffLoading || !profile?.userId) return
    call({ action: 'data' }).then(fill).catch((e) => setError(e?.message || 'โหลดข้อมูลไม่สำเร็จ'))
  }, [liffLoading, profile?.userId, call, fill])

  const trip = data?.trip
  const locked = !data?.editable
  const tripEnd = trip?.date_end || trip?.date_start || null
  const family = mode === 'family'
  const hotel: TripHotel | null = (family && trip?.hotels.find((h) => h.id === hotelId)) || null

  // driving distance hotel → venue (each card) · the chosen hotel's route is drawn on the map
  const routePairs = trip && trip.venue_lat != null && trip.venue_lng != null
    ? trip.hotels.filter((h) => h.lat != null && h.lng != null).map((h) => ({ key: h.id, from: { lat: h.lat!, lng: h.lng! }, to: { lat: trip.venue_lat!, lng: trip.venue_lng! } }))
    : []
  const routes = useRoutes(routePairs, trip?.country_code === 'CN')

  const money = useCallback((v: number) => (trip ? formatMoney(v, trip.currency) : String(v)), [trip])
  /** "$130 ≈ ฿4,550" for foreign prices, "฿4,550" for baht */
  const priceText = useCallback((v: number) => {
    if (!trip || trip.currency === 'THB') return formatBaht(v)
    return `${formatMoney(v, trip.currency)} ≈ ${formatBaht(toBaht(trip, v))}`
  }, [trip])

  const travelers = useMemo(() => [
    ...kidIds.map((sid) => ({ kind: 'kid' as const, student_id: sid, ...(kidInfo[sid] || emptyPerson()) })),
    ...(family ? adults.map((a) => ({ kind: 'adult' as const, ...a, tall: true })) : []),
    ...(family ? children.map((c) => ({ kind: 'child' as const, ...c })) : []),
  ], [kidIds, kidInfo, family, adults, children])
  const heads = tripHeads(travelers)

  const roomPicks = useMemo(() => (hotel ? hotel.roomTypes.filter((r) => (roomQty[r.id]?.qty || 0) > 0).map((r) => ({ room_type_id: r.id, qty: roomQty[r.id].qty, extra_beds: Math.min(roomQty[r.id].qty, roomQty[r.id].extra || 0) })) : []), [hotel, roomQty])
  const nights = hotel ? nightDates(stay.from, stay.to) : []
  const itemPicks = useMemo(() => Object.entries(items).filter(([, v]) => v.on).map(([item_id, v]) => ({ item_id, dates: v.dates, qty: v.qty })), [items])
  const legId = (dir: 'arrival' | 'departure') => (leg[dir].id && leg[dir].id !== NONE ? leg[dir].id : null)

  const pricingInput = {
    travelers, parent_accompanies: family, hotel_id: hotel?.id || null, room_picks: roomPicks, check_in: stay.from || null, check_out: stay.to || null,
    breakfast_extra: breakfastExtra, dinner_dates: dinnerDates, dinner_qty: dinnerQty,
    arrival_transfer_id: legId('arrival'), departure_transfer_id: legId('departure'), item_picks: itemPicks,
    adjustments: data?.registration?.adjustments || [],
  }
  const priced = trip ? priceTrip(trip, pricingInput, money) : { lines: [], total: 0 }

  // optional items: default qty = everyone it applies to (kept in step with the traveller list)
  useEffect(() => {
    if (!trip) return
    setItems((m) => {
      let changed = false
      const next = { ...m }
      for (const item of trip.items.filter((x) => !x.required)) {
        const max = itemUnitCount(item.unit, heads)
        const cur = next[item.id]
        if (cur && (cur.qty === 0 || cur.qty > max)) { next[item.id] = { ...cur, qty: max }; changed = true }
      }
      return changed ? next : m
    })
  }, [trip, heads.people, heads.kids, heads.children, heads.adults]) // eslint-disable-line react-hooks/exhaustive-deps

  const pickTravel = (r: { from?: string; to?: string }) => {
    setTravel(r)
    // stay follows the travel dates until the parent changes it
    if (!stay.from || (stay.from === travel.from && stay.to === travel.to)) setStay(r)
    setLeg((l) => ({
      arrival: { ...l.arrival, date: !l.arrival.date || l.arrival.date === travel.from ? r.from || '' : l.arrival.date },
      departure: { ...l.departure, date: !l.departure.date || l.departure.date === travel.to ? r.to || '' : l.departure.date },
    }))
  }

  const pickHotel = (hid: string) => {
    setHotelId(hid)
    if (hid !== SELF && !stay.from && travel.from) setStay(travel)
    if (hid !== SELF && dinnerQty === 0) setDinnerQty(heads.people)
  }

  const save = async () => {
    if (!mode) return toast.error('กรุณาเลือกว่าลูกเดินทางแบบไหน')
    if (kidIds.length === 0) return toast.error('กรุณาเลือกนักเรียนที่จะเดินทาง')
    if (family && adults.length === 0) return toast.error('กรุณาเพิ่มผู้ปกครองที่เดินทางไปด้วยอย่างน้อย 1 คน')
    if (family && (!travel.from || !travel.to)) return toast.error('กรุณาเลือกวันเดินทางไป – กลับ')
    if (family && !hotelId) return toast.error('กรุณาเลือกที่พัก')
    if (family && hotel && roomPicks.length === 0) return toast.error('กรุณาเลือกจำนวนห้อง')
    if (family && (!leg.arrival.id || !leg.departure.id)) return toast.error('กรุณาเลือกการเดินทางทั้งขาไปและขากลับ')
    if (trip!.refund_terms?.trim() && !terms) return toast.error('กรุณาติ๊กรับทราบเงื่อนไขการยกเลิก')
    setSaving(true)
    try {
      const at = (dir: 'arrival' | 'departure') => (legId(dir) && leg[dir].date && leg[dir].time ? `${leg[dir].date}T${leg[dir].time}` : null)
      const res = await call({
        action: 'save',
        registration: {
          parent_accompanies: family, contact_name: contactName, contact_phone: contactPhone,
          travel_from: travel.from, travel_to: travel.to,
          hotel_id: hotel?.id || null, room_picks: roomPicks, check_in: stay.from, check_out: stay.to,
          breakfast_extra: breakfastExtra, dinner_dates: dinnerDates, dinner_qty: dinnerQty,
          arrival_transfer_id: legId('arrival'), arrival_flight: leg.arrival.ticket, arrival_at: at('arrival'),
          departure_transfer_id: legId('departure'), departure_flight: leg.departure.ticket, departure_at: at('departure'),
          item_picks: itemPicks, terms_accepted: terms, note,
          travelers: travelers.map(({ kind, ...p }) => ({ kind, ...p, diet: p.diet || null })),
        },
      })
      fill(res)
      toast.success('บันทึกแล้ว')
      document.getElementById('trip-payment')?.scrollIntoView({ behavior: 'smooth' })
    } catch (e: any) {
      toast.error(e?.message || 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }

  const cancel = async () => {
    if (!(await confirm({ title: 'ยกเลิกการเดินทาง?', description: 'ถ้าโอนเงินไว้แล้ว แอดมินจะติดต่อเรื่องคืนเงินตามเงื่อนไข', destructive: true, confirmText: 'ยกเลิกการเดินทาง' }))) return
    try {
      fill(await call({ action: 'cancel' }))
      toast.success('ยกเลิกแล้ว')
    } catch (e: any) {
      toast.error(e?.message || 'ไม่สำเร็จ')
    }
  }

  if (error) {
    return (
      <div>
        <LiffPageHeader title="ทริปแข่งต่างประเทศ" onBack={() => router.push('/liff')} />
        <p className="p-6 text-center text-gray-600">{error}</p>
      </div>
    )
  }
  if (!data || !trip) {
    return (
      <div>
        <LiffPageHeader title="ทริปแข่งต่างประเทศ" onBack={() => router.push('/liff')} />
        <div className="p-4 space-y-4"><Skeleton className="h-8 w-2/3" /><SkeletonRows count={6} /></div>
      </div>
    )
  }

  const reg = data.registration
  const registered = reg?.status === 'submitted'
  const notices = (trip.notices || '').split('\n').map((s) => s.trim()).filter(Boolean)
  const termLines = (trip.refund_terms || '').split('\n').map((s) => s.trim()).filter(Boolean)
  const fit = roomFit(trip, hotel?.id, roomPicks, heads.people)
  const included = roomPicks.reduce((s, p) => s + p.qty * (hotel?.roomTypes.find((r) => r.id === p.room_type_id)?.breakfast_included || 0), 0)
  const extraEaters = Math.max(0, heads.tall - included)
  const pins: Pin[] = [
    ...(trip.venue_lat != null && trip.venue_lng != null ? [{ id: 'venue', label: trip.venue_name || 'สนามแข่ง', lat: trip.venue_lat, lng: trip.venue_lng, kind: 'venue' as const }] : []),
    ...trip.hotels.filter((h) => h.lat != null && h.lng != null).map((h) => ({ id: h.id, label: h.name, lat: h.lat!, lng: h.lng!, active: h.id === hotelId })),
  ]
  let step = 0

  return (
    <div className="text-base pb-6">
      <LiffPageHeader title="ทริปแข่งต่างประเทศ" onBack={() => router.push('/liff')} />

      <div className="bg-white px-4 py-5 space-y-2">
        <h1 className="text-xl font-bold">{trip.name}</h1>
        <p className="text-gray-600 flex flex-wrap items-center gap-x-2"><CountryLabel code={trip.country_code} city={trip.city} /><span>· {thaiDateLabel(trip.date_start)}{trip.date_end && trip.date_end !== trip.date_start ? ` – ${thaiDateLabel(trip.date_end)}` : ''}</span></p>
        {trip.levels.length > 0 && <div className="flex flex-wrap gap-2">{trip.levels.map((l) => <LevelBadge key={l} level={l} />)}</div>}
        {locked ? (
          <p className="flex items-center gap-2 rounded-lg bg-gray-100 p-3 text-gray-700"><Lock className="h-5 w-5" />ปิดรับการแก้ไขแล้ว ({thaiDateTimeLabel(trip.deadline)}) ติดต่อแอดมินหากต้องการเปลี่ยนแปลง</p>
        ) : (
          <p className="rounded-lg bg-amber-50 p-3 text-amber-800">แก้ไขข้อมูลได้ถึง <b>{thaiDateTimeLabel(trip.deadline)}</b> หลังจากนั้นทีมงานจะสรุปส่งผู้จัดงาน</p>
        )}
        {trip.currency !== 'THB' && <p className="text-gray-600">ราคาจากผู้จัดเป็น {trip.currency} คิดเป็นบาทที่ <b className="num">1 {trip.currency} = {trip.fx_rate} บาท</b></p>}
        {registered && <Pill tone="green">ลงทะเบียนแล้ว · แก้ล่าสุด {thaiDateTimeLabel(reg!.updated_at)}</Pill>}
      </div>

      {trip.info_html && <section className="mt-2 bg-white"><TripInfoFrame html={trip.info_html} /></section>}

      {notices.length > 0 && (
        <section className="mt-2 bg-white px-4 py-5 space-y-2">
          <h2 className="text-lg font-semibold flex items-center gap-2"><Info className="h-5 w-5 text-primary" />ควรรู้ก่อนกรอก</h2>
          <ul className="space-y-1.5">{notices.map((n, i) => <li key={i} className="flex gap-2"><span className="text-primary">•</span><span>{n}</span></li>)}</ul>
        </section>
      )}

      <div className="mt-2 space-y-2">
        {/* 1. how the kids travel */}
        <Section icon={Users} step={++step} title="ลูกเดินทางแบบไหน">
          <RadioGroup value={mode} onValueChange={(v) => { setMode(v as any); if (v === 'family' && adults.length === 0) setAdults([emptyPerson()]) }} disabled={locked} className="gap-3">
            <ChoiceCard value="coach" active={mode === 'coach'}>
              <span className="block font-semibold">ฝากลูกไปกับคุณครู</span>
              <span className="block text-gray-600">ผู้ปกครองไม่ได้ไป ทีมงานจัดที่พัก การเดินทาง และดูแลน้อง ๆ ให้</span>
            </ChoiceCard>
            <ChoiceCard value="family" active={mode === 'family'}>
              <span className="block font-semibold">ไปด้วยกันกับครอบครัว</span>
              <span className="block text-gray-600">ผู้ปกครองพาไปเอง เลือกที่พัก การเดินทาง และอาหารเองได้</span>
            </ChoiceCard>
          </RadioGroup>
        </Section>

        {mode && (
          <Section icon={Users} step={++step} title="ผู้เดินทาง">
            <div className="space-y-2">
              <Label className="text-base">นักเรียนที่ไปแข่ง</Label>
              <StudentMultiChips
                options={data.family.students.map((s) => ({ id: s.id, name: `${s.nickname || s.name} · ทีม ${s.teamNumber}` }))}
                values={kidIds}
                onChange={(ids) => !locked && setKidIds(ids)}
                allLabel="ทุกคน"
                size="md"
              />
            </div>
            {kidIds.map((sid) => {
              const s = data.family.students.find((x) => x.id === sid)
              return (
                <div key={sid} className="rounded-lg bg-gray-50 p-3 space-y-2">
                  <p className="font-semibold">{s?.nickname || s?.name} <span className="font-normal text-gray-500">· ทีม {s?.teamNumber} {s?.teamName}</span></p>
                  <PersonFields value={kidInfo[sid] || emptyPerson()} onChange={(p) => setKidInfo((m) => ({ ...m, [sid]: p }))} disabled={locked} tripEnd={tripEnd} askTall={family} />
                </div>
              )
            })}

            {family && (
              <>
                {adults.map((a, i) => (
                  <div key={`a${i}`} className="rounded-lg bg-gray-50 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">ผู้ปกครองคนที่ {i + 1}</p>
                      {adults.length > 1 && !locked && <Button variant="ghost" size="icon" onClick={() => setAdults((xs) => xs.filter((_, k) => k !== i))} aria-label="ลบ"><Trash2 className="h-5 w-5 text-red-500" /></Button>}
                    </div>
                    <PersonFields value={a} onChange={(p) => setAdults((xs) => xs.map((x, k) => (k === i ? p : x)))} disabled={locked} tripEnd={tripEnd} askTall={false} />
                  </div>
                ))}
                {children.map((c, i) => (
                  <div key={`c${i}`} className="rounded-lg bg-gray-50 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">ผู้ติดตาม (เด็ก) คนที่ {i + 1}</p>
                      {!locked && <Button variant="ghost" size="icon" onClick={() => setChildren((xs) => xs.filter((_, k) => k !== i))} aria-label="ลบ"><Trash2 className="h-5 w-5 text-red-500" /></Button>}
                    </div>
                    <PersonFields value={c} onChange={(p) => setChildren((xs) => xs.map((x, k) => (k === i ? p : x)))} disabled={locked} tripEnd={tripEnd} askTall />
                  </div>
                ))}
                {!locked && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setAdults((xs) => [...xs, emptyPerson()])}><Plus className="h-5 w-5 mr-1" />ผู้ใหญ่</Button>
                    <Button variant="outline" onClick={() => setChildren((xs) => [...xs, emptyPerson(false)])}><Plus className="h-5 w-5 mr-1" />ผู้ติดตาม (เด็ก)</Button>
                  </div>
                )}
                <p className="rounded-lg bg-blue-50 p-3 text-blue-800">รวม <b className="num">{heads.people}</b> คน · ผู้ใหญ่ {heads.adults} · นักเรียน {heads.kids}{heads.children ? ` · ผู้ติดตามเด็ก ${heads.children}` : ''}</p>
              </>
            )}
            <div className="grid gap-3">
              <div className="space-y-1"><Label className="text-base">ชื่อผู้ติดต่อ</Label><Input value={contactName} onChange={(e) => setContactName(e.target.value)} disabled={locked} /></div>
              <div className="space-y-1"><Label className="text-base">เบอร์โทร</Label><Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} inputMode="tel" disabled={locked} /></div>
            </div>
          </Section>
        )}

        {mode === 'coach' && (
          <section className="bg-white px-4 py-5">
            <p className="rounded-lg bg-blue-50 p-4 text-blue-800">ทีมงานจะจัดห้องพักและการเดินทางให้น้อง ๆ และแจ้งค่าห้องในยอดของครอบครัวภายหลัง (ยอดจะอัปเดตในหน้านี้)</p>
          </section>
        )}

        {family && (
          <Section icon={CalendarRange} step={++step} title="วันเดินทาง">
            <div className="space-y-1">
              <Label className="text-base">วันไป – วันกลับ</Label>
              <DateRangePicker value={travel} onChange={(r) => pickTravel(r || {})} disabled={locked} />
              {trip.date_start && <p className="text-gray-500">ช่วงงาน {thaiDateLabel(trip.date_start)} – {thaiDateLabel(trip.date_end)}</p>}
            </div>
          </Section>
        )}

        {family && (
          <Section icon={Hotel} step={++step} title="ที่พัก">
            {pins.length > 0 && (
              <div className="space-y-1">
                <PinMap pins={pins} lines={hotelId && routes[hotelId] ? [{ id: hotelId, points: routes[hotelId]!.line, label: routeText(routes[hotelId]!) }] : []} tiles={trip.country_code === 'CN' ? 'amap' : 'osm'} onPick={(hid) => !locked && pickHotel(hid)} />
                <p className="text-gray-500">แตะหมุดเพื่อเลือกโรงแรม · 🏆 = สนามแข่ง</p>
              </div>
            )}
            <RadioGroup value={hotelId} onValueChange={pickHotel} disabled={locked} className="gap-3">
              {trip.hotels.map((h) => {
                const from = Math.min(...h.roomTypes.map((r) => r.price_per_night))
                const link = mapLink(trip.country_code, h)
                return (
                  <ChoiceCard key={h.id} value={h.id} active={hotelId === h.id}>
                    <span className="flex flex-wrap items-center gap-2">
                      <b>{h.name}</b>
                      {h.stars && <span className="text-amber-500">{h.stars}</span>}
                      {h.badge && <Pill tone="green" size="sm">{h.badge}</Pill>}
                    </span>
                    {routes[h.id] && <span className="block text-gray-700 flex items-center gap-1"><Car className="h-4 w-4 shrink-0 text-blue-600" />ไปสนามแข่ง {routeText(routes[h.id]!)}</span>}
                    {h.location_note && <span className="block text-gray-700 flex items-center gap-1"><MapPin className="h-4 w-4 shrink-0 text-primary" />{h.location_note}</span>}
                    {h.note && <span className="block text-gray-500">{h.note}</span>}
                    {h.roomTypes.length > 0 && <span className="block">เริ่ม <b className="num">{priceText(from)}</b> / ห้อง / คืน</span>}
                    {link && <a href={link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="mt-1 inline-flex items-center gap-1 text-primary underline">เปิดแผนที่</a>}
                  </ChoiceCard>
                )
              })}
              <ChoiceCard value={SELF} active={hotelId === SELF}>
                <span className="block font-semibold">จองที่พักเอง</span>
                <span className="block text-gray-600">ไม่รวมในยอดนี้</span>
              </ChoiceCard>
            </RadioGroup>

            {hotel && (
              <div className="space-y-4 rounded-lg bg-gray-50 p-3">
                <div className="space-y-1">
                  <Label className="text-base">วันเข้าพัก – วันออก</Label>
                  <DateRangePicker value={stay} onChange={(r) => setStay(r || {})} disabled={locked} />
                  {nights.length > 0 && <p className="text-gray-600">{nights.length} คืน · {nights.map((d) => thaiWeekdayDateLabel(d)).join(', ')}</p>}
                </div>
                <div className="space-y-3">
                  <Label className="text-base flex items-center gap-2"><BedDouble className="h-5 w-5 text-primary" />เลือกห้อง (ผสมหลายแบบได้)</Label>
                  {hotel.roomTypes.map((r) => {
                    const q = roomQty[r.id] || { qty: 0, extra: 0 }
                    const setQ = (patch: Partial<typeof q>) => setRoomQty((m) => ({ ...m, [r.id]: { ...q, ...patch } }))
                    return (
                      <div key={r.id} className={cn('rounded-lg border bg-white p-3 space-y-2', q.qty > 0 ? 'border-primary' : 'border-gray-200')}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold">{r.name}</p>
                            <p className="text-gray-600">{r.capacity ? `นอนได้ ${r.capacity} คน · ` : ''}{r.breakfast_included ? `รวมอาหารเช้า ${r.breakfast_included} คน` : 'ไม่รวมอาหารเช้า'}</p>
                            <p className="text-gray-600 num">{roomPriceText(r, money)}</p>
                          </div>
                          <QtyStepper value={q.qty} onChange={(v) => setQ({ qty: v, extra: Math.min(q.extra, v) })} max={10} disabled={locked} />
                        </div>
                        {q.qty > 0 && r.extra_bed_allowed && (
                          <div className="flex items-center justify-between gap-3 border-t pt-2">
                            <span>เตียงเสริม <span className="block text-gray-500">+{hotel.extra_bed_pct}% ของค่าห้อง/คืน (ไม่ค่อยคุ้ม)</span></span>
                            <QtyStepper value={q.extra} onChange={(v) => setQ({ extra: v })} max={q.qty} disabled={locked} />
                          </div>
                        )}
                      </div>
                    )
                  })}
                  {fit.short > 0 && <p className="flex items-center gap-1 text-amber-700"><AlertTriangle className="h-4 w-4" />เตียงไม่พอ ขาดอีก {fit.short} ที่ (มี {fit.beds} · คน {heads.people}) เพิ่มห้องหรือเตียงเสริม — ถ้าเด็กเล็กนอนเตียงเดียวกับผู้ใหญ่ได้ก็ข้ามได้</p>}
                </div>

                {(hotel.breakfast_price ?? 0) > 0 && roomPicks.length > 0 && (
                  <label className="flex items-start gap-3 rounded-lg bg-white p-3">
                    <Checkbox checked={breakfastExtra} onCheckedChange={(v) => setBreakfastExtra(v === true)} disabled={locked} className="mt-1" />
                    <span>
                      อาหารเช้าสำหรับคนที่เกินจากห้อง <b className="num">{extraEaters}</b> คน
                      <span className="block text-gray-500">ห้องรวมให้ {included} คน · ต้องการ {heads.tall} คน (เด็กต่ำกว่า 1.2 ม. ฟรี) · {priceText(hotel.breakfast_price!)} / คน / เช้า</span>
                    </span>
                  </label>
                )}

                {hotel.dinner_price != null && hotel.dinner_price > 0 && nights.length > 0 && (
                  <div className="space-y-2 rounded-lg bg-white p-3">
                    <Label className="text-base flex items-center gap-2"><Utensils className="h-5 w-5 text-primary" />อาหารเย็นที่โรงแรม ({priceText(hotel.dinner_price)} / คน / มื้อ)</Label>
                    <ToggleChips options={nights.map((d) => ({ value: d, label: thaiWeekdayDateLabel(d) }))} values={dinnerDates} onChange={setDinnerDates} disabled={locked} />
                    {dinnerDates.length > 0 && (
                      <div className="flex items-center justify-between gap-3">
                        <span>จำนวนคนทาน</span>
                        <QtyStepper value={dinnerQty} onChange={setDinnerQty} min={1} max={heads.people} suffix="คน" disabled={locked} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </Section>
        )}

        {family && trip.transfers.length > 0 && (
          <Section icon={Bus} step={++step} title="การเดินทาง">
            {(['arrival', 'departure'] as const).map((dir) => {
              const list = trip.transfers.filter((t) => t.direction === dir)
              const cur = leg[dir]
              const chosen: TripTransfer | undefined = list.find((t) => t.id === cur.id)
              const setLeg1 = (patch: Partial<typeof cur>) => setLeg((l) => ({ ...l, [dir]: { ...l[dir], ...patch } }))
              return (
                <div key={dir} className="space-y-2">
                  <p className="font-semibold">{dir === 'arrival' ? 'ขาไป' : 'ขากลับ'}</p>
                  <RadioGroup value={cur.id} onValueChange={(v) => setLeg1({ id: v })} disabled={locked} className="gap-2">
                    {list.map((t) => {
                      const blocked = t.hotel_guests_only && !hotel
                      return (
                        <ChoiceCard key={t.id} value={t.id} active={cur.id === t.id} disabled={blocked}>
                          <span className="flex justify-between gap-2">
                            <b>{t.city}</b>
                            <span className="num shrink-0">{t.price > 0 ? `${priceText(t.price)}${t.price_unit === 'person' ? ' /คน' : ' /ครอบครัว'}` : <Pill tone="green" size="sm">ฟรี</Pill>}</span>
                          </span>
                          {t.route && <span className="block text-gray-600">{t.route}</span>}
                          {t.schedule_note && <span className="block text-gray-500">{t.schedule_note}</span>}
                          {t.hotel_guests_only && <span className="block text-gray-500">{blocked ? 'เฉพาะผู้ที่พักโรงแรมของผู้จัด' : 'สำหรับผู้พักโรงแรมของผู้จัด'}</span>}
                          {t.min_families ? <span className="block text-gray-500">ขั้นต่ำ {t.min_families} {t.price_unit === 'person' ? 'คน' : 'ครอบครัว'} (รวมทั้งทีม)</span> : null}
                        </ChoiceCard>
                      )
                    })}
                    <ChoiceCard value={NONE} active={cur.id === NONE}>เดินทางเอง</ChoiceCard>
                  </RadioGroup>
                  {chosen && (
                    <div className="grid gap-3 rounded-lg bg-blue-50 p-3">
                      <div className="space-y-1">
                        <Label className="text-base">{chosen.ticket_kind === 'train' ? 'ขบวนรถไฟ' : 'เที่ยวบิน'}</Label>
                        <Input value={cur.ticket} onChange={(e) => setLeg1({ ticket: e.target.value.toUpperCase() })} placeholder={chosen.ticket_kind === 'train' ? 'เช่น G7015' : 'เช่น TG664'} disabled={locked} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-base">{dir === 'arrival' ? 'วันเวลาที่ถึง' : 'วันเวลาที่ออก'} (เวลาท้องถิ่น)</Label>
                        <div className="grid grid-cols-[1fr_8rem] gap-2">
                          <DateRangePicker mode="single" value={cur.date || undefined} onChange={(d) => setLeg1({ date: d || '' })} disabled={locked} />
                          <TimePicker value={cur.time} onChange={(v: string) => setLeg1({ time: v })} disabled={locked} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </Section>
        )}

        {mode && trip.items.length > 0 && (
          <Section icon={Utensils} step={++step} title="อาหารและรายการอื่น">
            {trip.items.map((item) => {
              const max = itemUnitCount(item.unit, heads)
              if (max === 0) return null
              if (item.required) {
                return (
                  <div key={item.id} className="rounded-lg bg-gray-50 p-3">
                    <p className="flex justify-between gap-2"><b>{item.name}</b><Pill tone="gray" size="sm">บังคับ</Pill></p>
                    {item.note && <p className="text-gray-600">{item.note}</p>}
                    <p className="text-gray-600">{priceText(item.price)} {ITEM_UNIT_LABEL[item.unit]} × {max}{item.dates.length ? ` × ${item.dates.length} วัน` : ''}</p>
                  </div>
                )
              }
              const v = items[item.id] || { on: false, dates: [...item.dates], qty: max }
              const setV = (patch: Partial<typeof v>) => setItems((m) => ({ ...m, [item.id]: { ...v, ...patch } }))
              return (
                <div key={item.id} className={cn('rounded-lg border p-3 space-y-2', v.on ? 'border-primary' : 'border-gray-200')}>
                  <label className="flex items-start gap-3">
                    <Checkbox checked={v.on} onCheckedChange={(c) => setV({ on: c === true })} disabled={locked} className="mt-1" />
                    <span>
                      <b>{item.name}</b>
                      <span className="block text-gray-600">{priceText(item.price)} {ITEM_UNIT_LABEL[item.unit]}{item.dates.length ? ' / วัน' : ''}</span>
                      {item.note && <span className="block text-gray-500">{item.note}</span>}
                    </span>
                  </label>
                  {v.on && item.dates.length > 0 && <ToggleChips options={item.dates.map((d) => ({ value: d, label: thaiWeekdayDateLabel(d) }))} values={v.dates} onChange={(dates) => setV({ dates })} disabled={locked} />}
                  {v.on && item.unit !== 'family' && max > 1 && (
                    <div className="flex items-center justify-between gap-3">
                      <span>จำนวน</span>
                      <QtyStepper value={Math.min(v.qty, max)} onChange={(qty) => setV({ qty })} min={1} max={max} suffix="คน" disabled={locked} />
                    </div>
                  )}
                </div>
              )
            })}
          </Section>
        )}

        {mode && (
          <Section icon={Wallet} step={++step} title="สรุปค่าใช้จ่าย">
            <div className="space-y-3">
              {priced.lines.length === 0 && <p className="text-gray-500">เลือกนักเรียนและตัวเลือกด้านบน</p>}
              {priced.lines.map((l) => (
                <div key={l.key} className="flex justify-between gap-3">
                  <span className="min-w-0">{l.label}<span className="block text-gray-500">{l.detail}</span></span>
                  <span className="num shrink-0">{formatBaht(l.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>รวม</span><span className="num">{formatBaht(priced.total)}</span></div>
              {trip.currency !== 'THB' && <p className="text-gray-500">ราคาต่างประเทศคิดที่ 1 {trip.currency} = {trip.fx_rate} บาท ปัดขึ้นเป็นบาทเต็ม</p>}
            </div>
            <div className="space-y-1">
              <Label className="text-base">หมายเหตุถึงทีมงาน</Label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="เช่น ขอห้องติดกับอีกครอบครัว" disabled={locked} />
            </div>
            {termLines.length > 0 && (
              <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-amber-900">
                <p className="font-semibold">เงื่อนไขการยกเลิกและคืนเงิน</p>
                <ul className="space-y-1">{termLines.map((t, i) => <li key={i} className="flex gap-2"><span>•</span><span>{t}</span></li>)}</ul>
                <label className="flex items-center gap-3 pt-1">
                  <Checkbox checked={terms} onCheckedChange={(v) => setTerms(v === true)} disabled={locked} />
                  <b>รับทราบเงื่อนไข</b>
                </label>
              </div>
            )}
            {!locked && (
              <div className="space-y-2">
                <Button className="w-full" size="lg" onClick={save} disabled={saving}>
                  <Check className="h-5 w-5 mr-1" />{saving ? 'กำลังบันทึก…' : registered ? 'บันทึกการแก้ไข' : 'ส่งฟอร์มลงทะเบียน'}
                </Button>
                {registered && <Button variant="ghost" className="w-full text-red-600" onClick={cancel}>ยกเลิกการเดินทาง</Button>}
              </div>
            )}
          </Section>
        )}

        {registered && data.balance && <PaymentSection reg={reg!} balance={data.balance} payTo={data.payTo} call={call} onDone={fill} />}
      </div>
    </div>
  )
}

// ---- แจ้งโอน --------------------------------------------------------------

function PaymentSection({ reg, balance, payTo, call, onDone }: {
  reg: TripRegistration; balance: ReturnType<typeof tripBalance>; payTo: TripData['payTo']
  call: (body: any) => Promise<any>; onDone: (d: TripData) => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [amount, setAmount] = useState<number | null>(balance.due > 0 ? balance.due : null)
  const [date, setDate] = useState(bangkokToday())
  const [time, setTime] = useState('')
  const [slip, setSlip] = useState<{ file: Blob; url: string } | null>(null)
  const [sending, setSending] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => { setAmount(balance.due > 0 ? balance.due : null) }, [balance.due])

  const pick = async (f: File | undefined) => {
    if (!f) return
    try {
      const blob = await resizeImageToJpeg(f, 1280, 0.85)
      setSlip({ file: blob, url: URL.createObjectURL(blob) })
    } catch (e: any) {
      toast.error(e?.message || 'อ่านรูปไม่ได้')
    }
  }

  const send = async () => {
    if (!slip) return toast.error('กรุณาแนบรูปสลิป')
    if (!amount || amount <= 0) return toast.error('กรุณากรอกยอดที่โอน')
    setSending(true)
    try {
      const image: string = await new Promise((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(r.result as string)
        r.onerror = reject
        r.readAsDataURL(slip.file)
      })
      onDone(await call({ action: 'slip', amount, transferredAt: date ? `${date}T${time || '00:00'}` : null, image }))
      setSlip(null)
      toast.success('แจ้งโอนแล้ว รอทีมงานตรวจสอบ')
    } catch (e: any) {
      toast.error(e?.message || 'แจ้งโอนไม่สำเร็จ')
    } finally {
      setSending(false)
    }
  }

  const tone = balance.state === 'paid' ? 'bg-green-50 text-green-800' : balance.state === 'refund' ? 'bg-violet-50 text-violet-800' : balance.state === 'pending' ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-800'

  return (
    <section id="trip-payment" className="bg-white px-4 py-5 space-y-4">
      <h2 className="text-lg font-semibold flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" />ชำระเงิน</h2>
      <div className={cn('rounded-lg p-4 space-y-1', tone)}>
        <p className="font-semibold">{TRIP_PAY_STATE_LABEL[balance.state]}</p>
        <p>ยอดรวม <b className="num">{formatBaht(reg.total_amount)}</b> · ยืนยันแล้ว <b className="num">{formatBaht(balance.paid)}</b>{balance.pending > 0 && <> · รอตรวจ <b className="num">{formatBaht(balance.pending)}</b></>}</p>
        {balance.due > 0 && <p className="text-lg">ต้องโอนอีก <b className="num">{formatBaht(balance.due)}</b></p>}
        {balance.due < 0 && <p className="text-lg">ทีมงานจะโอนคืน <b className="num">{formatBaht(-balance.due)}</b></p>}
      </div>

      {balance.due > 0 && (
        <>
          {payTo?.accounts.length ? payTo.accounts.map((acc) => (
            <div key={acc.accountNumber} className="rounded-lg bg-gray-50 p-4 space-y-2">
              {payTo.branchName && <p className="text-gray-500">บัญชีสาขา{payTo.branchName}</p>}
              <p className="font-semibold">{acc.bankName}</p>
              <p className="text-gray-600">{acc.accountName}</p>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-lg bg-white p-3"
                onClick={async () => {
                  try { await navigator.clipboard.writeText(acc.accountNumber.replace(/[-\s]/g, '')); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* blocked */ }
                }}
              >
                <span className="num text-lg font-semibold">{acc.accountNumber}</span>
                <span className="flex items-center gap-1 text-primary">{copied ? <><Check className="h-4 w-4" />คัดลอกแล้ว</> : <><Copy className="h-4 w-4" />คัดลอก</>}</span>
              </button>
            </div>
          )) : (
            <p className="rounded-lg bg-amber-50 p-4 text-amber-800">ยังไม่มีเลขบัญชีสำหรับสาขาของคุณ กรุณาติดต่อแอดมินก่อนโอน</p>
          )}
          <div className="grid gap-3">
            <div className="space-y-1">
              <Label className="text-base">ยอดที่โอน</Label>
              <NumberInput value={amount} onValueChange={setAmount} decimals={2} suffix="฿" />
            </div>
            <div className="space-y-1">
              <Label className="text-base">วันเวลาที่โอน</Label>
              <div className="grid grid-cols-[1fr_8rem] gap-2">
                <DateRangePicker mode="single" value={date || undefined} onChange={(d) => setDate(d || '')} />
                <TimePicker value={time} onChange={setTime} />
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            {slip ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={slip.url} alt="สลิป" className="h-28 w-24 rounded object-cover" />
                <Button variant="outline" onClick={() => fileRef.current?.click()}>เปลี่ยนรูป</Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload className="h-5 w-5 mr-1" />แนบสลิป</Button>
            )}
            <Button size="lg" onClick={send} disabled={sending}>{sending ? 'กำลังส่ง…' : 'แจ้งโอน'}</Button>
          </div>
        </>
      )}

      {reg.payments.length > 0 && (
        <div className="space-y-2">
          <p className="font-semibold">ประวัติการโอน</p>
          {reg.payments.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
              <span>
                <span className="num font-medium">{p.kind === 'refund' ? 'คืนเงิน ' : ''}{formatBaht(p.amount)}</span>
                <span className="block text-gray-500">{p.transferred_at ? thaiNaiveDateTimeLabel(p.transferred_at) : thaiDateTimeLabel(p.created_at)}</span>
              </span>
              {p.kind === 'refund' ? <Pill tone="violet">คืนแล้ว</Pill>
                : p.status === 'confirmed' ? <Pill tone="green">ยืนยันแล้ว</Pill>
                  : p.status === 'rejected' ? <Pill tone="red">ไม่ผ่าน ติดต่อแอดมิน</Pill>
                    : <Pill tone="amber">รอตรวจ</Pill>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
