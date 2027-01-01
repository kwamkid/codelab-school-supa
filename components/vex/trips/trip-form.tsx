'use client'

// ฟอร์มทริปแข่งต่างประเทศในแอปผู้ปกครอง — เปิดจากลิงก์ที่แอดมินส่งในไลน์กรุ๊ป (liff.line.me/<id>/trip/<tripId>)
// One component, two hosts: LIFF page app/liff/(portal)/trip/[id] (call = /api/liff/trip) and the admin
// test page /vexteam/trips/[id]/test inside FormTestFrame (call = /api/admin/vex/trips/[id]/test).
// ลำดับ (owner 2026-12-09): ลูกไปแบบไหน (ฝากครู / ไปด้วยกัน) → ผู้เดินทาง + พาสปอร์ต → วันเดินทาง →
// ที่พัก (แผนที่ปักหมุด · หลายห้อง · เตียงเสริม · อาหารเช้า/เย็น) → การเดินทาง → อาหาร/รายการเสริม → สรุปยอด + เงื่อนไข → แจ้งโอน
// แก้ได้จนถึงเดดไลน์ · ราคาคิดจาก lib/vex/trip-pricing.ts ตัวเดียวกับ server · ราคาต่างประเทศแปลงเป็นบาท

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, BedDouble, Bus, CalendarRange, Car, Check, ChevronLeft, ChevronRight, CircleCheck, ClipboardList, Hotel, ImagePlus, Info, Lock, MapPin, Pencil, Plus, Trash2, Utensils, Users, Wallet } from 'lucide-react'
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
import { QtyStepper } from '@/components/ui/qty-stepper'
import { ToggleChips } from '@/components/ui/toggle-chips'
import { PinMap, type MapPin as Pin } from '@/components/ui/pin-map'
import { routeText, useRoutes } from '@/lib/geo/use-routes'
import { Pill } from '@/components/ui/pill'
import { CopyButton } from '@/components/ui/copy-button'
import { BankLogo } from '@/components/ui/bank-logo'
import { StepBar } from '@/components/ui/step-bar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { TripInfoFrame } from '@/components/vex/trips/trip-info-frame'
import { TripAnswer } from '@/components/vex/trips/trip-answer'
import { CountryLabel } from '@/components/ui/country-flag'
import { LevelBadge } from '@/components/vex/level-badge'
import { resizeImageToJpeg } from '@/lib/utils/image'
import { bangkokToday, formatBaht, formatMoney, thaiDateLabel, thaiDateTimeLabel, thaiNaiveDateTimeLabel, thaiWeekdayDateLabel, weekdayShort } from '@/lib/format'
import {
  ITEM_UNIT_LABEL, breakfastEaters, directionsLink, itemUnitCount, localNameLabel, mapLink, nightDates, passportTooSoon, priceTrip, roomFit, toBaht, tripHeads,
  TRIP_PAY_STATE_LABEL, type tripBalance,
} from '@/lib/vex/trip-pricing'
import type { TripConfig, TripHotel, TripRegistration, TripRoomType, TripTransfer, TripTravelerInput } from '@/lib/vex/trip-types'
import { cn } from '@/lib/utils'
import { said, shownIn, tr, trn } from '@/lib/i18n/parent'

/** only kids on a VEX team of the trip's season (server filters) */
interface FamilyStudent { id: string; name: string; nickname: string | null; birthdate: string | null; teamNumber: string; teamName: string }
export interface TripData {
  trip: TripConfig
  editable: boolean
  family: { name: string; phone: string; students: FamilyStudent[] }
  registration: TripRegistration | null
  /** admin test mode only: sample answer to start from (not saved) */
  draft?: unknown
  /** staff approved the answer → payment tab opens, parent edits locked */
  approved?: boolean
  /** staff editing on the family's behalf (admin edit page) */
  asAdmin?: boolean
  balance: ReturnType<typeof tripBalance> | null
  /** bank account(s) of the family's branch (Settings → การชำระเงิน) */
  payTo: { branchId: string; branchName: string; accounts: { bankName: string; accountName: string; accountNumber: string }[] } | null
}

type Person = Omit<TripTravelerInput, 'kind' | 'student_id'> & { tall: boolean; diet: string }
const emptyPerson = (tall = true): Person => ({ passport_name: '', passport_number: '', passport_expiry: '', birth_date: '', tall, diet: '' })
const SELF = 'self'
const NONE = 'none'

function Section({ icon: Icon, title, children, className }: { icon: any; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('bg-white px-4 py-5 space-y-4', className)}>
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <Icon className="h-5 w-5 text-primary" />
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

/** labels of the passport fields still empty (all are needed: airline + travel insurance) */
function missingFields(p: Person): string[] {
  const miss: string[] = []
  if (!p.passport_name) miss.push(tr('ชื่อตามพาสปอร์ต'))
  if (!p.passport_number) miss.push(tr('เลขพาสปอร์ต'))
  if (!p.passport_expiry) miss.push(tr('วันหมดอายุพาสปอร์ต'))
  if (!p.birth_date) miss.push(tr('วันเกิด'))
  return miss
}

function PersonFields({ value, onChange, disabled, tripEnd, askTall, showMissing = false }: { value: Person; onChange: (p: Person) => void; disabled: boolean; tripEnd: string | null; askTall: boolean; showMissing?: boolean }) {
  const set = (patch: Partial<Person>) => onChange({ ...value, ...patch })
  // after a failed "next": empty required fields turn red; focusFirstMissing() jumps to the first one
  const miss = (v: string) => showMissing && !v
  const box = (v: string, base: string) => cn(base, miss(v) && 'field-missing')
  const hint = (v: string) => (miss(v) ? <p className="field-missing-text">{tr('กรุณากรอกช่องนี้')}</p> : null)
  return (
    <div className="grid gap-3">
      <div className={box(value.passport_name, 'space-y-1')}>
        <Label className="text-base">{tr('ชื่อ-นามสกุลตามพาสปอร์ต (ภาษาอังกฤษ)')}</Label>
        <Input value={value.passport_name} onChange={(e) => set({ passport_name: e.target.value.toUpperCase() })} placeholder="SOMCHAI JAIDEE" disabled={disabled} autoCapitalize="characters" enterKeyHint="next" aria-invalid={miss(value.passport_name) || undefined} />
        {hint(value.passport_name)}
      </div>
      <div className={box(value.passport_number, 'space-y-1')}>
        <Label className="text-base">{tr('เลขพาสปอร์ต')}</Label>
        <Input value={value.passport_number} onChange={(e) => set({ passport_number: e.target.value.toUpperCase() })} placeholder="AA1234567" disabled={disabled} enterKeyHint="next" aria-invalid={miss(value.passport_number) || undefined} />
        {hint(value.passport_number)}
      </div>
      <div className="grid grid-cols-2 items-end gap-3">
        <div className={box(value.passport_expiry, 'space-y-1')}>
          <Label className="text-base">{tr('วันหมดอายุ')}</Label>
          <DateRangePicker mode="single" value={value.passport_expiry || undefined} onChange={(d) => set({ passport_expiry: d || '' })} disabled={disabled} />
          {hint(value.passport_expiry)}
        </div>
        <div className={box(value.birth_date, 'space-y-1')}>
          <Label className="text-base">{tr('วันเกิด')}{' '}<span className="text-sm font-normal text-gray-500">{tr('(ใช้ทำประกัน)')}</span></Label>
          <DateRangePicker mode="single" value={value.birth_date || undefined} onChange={(d) => set({ birth_date: d || '' })} disabled={disabled} />
          {hint(value.birth_date)}
        </div>
      </div>
      {passportTooSoon(value.passport_expiry || null, tripEnd) && (
        <p className="text-red-600 flex items-center gap-1"><AlertTriangle className="h-4 w-4" />{tr('พาสปอร์ตเหลืออายุไม่ถึง 6 เดือนหลังวันเดินทาง อาจเข้าประเทศไม่ได้')}</p>
      )}
      {askTall && (
        <label className="flex items-center gap-3">
          <Checkbox checked={value.tall} onCheckedChange={(v) => set({ tall: v === true })} disabled={disabled} />
          <span className={shownIn() === 'th' ? 'whitespace-nowrap' : undefined}>{tr('สูง 1.2 ม. ขึ้นไป')}{' '}<span className="text-sm text-gray-500">{tr('· บางโรงแรมให้เด็กต่ำกว่านี้ทานอาหารเช้าฟรี')}</span></span>
        </label>
      )}
      <div className="space-y-1">
        <Label className="text-base">{tr('อาหารพิเศษ / แพ้อาหาร')}</Label>
        <Input value={value.diet} onChange={(e) => set({ diet: e.target.value })} placeholder={tr('เช่น ฮาลาล, แพ้กุ้ง (ไม่มีเว้นว่าง)')} disabled={disabled} enterKeyHint="next" />
      </div>
    </div>
  )
}

/** "ปกติ $110 · ศ. $130 · ส. $150" */
function roomPriceText(r: TripRoomType, money: (v: number) => string) {
  const parts = [tr('ปกติ {0}', money(r.price_per_night))]
  for (const [dow, v] of Object.entries(r.price_by_dow || {}).sort()) parts.push(`${weekdayShort(+dow)} ${money(v)}`)
  return parts.join(' · ')
}

export type TripFormCall = (body: any) => Promise<TripData & { success?: boolean }>

export function TripForm({ call, ready = true, onBack }: {
  /** POST { action, ... } to the host's route; resolves to fresh TripData */
  call: TripFormCall
  /** false while the host is still signing in (LIFF) */
  ready?: boolean
  onBack?: () => void
}) {
  const confirm = useConfirm()
  const [data, setData] = useState<TripData | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  /** page tabs (owner 2026-12-10: info and form were one very long page) + the form's current step */
  const [view, setView] = useState<'info' | 'form' | 'pay'>('info')
  const [stepKey, setStepKey] = useState('people')
  /** sent answer: the form tab shows a "done" card until they press แก้ไข (owner 2026-12-10) */
  const [editing, setEditing] = useState(false)
  /** a "next"/send was refused for empty passport fields → show which ones (red) until they are filled */
  const [showMissing, setShowMissing] = useState(false)
  /** top of the tabs — every step change / tab jump scrolls here so the next fields start at the top
      (window.scrollTo did nothing when the page scrolls inside a container) */
  const topRef = useRef<HTMLDivElement>(null)
  const toTop = () => requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: 'start' }))
  // guided filling (owner 2026-12-10): pick how they travel → scroll to the kids; pick a kid → their first field
  const kidsRef = useRef<HTMLDivElement>(null)
  const toKids = () => setTimeout(() => kidsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  const focusPerson = (sid: string) => setTimeout(() => {
    const box = document.querySelector<HTMLElement>(`[data-person="${sid}"]`)
    box?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    box?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
  }, 80)
  /** Enter in a text field → next text field of the step (phone keyboards show "ถัดไป") */
  const enterNext = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement
    if (e.key !== 'Enter' || t.tagName !== 'INPUT') return
    const fields = Array.from((e.currentTarget as HTMLElement).querySelectorAll<HTMLInputElement>('input:not([type=hidden]):not([disabled]):not([type=checkbox]):not([type=radio])'))
      .filter((f) => f.offsetParent !== null)
    const next = fields[fields.indexOf(t as HTMLInputElement) + 1]
    if (!next) return
    e.preventDefault()
    next.focus()
    next.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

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
  const [openHotel, setOpenHotel] = useState<string | null>(null) // hotel card whose details are unfolded
  const [editStay, setEditStay] = useState(false)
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
    // test mode: nothing saved yet → start from the server's sample answer (every step filled)
    const live = r?.status === 'submitted' ? r : (d.draft as TripRegistration | null | undefined) || null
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

  useEffect(() => {
    if (!ready) return
    call({ action: 'data' })
      .then((d) => { fill(d); if (d.asAdmin) setView('form'); else if (d.approved) setView('pay'); else if (d.registration?.status === 'submitted') setView('form') })
      .catch((e) => setError(said(e?.message) || tr('โหลดข้อมูลไม่สำเร็จ')))
  }, [ready, call, fill])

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

  // ---- steps (owner 2026-12-10) — only the ones this family needs; each checks its own fields
  const steps = [
    { key: 'people', label: tr('ผู้เดินทาง'), icon: Users },
    ...(family ? [{ key: 'stay', label: tr('วันเดินทาง + ที่พัก'), icon: Hotel }] : []),
    ...(family && (trip?.transfers.length || 0) > 0 ? [{ key: 'transfer', label: tr('รถรับส่ง'), icon: Bus }] : []),
    ...(mode && (trip?.items.length || 0) > 0 ? [{ key: 'items', label: tr('อาหาร + อื่น ๆ'), icon: Utensils }] : []),
    { key: 'summary', label: tr('สรุป + ส่ง'), icon: Wallet },
  ]
  const cur = steps.some((x) => x.key === stepKey) ? stepKey : 'people'
  const stepIdx = steps.findIndex((x) => x.key === cur)
  /** first traveller with an empty passport field, as a sentence; '' = all filled */
  const missingPassport = (): string => {
    const who = [
      ...kidIds.map((sid) => { const s = data?.family.students.find((x) => x.id === sid); return { name: s?.nickname || s?.name || tr('นักเรียน'), p: kidInfo[sid] || emptyPerson() } }),
      ...(family ? adults.map((p, i) => ({ name: tr('ผู้ปกครองคนที่ {0}', i + 1), p })) : []),
      ...(family ? children.map((p, i) => ({ name: tr('ผู้ติดตาม (เด็ก) คนที่ {0}', i + 1), p })) : []),
    ]
    for (const { name, p } of who) {
      const miss = missingFields(p)
      if (miss.length) return tr('{0}: ยังไม่ได้กรอก{1}', name, miss.join(' · '))
    }
    return ''
  }
  const stepError = (key: string): string => {
    if (key === 'people') {
      if (!mode) return tr('กรุณาเลือกว่าลูกเดินทางแบบไหน')
      if (kidIds.length === 0) return tr('กรุณาเลือกนักเรียนที่จะเดินทาง')
      if (family && adults.length === 0) return tr('กรุณาเพิ่มผู้ปกครองที่เดินทางไปด้วยอย่างน้อย 1 คน')
      const miss = missingPassport()
      if (miss) return miss
    }
    if (key === 'stay' && family) {
      if (!travel.from || !travel.to) return tr('กรุณาเลือกวันเดินทางไป – กลับ')
      if (!hotelId) return tr('กรุณาเลือกที่พัก')
      // a hotel with no room prices = parents book it themselves (official event link) — nothing to pick here
      if (hotel && hotel.roomTypes.length > 0 && roomPicks.length === 0) return tr('กรุณาเลือกจำนวนห้อง')
    }
    if (key === 'transfer' && family && (!leg.arrival.id || !leg.departure.id)) return tr('กรุณาเลือกการเดินทางทั้งขาไปและขากลับ')
    if (key === 'summary' && trip?.refund_terms?.trim() && !terms) return tr('กรุณาติ๊กรับทราบเงื่อนไขการยกเลิก')
    return ''
  }
  /** a step failed: missing passport fields → red boxes + focus the first one; anything else → toast */
  const failStep = (key: string, err: string) => {
    setStepKey(key)
    if (err === missingPassport()) {
      setShowMissing(true)
      setTimeout(() => {
        const el = document.querySelector<HTMLElement>('.field-missing')
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el?.querySelector<HTMLElement>('input, button[aria-label]')?.focus({ preventScroll: true })
      }, 80)
    } else toast.error(err)
  }
  const doneSteps = new Set(steps.slice(0, stepIdx).map((x) => x.key))
  const goStep = (key: string) => {
    // forward jumps only past steps that are complete
    const to = steps.findIndex((x) => x.key === key)
    for (let i = stepIdx; i < to; i++) {
      const err = stepError(steps[i].key)
      if (err) { failStep(steps[i].key, err); return }
    }
    setStepKey(key)
    toTop()
  }
  const next = () => goStep(steps[stepIdx + 1].key)
  // ถัดไป is grey and not tappable until this step is complete (owner 2026-12-27)
  const blockedNext = !locked && cur !== 'summary' && !!stepError(cur)

  const save = async () => {
    for (const st of steps) {
      const err = stepError(st.key)
      if (err) return failStep(st.key, err)
    }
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
      toast.success(registered ? tr('บันทึกการแก้ไขแล้ว') : tr('ส่งฟอร์มเรียบร้อยแล้ว'))
      setEditing(false)
      setView('form')
      toTop()
    } catch (e: any) {
      toast.error(said(e?.message) || tr('บันทึกไม่สำเร็จ'))
    } finally {
      setSaving(false)
    }
  }

  const cancel = async () => {
    if (!(await confirm({ title: tr('ยกเลิกการเดินทาง?'), description: tr('ถ้าโอนเงินไว้แล้ว แอดมินจะติดต่อเรื่องคืนเงินตามเงื่อนไข'), destructive: true, confirmText: tr('ยกเลิกการเดินทาง') }))) return
    try {
      fill(await call({ action: 'cancel' }))
      toast.success(tr('ยกเลิกแล้ว'))
    } catch (e: any) {
      toast.error(said(e?.message) || tr('ไม่สำเร็จ'))
    }
  }

  if (error) {
    return (
      <div>
        <LiffPageHeader title={tr('ทริปแข่งต่างประเทศ')} onBack={onBack} />
        <p className="p-6 text-center text-gray-600">{error}</p>
      </div>
    )
  }
  if (!data || !trip) {
    return (
      <div>
        <LiffPageHeader title={tr('ทริปแข่งต่างประเทศ')} onBack={onBack} />
        <div className="p-4 space-y-4"><Skeleton className="h-8 w-2/3" /><SkeletonRows count={6} /></div>
      </div>
    )
  }

  const reg = data.registration
  const registered = reg?.status === 'submitted'
  const payOpen = registered && !!data.approved && !data.asAdmin
  const showDone = registered && !editing && !data.asAdmin
  const formFirst = registered || !!data.asAdmin
  const formTab = <TabsTrigger value="form"><ClipboardList />{data.asAdmin ? tr('ฟอร์มผู้ปกครอง') : registered ? tr('ฟอร์มของฉัน') : tr('กรอกฟอร์ม')}</TabsTrigger>
  const notices = (trip.notices || '').split('\n').map((s) => s.trim()).filter(Boolean)
  const termLines = (trip.refund_terms || '').split('\n').map((s) => s.trim()).filter(Boolean)
  const fit = roomFit(trip, hotel?.id, roomPicks, heads.people)
  const included = roomPicks.reduce((s, p) => s + p.qty * (hotel?.roomTypes.find((r) => r.id === p.room_type_id)?.breakfast_included || 0), 0)
  const eaters = hotel ? breakfastEaters(hotel, heads) : heads.people
  const extraEaters = Math.max(0, eaters - included)
  // the ≥1.2 m question only matters when some hotel lets small kids eat breakfast free
  const askTall = family && trip.hotels.some((h) => h.kid_breakfast_free)
  const pins: Pin[] = [
    ...(trip.venue_lat != null && trip.venue_lng != null ? [{ id: 'venue', label: trip.venue_name || tr('สนามแข่ง'), lat: trip.venue_lat, lng: trip.venue_lng, kind: 'venue' as const }] : []),
    ...trip.hotels.filter((h) => h.lat != null && h.lng != null).map((h) => ({ id: h.id, label: h.name, lat: h.lat!, lng: h.lng!, active: h.id === hotelId })),
  ]

  return (
    <div className="text-base pb-6">
      <LiffPageHeader title={tr('ทริปแข่งต่างประเทศ')} onBack={onBack} language>
        <p className="text-xl font-semibold leading-snug">{trip.name}</p>
        <p className="flex flex-wrap items-center gap-x-2"><CountryLabel code={trip.country_code} city={trip.city} /><span>· {thaiDateLabel(trip.date_start)}{trip.date_end && trip.date_end !== trip.date_start ? ` – ${thaiDateLabel(trip.date_end)}` : ''}</span></p>
        {trip.levels.length > 0 && <div className="flex flex-wrap gap-2">{trip.levels.map((l) => <LevelBadge key={l} level={l} />)}</div>}
      </LiffPageHeader>

      <div className="bg-white px-4 py-4 space-y-2 empty:hidden">
        {data.asAdmin ? (
          <p className="rounded-lg bg-blue-50 p-3 text-blue-800">{tr('แอดมินกำลังแก้ข้อมูลแทนผู้ปกครอง ({0}) · บันทึกได้แม้เลยกำหนดหรือยืนยันแล้ว', data.family.name)}</p>
        ) : data.approved ? null : locked ? (
          <p className="flex items-center gap-2 rounded-lg bg-gray-100 p-3 text-gray-700"><Lock className="h-5 w-5 shrink-0" />{tr('ปิดรับการแก้ไขแล้ว ({0}) ติดต่อแอดมินหากต้องการเปลี่ยนแปลง', thaiDateTimeLabel(trip.deadline))}</p>
        ) : (
          <p className="rounded-lg bg-amber-50 p-3 text-amber-800">{trn('แก้ไขข้อมูลได้ถึง {0} หลังจากนั้นทีมงานจะสรุปส่งผู้จัดงาน', <b>{thaiDateTimeLabel(trip.deadline)}</b>)}</p>
        )}
        {trip.currency !== 'THB' && <p className="text-gray-600">{trn('ราคาจากผู้จัดเป็น {0} คิดเป็นบาทที่ {1}', trip.currency, <b className="num">{tr('1 {0} = {1} บาท', trip.currency, trip.fx_rate)}</b>)}</p>}
        {registered && (data.approved
          ? <Pill tone="green">{tr('ทีมงานยืนยันแล้ว · ชำระเงินได้')}</Pill>
          : <Pill tone="blue">{tr('ส่งฟอร์มแล้ว · รอทีมงานสรุปยอด')}</Pill>)}
      </div>

      <Tabs value={view} onValueChange={(v) => setView(v as any)}>
        <div ref={topRef} />
        <TabsList variant="line" className="liff-tabs">
          {/* approved → payment is what they came back for: first tab (owner 2026-12-10) */}
          {payOpen && <TabsTrigger value="pay"><Wallet />{tr('ชำระเงิน')}</TabsTrigger>}
          {/* sent → their summary comes before trip info (owner 2026-12-27) */}
          {formFirst && formTab}
          <TabsTrigger value="info"><Info />{tr('ข้อมูลทริป')}</TabsTrigger>
          {!formFirst && formTab}
        </TabsList>

        <TabsContent value="info" className="mt-0">
        {trip.info_html && <section className="mt-2 bg-white"><TripInfoFrame html={trip.info_html} /></section>}

        {notices.length > 0 && (
          <section className="mt-2 bg-white px-4 py-5 space-y-2">
            <h2 className="text-lg font-semibold flex items-center gap-2"><Info className="h-5 w-5 text-primary" />{tr('ควรรู้ก่อนกรอก')}</h2>
            <ul className="space-y-1.5">{notices.map((n, i) => <li key={i} className="flex gap-2"><span className="text-primary">•</span><span>{n}</span></li>)}</ul>
          </section>
        )}
          <div className="form-step-nav">
            <Button className="flex-1" size="lg" onClick={() => { setView(payOpen ? 'pay' : 'form'); toTop() }}>
              {payOpen ? tr('ไปชำระเงิน') : registered ? tr('ดู / แก้ไขข้อมูลที่ส่ง') : tr('เริ่มกรอกฟอร์ม')}<ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="form" className="mt-0" onKeyDown={enterNext}>
      {showDone ? (
        <SubmittedCard
          trip={trip}
          reg={reg!}
          kidNames={Object.fromEntries(data.family.students.map((x) => [x.id, x.nickname || x.name]))}
          approved={!!data.approved}
          deadline={trip.deadline}
          canEdit={!locked}
          onEdit={() => { setEditing(true); setStepKey('people'); toTop() }}
          onPay={() => { setView('pay'); toTop() }}
        />
      ) : (<>
      <StepBar steps={steps} current={cur} done={doneSteps} onPick={goStep} />
      <div className="mt-2 space-y-2">
        {cur === 'people' && (<>
        <Section icon={Users} title={tr('ลูกเดินทางแบบไหน')}>
          <RadioGroup value={mode} onValueChange={(v) => { setMode(v as any); if (v === 'family' && adults.length === 0) setAdults([emptyPerson()]); toKids() }} disabled={locked} className="gap-3">
            <ChoiceCard value="coach" active={mode === 'coach'}>
              <span className="block font-semibold">{tr('ฝากลูกไปกับคุณครู')}</span>
              <span className="block text-gray-600">{tr('ผู้ปกครองไม่ได้ไป ทีมงานจัดที่พัก การเดินทาง และดูแลน้อง ๆ ให้')}</span>
            </ChoiceCard>
            <ChoiceCard value="family" active={mode === 'family'}>
              <span className="block font-semibold">{tr('ไปด้วยกันกับครอบครัว')}</span>
              <span className="block text-gray-600">{tr('ผู้ปกครองพาไปเอง เลือกที่พัก การเดินทาง และอาหารเองได้')}</span>
            </ChoiceCard>
          </RadioGroup>
        </Section>

        {mode && (
          <Section icon={Users} title={tr('ผู้เดินทาง')}>
            <div ref={kidsRef} className="space-y-2 scroll-mt-28">
              <Label className="text-base">{tr('นักเรียนที่ไปแข่ง')}</Label>
              <p className="text-gray-600">{tr('ติ๊กเลือกลูกที่จะเดินทางไปแข่ง แล้วกรอกข้อมูลพาสปอร์ตด้านล่าง')}</p>
              {/* checkbox rows, not chips: a lone green chip read as a label, not a choice (owner 2026-12-26) */}
              <div className="pick-list">
                {data.family.students.map((s) => {
                  const on = kidIds.includes(s.id)
                  return (
                    <label key={s.id} className={cn('press-flat pick-row justify-start gap-3', on && 'bg-primary/5', locked && 'opacity-60')}>
                      <Checkbox
                        checked={on}
                        disabled={locked}
                        onCheckedChange={(v) => {
                          if (locked) return
                          if (v) { setKidIds([...kidIds, s.id]); focusPerson(s.id) }
                          else setKidIds(kidIds.filter((id) => id !== s.id))
                        }}
                      />
                      <span className="flex-1 min-w-0">
                        <span className="font-semibold">{s.nickname || s.name}</span>
                        <span className="text-gray-500">{' '}{tr('· ทีม {0}{1}', s.teamNumber, s.teamName ? ` ${s.teamName}` : '')}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>
            {kidIds.map((sid) => {
              const s = data.family.students.find((x) => x.id === sid)
              return (
                <div key={sid} data-person={sid} className="form-part form-part-kid scroll-mt-28">
                  <div className="flex items-start justify-between gap-2">
                    <p className="form-part-title"><Pill tone="blue" size="sm">{tr('นักเรียน')}</Pill>{s?.nickname || s?.name} <span className="font-normal text-gray-500">{tr('· ทีม {0} {1}', s?.teamNumber, s?.teamName)}</span></p>
                    <span className="form-part-no num">{kidIds.indexOf(sid) + 1}</span>
                  </div>
                  <PersonFields value={kidInfo[sid] || emptyPerson()} onChange={(p) => setKidInfo((m) => ({ ...m, [sid]: p }))} disabled={locked} tripEnd={tripEnd} showMissing={showMissing} askTall={askTall} />
                </div>
              )
            })}

            {family && (
              <>
                {adults.map((a, i) => (
                  <div key={`a${i}`} className="form-part form-part-adult">
                    <div className="flex items-center justify-between">
                      <p className="form-part-title"><Pill tone="amber" size="sm">{tr('ผู้ปกครอง')}</Pill></p>
                      <span className="flex items-center gap-1">
                        {adults.length > 1 && !locked && <Button variant="ghost" size="icon" onClick={() => setAdults((xs) => xs.filter((_, k) => k !== i))} aria-label={tr('ลบ')}><Trash2 className="h-5 w-5 text-red-500" /></Button>}
                        <span className="form-part-no num">{kidIds.length + i + 1}</span>
                      </span>
                    </div>
                    <PersonFields value={a} onChange={(p) => setAdults((xs) => xs.map((x, k) => (k === i ? p : x)))} disabled={locked} tripEnd={tripEnd} showMissing={showMissing} askTall={false} />
                  </div>
                ))}
                {children.map((c, i) => (
                  <div key={`c${i}`} className="form-part form-part-child">
                    <div className="flex items-center justify-between">
                      <p className="form-part-title"><Pill tone="violet" size="sm">{tr('ผู้ติดตาม (เด็ก)')}</Pill></p>
                      <span className="flex items-center gap-1">
                        {!locked && <Button variant="ghost" size="icon" onClick={() => setChildren((xs) => xs.filter((_, k) => k !== i))} aria-label={tr('ลบ')}><Trash2 className="h-5 w-5 text-red-500" /></Button>}
                        <span className="form-part-no num">{kidIds.length + adults.length + i + 1}</span>
                      </span>
                    </div>
                    <PersonFields value={c} onChange={(p) => setChildren((xs) => xs.map((x, k) => (k === i ? p : x)))} disabled={locked} tripEnd={tripEnd} showMissing={showMissing} askTall={askTall} />
                  </div>
                ))}
                {!locked && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setAdults((xs) => [...xs, emptyPerson()])}><Plus className="h-5 w-5 mr-1" />{tr('ผู้ใหญ่')}</Button>
                    <Button variant="outline" onClick={() => setChildren((xs) => [...xs, emptyPerson(false)])}><Plus className="h-5 w-5 mr-1" />{tr('ผู้ติดตาม (เด็ก)')}</Button>
                  </div>
                )}
                <p className="rounded-lg bg-blue-50 p-3 text-blue-800">{trn('รวม {0} คน · ผู้ใหญ่ {1} · นักเรียน {2}', <b className="num">{heads.people}</b>, heads.adults, heads.kids)}{heads.children ? tr(' · ผู้ติดตามเด็ก {0}', heads.children) : ''}</p>
              </>
            )}
            <div className="grid gap-3">
              <div className="space-y-1"><Label className="text-base">{tr('ชื่อผู้ติดต่อ')}</Label><Input value={contactName} onChange={(e) => setContactName(e.target.value)} disabled={locked} /></div>
              <div className="space-y-1"><Label className="text-base">{tr('เบอร์โทร')}</Label><Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} inputMode="tel" disabled={locked} /></div>
            </div>
          </Section>
        )}

        {mode === 'coach' && (
          <section className="bg-white px-4 py-5">
            <p className="rounded-lg bg-blue-50 p-4 text-blue-800">{tr('ทีมงานจะจัดห้องพักและการเดินทางให้น้อง ๆ และแจ้งค่าห้องในยอดของครอบครัวภายหลัง (ยอดจะอัปเดตในหน้านี้)')}</p>
          </section>
        )}
        </>)}

        {cur === 'stay' && family && (
          <Section icon={CalendarRange} title={tr('วันเดินทาง')}>
            <div className="space-y-1">
              <Label className="text-base">{tr('วันไป – วันกลับ')}</Label>
              <DateRangePicker value={travel} onChange={(r) => pickTravel(r || {})} disabled={locked} showShortcuts={false} />
              {trip.date_start && <p className="text-gray-500">{tr('ช่วงงาน {0} – {1}', thaiDateLabel(trip.date_start), thaiDateLabel(trip.date_end))}</p>}
            </div>
          </Section>
        )}

        {cur === 'stay' && family && (
          <Section icon={Hotel} title={tr('ที่พัก')}>
            {pins.length > 0 && (
              <div className="map-bleed space-y-1">
                <PinMap pins={pins} lines={hotelId && routes[hotelId] ? [{ id: hotelId, points: routes[hotelId]!.line, label: routeText(routes[hotelId]!) }] : []} tiles={trip.country_code === 'CN' ? 'amap' : 'osm'} onPick={(hid) => !locked && pickHotel(hid)} />
                <p className="text-gray-500">{tr('แตะหมุดเพื่อเลือกโรงแรม · 🏆 = สนามแข่ง')}</p>
              </div>
            )}
            <RadioGroup value={hotelId} onValueChange={pickHotel} disabled={locked} className="gap-3">
              {trip.hotels.map((h) => {
                const from = Math.min(...h.roomTypes.map((r) => r.price_per_night))
                const link = mapLink(trip.country_code, h)
                const route = directionsLink(trip.country_code, h, { lat: trip.venue_lat, lng: trip.venue_lng, name: trip.venue_name || tr('สนามแข่ง') })
                return (
                  <ChoiceCard key={h.id} value={h.id} active={hotelId === h.id}>
                    <span className="flex flex-wrap items-center gap-2">
                      <b>{h.name}</b>
                      {h.stars && <span className="text-amber-500">{h.stars}</span>}
                      {h.badge && <Pill tone="green" size="sm">{h.badge}</Pill>}
                    </span>
                    {routes[h.id] && <span className="block text-gray-700 flex items-center gap-1"><Car className="h-4 w-4 shrink-0 text-blue-600" />{tr('ไปสนามแข่ง {0}', routeText(routes[h.id]!))}</span>}
                    {h.location_note && <span className="block text-gray-700 flex items-center gap-1"><MapPin className="h-4 w-4 shrink-0 text-primary" />{h.location_note}</span>}
                    {h.roomTypes.length > 0 && <span className="block">{trn('เริ่ม {0} / ห้อง / คืน', <b className="num">{priceText(from)}</b>)}</span>}
                    {/* details folded (owner 2026-12-26: three long notes made the list hard to compare) */}
                    {openHotel === h.id && (() => {
                      // "Yaohu Grand Hotel (宜兴窑湖大酒店)" → copy each name separately: local name for local maps, English for Agoda
                      const m = h.name.match(/^(.+?)\s*[(（]([^()（）]+)[)）]\s*$/)
                      return (
                        <span className="mt-2 block space-y-2">
                          {h.note && <span className="block text-gray-600">{h.note}</span>}
                          <span className="flex flex-wrap items-center gap-2">
                            {m ? (
                              <>
                                <CopyButton text={m[2]} label={localNameLabel(trip.country_code)} />
                                <CopyButton text={m[1]} label={tr('คัดลอกชื่ออังกฤษ')} />
                              </>
                            ) : <CopyButton text={h.name} label={tr('คัดลอกชื่อโรงแรม')} />}
                          </span>
                        </span>
                      )
                    })()}
                    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpenHotel(openHotel === h.id ? null : h.id) }} className="inline-flex items-center gap-1 text-primary underline">
                        {openHotel === h.id ? tr('ซ่อนรายละเอียด') : tr('ดูรายละเอียด')}
                      </button>
                      {link && <a href={link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-primary underline">{tr('เปิดแผนที่')}</a>}
                      {route && <a href={route} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-primary underline">{tr('เส้นทางไปสนาม')}</a>}
                    </span>
                  </ChoiceCard>
                )
              })}
              <ChoiceCard value={SELF} active={hotelId === SELF}>
                <span className="block font-semibold">{tr('จองที่พักเอง')}</span>
                <span className="block text-gray-600">{tr('ไม่รวมในยอดนี้')}</span>
              </ChoiceCard>
            </RadioGroup>

            {hotel && (
              <div className="form-part space-y-4">
                <div className="space-y-1">
                  <Label className="text-base">{tr('วันเข้าพัก – วันออก')}</Label>
                  {/* stay follows the travel dates — the picker opens only when the parent wants other nights
                      (owner 2026-12-26: two date pickers in a row looked like the same question twice) */}
                  {editStay || !stay.from || stay.from !== travel.from || stay.to !== travel.to ? (
                    <DateRangePicker value={stay} onChange={(r) => setStay(r || {})} disabled={locked} showShortcuts={false} />
                  ) : (
                    <p className="flex flex-wrap items-center gap-x-3">
                      <span>{tr('ตามวันเดินทาง {0} – {1}', thaiDateLabel(stay.from), thaiDateLabel(stay.to!))}</span>
                      {!locked && <button type="button" onClick={() => setEditStay(true)} className="text-primary underline">{tr('พักไม่ครบทุกคืน? เปลี่ยนวัน')}</button>}
                    </p>
                  )}
                  {nights.length > 0 && <p className="text-gray-600">{tr('{0} คืน · {1}', nights.length, nights.map((d) => thaiWeekdayDateLabel(d)).join(', '))}</p>}
                </div>
                {hotel.roomTypes.length === 0 && (
                  <p className="rounded-lg bg-blue-50 p-3 text-blue-800">{tr('ผู้ปกครองจองห้องเองผ่านลิงก์ของโรงแรม (กด "ดูรายละเอียด" ที่การ์ดโรงแรม) ค่าห้องไม่รวมในยอดนี้ · ระบุวันเข้าพักไว้ให้ทีมงานรู้ว่าพักที่ไหน')}</p>
                )}
                {hotel.roomTypes.length > 0 && <div className="space-y-3">
                  <Label className="text-base flex items-center gap-2"><BedDouble className="h-5 w-5 text-primary" />{tr('เลือกห้อง (ผสมหลายแบบได้)')}</Label>
                  {hotel.roomTypes.map((r) => {
                    const q = roomQty[r.id] || { qty: 0, extra: 0 }
                    const setQ = (patch: Partial<typeof q>) => setRoomQty((m) => ({ ...m, [r.id]: { ...q, ...patch } }))
                    return (
                      <div key={r.id} className={cn('rounded-lg border bg-white p-3 space-y-2', q.qty > 0 ? 'border-primary' : 'border-gray-200')}>
                        <div className="flex items-center justify-between gap-3">
                          <p className="min-w-0 font-semibold">{r.name}</p>
                          <QtyStepper value={q.qty} onChange={(v) => setQ({ qty: v, extra: Math.min(q.extra, v) })} max={10} disabled={locked} />
                        </div>
                        <div className="text-gray-600">
                          <p>{r.capacity ? tr('นอนได้ {0} คน · ', r.capacity) : ''}{r.breakfast_included ? tr('รวมอาหารเช้า {0} คน', r.breakfast_included) : tr('ไม่รวมอาหารเช้า')}</p>
                          <p className="num">{roomPriceText(r, money)}</p>
                        </div>
                        {q.qty > 0 && r.extra_bed_allowed && (
                          <div className="space-y-1 border-t pt-2">
                            <div className="flex items-center justify-between gap-3">
                              <span>{tr('เตียงเสริม')}</span>
                              <QtyStepper value={q.extra} onChange={(v) => setQ({ extra: v })} max={q.qty} disabled={locked} />
                            </div>
                            <p className="text-gray-500">{tr('+{0}% ของค่าห้อง/คืน (ไม่ค่อยคุ้ม)', hotel.extra_bed_pct)}</p>
                          </div>
                        )}
                      </div>
                    )
                  })}
                  {fit.short > 0 && <p className="flex items-center gap-1 text-amber-700"><AlertTriangle className="h-4 w-4" />{tr('เตียงไม่พอ ขาดอีก {0} ที่ (มี {1} · คน {2}) เพิ่มห้องหรือเตียงเสริม — ถ้าเด็กเล็กนอนเตียงเดียวกับผู้ใหญ่ได้ก็ข้ามได้', fit.short, fit.beds, heads.people)}</p>}
                </div>}

                {(hotel.breakfast_price ?? 0) > 0 && roomPicks.length > 0 && (
                  <label className="flex items-start gap-3 rounded-lg bg-white p-3">
                    <Checkbox checked={breakfastExtra} onCheckedChange={(v) => setBreakfastExtra(v === true)} disabled={locked} className="mt-1" />
                    <span>
                      {trn('อาหารเช้าสำหรับคนที่เกินจากห้อง {0} คน', <b className="num">{extraEaters}</b>)}
                      <span className="block text-gray-500">{tr('ห้องรวมให้ {0} คน · ต้องการ {1} คน{2} · {3} / คน / เช้า', included, eaters, hotel.kid_breakfast_free ? tr(' (เด็กต่ำกว่า 1.2 ม. ฟรี)') : '', priceText(hotel.breakfast_price!))}</span>
                    </span>
                  </label>
                )}

                {hotel.dinner_price != null && hotel.dinner_price > 0 && nights.length > 0 && (
                  <div className="space-y-2 rounded-lg bg-white p-3">
                    <Label className="text-base flex items-center gap-2"><Utensils className="h-5 w-5 text-primary" />{tr('อาหารเย็นที่โรงแรม ({0} / คน / มื้อ)', priceText(hotel.dinner_price))}</Label>
                    <ToggleChips options={nights.map((d) => ({ value: d, label: thaiWeekdayDateLabel(d) }))} values={dinnerDates} onChange={setDinnerDates} disabled={locked} />
                    {dinnerDates.length > 0 && (
                      <div className="flex items-center justify-between gap-3">
                        <span>{tr('จำนวนคนทาน')}</span>
                        <QtyStepper value={dinnerQty} onChange={setDinnerQty} min={1} max={heads.people} suffix={tr('คน')} disabled={locked} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </Section>
        )}

        {cur === 'transfer' && family && trip.transfers.length > 0 && (
          <Section icon={Bus} title={tr('การเดินทาง')}>
            {(['arrival', 'departure'] as const).map((dir) => {
              const list = trip.transfers.filter((t) => t.direction === dir)
              const cur = leg[dir]
              const chosen: TripTransfer | undefined = list.find((t) => t.id === cur.id)
              const setLeg1 = (patch: Partial<typeof cur>) => setLeg((l) => ({ ...l, [dir]: { ...l[dir], ...patch } }))
              return (
                <div key={dir} className="space-y-2">
                  <p className="font-semibold">{dir === 'arrival' ? tr('ขาไป') : tr('ขากลับ')}</p>
                  <RadioGroup value={cur.id} onValueChange={(v) => setLeg1({ id: v })} disabled={locked} className="gap-2">
                    {list.map((t) => {
                      const blocked = t.hotel_guests_only && !hotel
                      return (
                        <ChoiceCard key={t.id} value={t.id} active={cur.id === t.id} disabled={blocked}>
                          <span className="flex justify-between gap-2">
                            <b>{t.city}</b>
                            <span className="num shrink-0">{t.price > 0 ? `${priceText(t.price)}${t.price_unit === 'person' ? tr(' /คน') : tr(' /ครอบครัว')}` : <Pill tone="green" size="sm">{tr('ฟรี')}</Pill>}</span>
                          </span>
                          {t.route && <span className="block text-gray-600">{t.route}</span>}
                          {t.schedule_note && <span className="block text-gray-500">{t.schedule_note}</span>}
                          {t.hotel_guests_only && <span className="block text-gray-500">{blocked ? tr('เฉพาะผู้ที่พักโรงแรมของผู้จัด') : tr('สำหรับผู้พักโรงแรมของผู้จัด')}</span>}
                          {t.min_families ? <span className="block text-gray-500">{tr('ขั้นต่ำ {0} {1} (รวมทั้งทีม)', t.min_families, t.price_unit === 'person' ? tr('คน') : tr('ครอบครัว'))}</span> : null}
                        </ChoiceCard>
                      )
                    })}
                    <ChoiceCard value={NONE} active={cur.id === NONE}>{tr('เดินทางเอง')}</ChoiceCard>
                  </RadioGroup>
                  {chosen && (
                    <div className="grid gap-3 rounded-lg bg-blue-50 p-3">
                      <div className="space-y-1">
                        <Label className="text-base">{chosen.ticket_kind === 'train' ? tr('ขบวนรถไฟ') : tr('เที่ยวบิน')}</Label>
                        <Input value={cur.ticket} onChange={(e) => setLeg1({ ticket: e.target.value.toUpperCase() })} placeholder={chosen.ticket_kind === 'train' ? tr('เช่น G7015') : tr('เช่น TG664')} disabled={locked} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-base">{tr('{0} (เวลาท้องถิ่น)', dir === 'arrival' ? tr('วันเวลาที่ถึง') : tr('วันเวลาที่ออก'))}</Label>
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

        {cur === 'items' && mode && trip.items.length > 0 && (
          <Section icon={Utensils} title={tr('อาหารและรายการอื่น')}>
            {trip.items.map((item) => {
              const max = itemUnitCount(item.unit, heads)
              if (max === 0) return null
              if (item.required) {
                return (
                  <div key={item.id} className="form-part">
                    <p className="flex justify-between gap-2"><b>{item.name}</b><Pill tone="gray" size="sm">{tr('บังคับ')}</Pill></p>
                    {item.note && <p className="text-gray-600">{item.note}</p>}
                    <p className="text-gray-600">{priceText(item.price)} {ITEM_UNIT_LABEL[item.unit]} × {max}{item.dates.length ? tr(' × {0} วัน', item.dates.length) : ''}</p>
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
                      <span className="block text-gray-600">{priceText(item.price)} {ITEM_UNIT_LABEL[item.unit]}{item.dates.length ? tr(' / วัน') : ''}</span>
                      {item.note && <span className="block text-gray-500">{item.note}</span>}
                    </span>
                  </label>
                  {v.on && item.dates.length > 0 && <ToggleChips options={item.dates.map((d) => ({ value: d, label: thaiWeekdayDateLabel(d) }))} values={v.dates} onChange={(dates) => setV({ dates })} disabled={locked} />}
                  {v.on && item.unit !== 'family' && max > 1 && (
                    <div className="flex items-center justify-between gap-3">
                      <span>{tr('จำนวน')}</span>
                      <QtyStepper value={Math.min(v.qty, max)} onChange={(qty) => setV({ qty })} min={1} max={max} suffix={tr('คน')} disabled={locked} />
                    </div>
                  )}
                </div>
              )
            })}
          </Section>
        )}

        {cur === 'summary' && mode && (
          <Section icon={Wallet} title={tr('สรุปค่าใช้จ่าย')}>
            <div className="space-y-3">
              {priced.lines.length === 0 && <p className="text-gray-500">{tr('เลือกนักเรียนและตัวเลือกด้านบน')}</p>}
              {priced.lines.map((l) => (
                <div key={l.key} className="flex justify-between gap-3">
                  <span className="min-w-0">{l.label}<span className="block text-gray-500">{l.detail}</span></span>
                  <span className="num shrink-0">{formatBaht(l.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>{tr('รวม')}</span><span className="num">{formatBaht(priced.total)}</span></div>
              {trip.currency !== 'THB' && <p className="text-gray-500">{tr('ราคาต่างประเทศคิดที่ 1 {0} = {1} บาท ปัดขึ้นเป็นบาทเต็ม', trip.currency, trip.fx_rate)}</p>}
            </div>
            <div className="space-y-1">
              <Label className="text-base">{tr('หมายเหตุถึงทีมงาน')}</Label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={tr('เช่น ขอห้องติดกับอีกครอบครัว')} disabled={locked} />
            </div>
            {termLines.length > 0 && (
              <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-amber-900">
                <p className="font-semibold">{tr('เงื่อนไขการยกเลิกและคืนเงิน')}</p>
                <ul className="space-y-1">{termLines.map((t, i) => <li key={i} className="flex gap-2"><span>•</span><span>{t}</span></li>)}</ul>
                <label className="flex items-center gap-3 pt-1">
                  <Checkbox checked={terms} onCheckedChange={(v) => setTerms(v === true)} disabled={locked} />
                  <b>{tr('รับทราบเงื่อนไข')}</b>
                </label>
              </div>
            )}
            {/* the send button lives in the sticky step bar next to ย้อนกลับ (owner 2026-12-26) */}
            {!locked && registered && <Button variant="ghost" className="w-full text-red-600" onClick={cancel}>{tr('ยกเลิกการเดินทาง')}</Button>}
          </Section>
        )}

        {/* step navigation — the summary step has the send button instead of ถัดไป */}
        <div className="form-step-nav">
          {stepIdx > 0 && <Button variant="outline" size="lg" onClick={() => goStep(steps[stepIdx - 1].key)}><ChevronLeft className="h-5 w-5" />{tr('ย้อนกลับ')}</Button>}
          {cur !== 'summary' && <Button size="lg" className={cn('flex-1', blockedNext && 'form-step-next-blocked')} disabled={blockedNext} onClick={next}>{tr('ถัดไป · {0}', steps[stepIdx + 1]?.label)}<ChevronRight className="h-5 w-5" /></Button>}
          {cur === 'summary' && !locked && (
            <Button size="lg" className={cn('flex-1', !!stepError('summary') && 'form-step-next-blocked')} onClick={save} disabled={saving || !!stepError('summary')}>
              <Check className="h-5 w-5" />{saving ? tr('กำลังบันทึก…') : registered ? tr('บันทึกการแก้ไข') : tr('ส่งฟอร์ม')}
            </Button>
          )}
        </div>
      </div>
      </>)}
        </TabsContent>

        {payOpen && data.balance && (
          <TabsContent value="pay" className="mt-0">
            <PaymentSection reg={reg!} balance={data.balance} payTo={data.payTo} call={call} onDone={fill} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}

// ---- ส่งฟอร์มแล้ว ------------------------------------------------------------

/** form tab after sending: status + everything they sent (read-only, owner 2026-12-10) + แก้ไข while allowed */
function SubmittedCard({ trip, reg, kidNames, approved, deadline, canEdit, onEdit, onPay }: {
  trip: TripConfig; reg: TripRegistration; kidNames: Record<string, string>
  approved: boolean; deadline: string | null; canEdit: boolean; onEdit: () => void; onPay: () => void
}) {
  return (
    <div className="space-y-2">
      <section className="bg-white px-4 py-6">
        <div className="done-card">
          <span className="done-card-icon"><CircleCheck /></span>
          <h2 className="text-xl font-semibold">{tr('กรอกฟอร์มเรียบร้อยแล้ว')}</h2>
          <p className="text-gray-600">{tr('ส่งล่าสุด {0}', thaiDateTimeLabel(reg.updated_at))}</p>
          {approved ? (
            <p className="rounded-lg bg-green-50 p-3 text-green-800">{tr('ทีมงานยืนยันรายการแล้ว ยอดที่ต้องชำระอยู่ในแท็บ "ชำระเงิน" · ต้องการเปลี่ยนแปลงกรุณาติดต่อแอดมิน')}</p>
          ) : (
            <p className="rounded-lg bg-blue-50 p-3 text-blue-800">{tr('รอทีมงานตรวจกับผู้จัดงานแล้วสรุปยอดให้อีกครั้ง เมื่อเรียบร้อยจะแจ้งทาง LINE และเปิดให้ชำระเงินในลิงก์นี้')}</p>
          )}
          {!approved && canEdit && deadline && <p className="text-gray-600">{trn('แก้ไขได้ถึง {0}', <b>{thaiDateTimeLabel(deadline)}</b>)}</p>}
        </div>
        <div className="mt-4 space-y-2">
          {approved && <Button className="w-full" size="lg" onClick={onPay}><Wallet className="h-5 w-5 mr-1" />{tr('ไปชำระเงิน')}</Button>}
          {canEdit && <Button className="w-full" size="lg" variant="outline" onClick={onEdit}><Pencil className="h-5 w-5 mr-1" />{tr('แก้ไขข้อมูล')}</Button>}
        </div>
      </section>
      <TripAnswer trip={trip} reg={reg} kidNames={kidNames} />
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

  useEffect(() => { setAmount(balance.due > 0 ? balance.due : null) }, [balance.due])

  const pick = async (f: File | undefined) => {
    if (!f) return
    try {
      const blob = await resizeImageToJpeg(f, 1280, 0.85)
      setSlip({ file: blob, url: URL.createObjectURL(blob) })
    } catch (e: any) {
      toast.error(said(e?.message) || tr('อ่านรูปไม่ได้'))
    }
  }

  const send = async () => {
    if (!slip) return toast.error(tr('กรุณาแนบรูปสลิป'))
    if (!amount || amount <= 0) return toast.error(tr('กรุณากรอกยอดที่โอน'))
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
      toast.success(tr('แจ้งโอนแล้ว รอทีมงานตรวจสอบ'))
    } catch (e: any) {
      toast.error(said(e?.message) || tr('แจ้งโอนไม่สำเร็จ'))
    } finally {
      setSending(false)
    }
  }

  const tone = balance.state === 'paid' ? 'bg-green-50 text-green-800' : balance.state === 'refund' ? 'bg-violet-50 text-violet-800' : balance.state === 'pending' ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-800'

  return (
    <section id="trip-payment" className="bg-white px-4 py-5 space-y-4">
      <h2 className="text-lg font-semibold flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" />{tr('ชำระเงิน')}</h2>
      <div className={cn('rounded-lg p-4 space-y-1', tone)}>
        <p className="font-semibold">{TRIP_PAY_STATE_LABEL[balance.state]}</p>
        <p>{trn('ยอดรวม {0} · ยืนยันแล้ว {1}', <b className="num">{formatBaht(reg.total_amount)}</b>, <b className="num">{formatBaht(balance.paid)}</b>)}{balance.pending > 0 && <>{' '}{trn('· รอตรวจ {0}', <b className="num">{formatBaht(balance.pending)}</b>)}</>}</p>
        {balance.due > 0 && <p className="text-lg">{trn('ต้องโอนอีก {0}', <b className="num">{formatBaht(balance.due)}</b>)}</p>}
        {balance.due < 0 && <p className="text-lg">{trn('ทีมงานจะโอนคืน {0}', <b className="num">{formatBaht(-balance.due)}</b>)}</p>}
      </div>

      {balance.due > 0 && (
        <>
          {/* ข้อ 1) where to transfer: bank logo, copy the number and the amount */}
          <div className="space-y-2">
            <p className="font-semibold">{tr('1. โอนเข้าบัญชี{0}', payTo?.branchName ? tr('สาขา{0}', payTo.branchName) : '')}</p>
            {payTo?.accounts.length ? payTo.accounts.map((acc) => (
              <div key={acc.accountNumber} className="pay-account">
                <div className="flex items-center gap-3">
                  <BankLogo name={acc.bankName} size="lg" />
                  <div className="min-w-0">
                    <p className="font-semibold">{tr('ธนาคาร{0}', said(acc.bankName.replace(/^ธนาคาร/, '')))}</p>
                    <p className="text-gray-600">{acc.accountName}</p>
                  </div>
                </div>
                <div className="pay-copy-row">
                  <span><span className="block text-sm text-gray-500">{tr('เลขที่บัญชี')}</span><span className="num text-xl font-semibold">{acc.accountNumber}</span></span>
                  <CopyButton text={acc.accountNumber.replace(/[-\s]/g, '')} label={tr('คัดลอก')} />
                </div>
                <div className="pay-copy-row">
                  <span><span className="block text-sm text-gray-500">{tr('ยอดที่ต้องโอน')}</span><span className="num text-xl font-semibold text-primary">{formatBaht(balance.due)}</span></span>
                  <CopyButton text={String(balance.due)} label={tr('คัดลอก')} />
                </div>
              </div>
            )) : (
              <p className="rounded-lg bg-amber-50 p-4 text-amber-800">{tr('ยังไม่มีเลขบัญชีสำหรับสาขาของคุณ กรุณาติดต่อแอดมินก่อนโอน')}</p>
            )}
          </div>

          {/* ข้อ 2) slip first — nothing else is asked until there is a slip (owner 2026-12-10) */}
          <div className="space-y-3">
            <p className="font-semibold">{tr('2. แนบสลิปการโอน')}</p>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            {slip ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={slip.url} alt={tr('สลิป')} className="h-32 w-24 rounded-lg object-cover" />
                <Button variant="outline" onClick={() => fileRef.current?.click()}>{tr('เปลี่ยนรูป')}</Button>
              </div>
            ) : (
              <button type="button" className="slip-drop press-flat" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="h-8 w-8" />
                <span className="font-medium">{tr('แตะเพื่อเลือกรูปสลิป')}</span>
                <span className="text-sm text-gray-500">{tr('ภาพหน้าจอจากแอปธนาคาร')}</span>
              </button>
            )}
            {slip && (
              <div className="grid gap-3">
                <div className="space-y-1">
                  <Label className="text-base">{tr('ยอดที่โอน')}</Label>
                  <NumberInput value={amount} onValueChange={setAmount} decimals={2} suffix={tr('฿')} />
                </div>
                <div className="space-y-1">
                  <Label className="text-base">{tr('วันเวลาที่โอน')}</Label>
                  <div className="grid grid-cols-[1fr_8rem] gap-2">
                    <DateRangePicker mode="single" value={date || undefined} onChange={(d) => setDate(d || '')} />
                    <TimePicker value={time} onChange={setTime} />
                  </div>
                </div>
              </div>
            )}
            <Button size="lg" className="w-full" onClick={send} disabled={sending || !slip}>{sending ? tr('กำลังส่ง…') : slip ? tr('แจ้งโอน') : tr('แนบสลิปก่อนแจ้งโอน')}</Button>
          </div>
        </>
      )}

      {reg.payments.length > 0 && (
        <div className="space-y-2">
          <p className="font-semibold">{tr('ประวัติการโอน')}</p>
          <div className="form-rows">
          {reg.payments.map((p) => (
            <div key={p.id} className="form-row">
              <span>
                <span className="num font-medium">{p.kind === 'refund' ? tr('คืนเงิน ') : ''}{formatBaht(p.amount)}</span>
                <span className="block text-gray-500">{p.transferred_at ? thaiNaiveDateTimeLabel(p.transferred_at) : thaiDateTimeLabel(p.created_at)}</span>
              </span>
              {p.kind === 'refund' ? <Pill tone="violet">{tr('คืนแล้ว')}</Pill>
                : p.status === 'confirmed' ? <Pill tone="green">{tr('ยืนยันแล้ว')}</Pill>
                  : p.status === 'rejected' ? <Pill tone="red">{tr('ไม่ผ่าน ติดต่อแอดมิน')}</Pill>
                    : <Pill tone="amber">{tr('รอตรวจ')}</Pill>}
            </div>
          ))}
          </div>
        </div>
      )}
    </section>
  )
}
