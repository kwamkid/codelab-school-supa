'use client'

// ฟอร์มทริปแข่งต่างประเทศในแอปผู้ปกครอง — เปิดจากลิงก์ที่แอดมินส่งในไลน์กรุ๊ป (liff.line.me/<id>/trip/<tripId>)
// เลือกลูกที่ไป + ผู้ปกครองไปด้วยไหม → พาสปอร์ตทุกคน → โรงแรม/รถรับส่ง/อาหาร → ยอดรวม → แจ้งโอน
// แก้ได้จนถึงเดดไลน์ · แจ้งโอนได้ตลอด · ราคาคิดจาก lib/vex/trip-pricing.ts ตัวเดียวกับ server

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { AlertTriangle, Bus, Check, Copy, Hotel, Lock, Plus, Trash2, Upload, Utensils, Users, Wallet } from 'lucide-react'
import { useLiff } from '@/components/liff/liff-provider'
import { LiffPageHeader } from '@/components/liff/page-header'
import { Skeleton, SkeletonRows } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NumberInput } from '@/components/ui/number-input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { TimePicker } from '@/components/ui/time-range-picker'
import { StudentMultiChips } from '@/components/ui/student-badge'
import { Pill } from '@/components/ui/pill'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { TripInfoFrame } from '@/components/vex/trips/trip-info-frame'
import { CountryLabel } from '@/components/ui/country-flag'
import { LevelBadge } from '@/components/vex/level-badge'
import { liffFetch } from '@/lib/line/liff-fetch'
import { resizeImageToJpeg } from '@/lib/utils/image'
import { bangkokToday, formatBaht, thaiDateLabel, thaiDateTimeLabel, thaiNaiveDateTimeLabel } from '@/lib/format'
import { passportTooSoon, priceTrip, TRIP_PAY_STATE_LABEL, type tripBalance } from '@/lib/vex/trip-pricing'
import type { TripConfig, TripRegistration, TripTravelerInput } from '@/lib/vex/trip-types'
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

type Passport = Omit<TripTravelerInput, 'kind' | 'student_id'>
const emptyPassport = (): Passport => ({ passport_name: '', passport_number: '', passport_expiry: '', birth_date: '' })
const NONE = 'none'

function Section({ icon: Icon, title, children, className }: { icon: any; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('bg-white px-4 py-5 space-y-4', className)}>
      <h2 className="text-lg font-semibold flex items-center gap-2"><Icon className="h-5 w-5 text-primary" />{title}</h2>
      {children}
    </section>
  )
}

function PassportFields({ value, onChange, disabled, tripEnd }: { value: Passport; onChange: (p: Passport) => void; disabled: boolean; tripEnd: string | null }) {
  const set = (patch: Partial<Passport>) => onChange({ ...value, ...patch })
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
    </div>
  )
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
  const [kidIds, setKidIds] = useState<string[]>([])
  const [kidPassports, setKidPassports] = useState<Record<string, Passport>>({})
  const [accompany, setAccompany] = useState<'yes' | 'no' | ''>('')
  const [adults, setAdults] = useState<Passport[]>([])
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [roomTypeId, setRoomTypeId] = useState(NONE)
  const [rooms, setRooms] = useState<number | null>(1)
  const [stay, setStay] = useState<{ from?: string; to?: string }>({})
  const [arrivalId, setArrivalId] = useState(NONE)
  const [arrivalFlight, setArrivalFlight] = useState('')
  const [arrivalDate, setArrivalDate] = useState('')
  const [arrivalTime, setArrivalTime] = useState('')
  const [departureId, setDepartureId] = useState(NONE)
  const [departureFlight, setDepartureFlight] = useState('')
  const [departureDate, setDepartureDate] = useState('')
  const [departureTime, setDepartureTime] = useState('')
  const [meals, setMeals] = useState<'yes' | 'no' | ''>('')
  const [note, setNote] = useState('')

  const fill = useCallback((d: TripData) => {
    setData(d)
    const r = d.registration
    const kids = (r?.status === 'submitted' ? r.travelers : []).filter((t) => t.kind === 'kid')
    setKidIds(kids.map((k) => k.student_id!).filter(Boolean))
    const kp: Record<string, Passport> = {}
    for (const s of d.family.students) kp[s.id] = { ...emptyPassport(), birth_date: s.birthdate || '' }
    for (const k of kids) kp[k.student_id!] = { passport_name: k.passport_name, passport_number: k.passport_number, passport_expiry: k.passport_expiry, birth_date: k.birth_date }
    setKidPassports(kp)
    const live = r?.status === 'submitted' ? r : null
    setAccompany(live ? (live.parent_accompanies ? 'yes' : 'no') : '')
    setAdults(live?.travelers.filter((t) => t.kind === 'adult').map((t) => ({ passport_name: t.passport_name, passport_number: t.passport_number, passport_expiry: t.passport_expiry, birth_date: t.birth_date })) || [])
    setContactName(r?.contact_name || d.family.name)
    setContactPhone(r?.contact_phone || d.family.phone)
    setRoomTypeId(live?.room_type_id || NONE)
    setRooms(live?.rooms || 1)
    setStay({ from: live?.check_in || d.trip.date_start || undefined, to: live?.check_out || d.trip.date_end || undefined })
    setArrivalId(live?.arrival_transfer_id || NONE)
    setArrivalFlight(live?.arrival_flight || '')
    setArrivalDate(live?.arrival_at?.slice(0, 10) || d.trip.date_start || '')
    setArrivalTime(live?.arrival_at?.slice(11, 16) || '')
    setDepartureId(live?.departure_transfer_id || NONE)
    setDepartureFlight(live?.departure_flight || '')
    setDepartureDate(live?.departure_at?.slice(0, 10) || d.trip.date_end || '')
    setDepartureTime(live?.departure_at?.slice(11, 16) || '')
    setMeals(live ? (live.want_meals ? 'yes' : 'no') : '')
    setNote(live?.note || '')
  }, [])

  const call = useCallback(async (body: any) => {
    const res = await liffFetch<TripData & { success: boolean }>('/api/liff/trip', { lineUserId: profile?.userId, tripId: id, ...body })
    return res
  }, [profile?.userId, id])

  useEffect(() => {
    if (liffLoading || !profile?.userId) return
    call({ action: 'data' }).then(fill).catch((e) => setError(e?.message || 'โหลดข้อมูลไม่สำเร็จ'))
  }, [liffLoading, profile?.userId, call, fill])

  const trip = data?.trip
  const locked = !data?.editable
  const tripEnd = trip?.date_end || trip?.date_start || null

  const priced = useMemo(() => {
    if (!trip) return { lines: [], total: 0 }
    return priceTrip(
      { coach_fee_per_kid: trip.coach_fee_per_kid, meal_count: trip.meal_count, meal_price: trip.meal_price, roomTypes: trip.hotels.flatMap((h) => h.roomTypes), transfers: trip.transfers },
      {
        kidCount: kidIds.length, want_meals: meals === 'yes',
        room_type_id: roomTypeId === NONE ? null : roomTypeId, rooms: rooms || 0, check_in: stay.from || null, check_out: stay.to || null,
        arrival_transfer_id: arrivalId === NONE ? null : arrivalId, departure_transfer_id: departureId === NONE ? null : departureId,
      }
    )
  }, [trip, kidIds.length, meals, roomTypeId, rooms, stay, arrivalId, departureId])

  const save = async () => {
    if (kidIds.length === 0) return toast.error('กรุณาเลือกนักเรียนที่จะเดินทาง')
    if (!accompany) return toast.error('กรุณาเลือกว่าผู้ปกครองไปด้วยหรือไม่')
    if (trip!.meal_count > 0 && !meals) return toast.error('กรุณาเลือกว่าจะรับอาหารในงานหรือไม่')
    setSaving(true)
    try {
      const travelers: TripTravelerInput[] = [
        ...kidIds.map((sid) => ({ kind: 'kid' as const, student_id: sid, ...kidPassports[sid] })),
        ...(accompany === 'yes' ? adults.map((a) => ({ kind: 'adult' as const, ...a })) : []),
      ]
      const res = await call({
        action: 'save',
        registration: {
          parent_accompanies: accompany === 'yes', contact_name: contactName, contact_phone: contactPhone,
          room_type_id: roomTypeId === NONE ? null : roomTypeId, rooms, check_in: stay.from, check_out: stay.to,
          arrival_transfer_id: arrivalId === NONE ? null : arrivalId, arrival_flight: arrivalFlight, arrival_at: arrivalDate && arrivalTime ? `${arrivalDate}T${arrivalTime}` : null,
          departure_transfer_id: departureId === NONE ? null : departureId, departure_flight: departureFlight, departure_at: departureDate && departureTime ? `${departureDate}T${departureTime}` : null,
          want_meals: meals === 'yes', note, travelers,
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
    if (!(await confirm({ title: 'ยกเลิกการเดินทาง?', description: 'ถ้าโอนเงินไว้แล้ว แอดมินจะติดต่อเรื่องคืนเงิน', destructive: true, confirmText: 'ยกเลิกการเดินทาง' }))) return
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
  const arrivals = trip.transfers.filter((t) => t.direction === 'arrival')
  const departures = trip.transfers.filter((t) => t.direction === 'departure')

  return (
    <div className="text-base">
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
        {registered && <Pill tone="green">ลงทะเบียนแล้ว · แก้ล่าสุด {thaiDateTimeLabel(reg!.updated_at)}</Pill>}
      </div>

      {trip.info_html && (
        <section className="mt-2 bg-white"><TripInfoFrame html={trip.info_html} /></section>
      )}

      <div className="mt-2 space-y-2">
        <Section icon={Users} title="ผู้เดินทาง">
          <div className="space-y-2">
            <Label className="text-base">นักเรียนที่จะไป</Label>
            {data.family.students.length === 0 ? <p className="text-gray-500">ไม่พบนักเรียนในบัญชีนี้</p> : (
              <StudentMultiChips
                options={data.family.students.map((s) => ({ id: s.id, name: `${s.nickname || s.name} · ทีม ${s.teamNumber}` }))}
                values={kidIds}
                onChange={(ids) => !locked && setKidIds(ids)}
                allLabel="ทุกคน"
                size="md"
              />
            )}
          </div>
          {kidIds.map((sid) => {
            const s = data.family.students.find((x) => x.id === sid)
            return (
              <div key={sid} className="rounded-lg bg-gray-50 p-3 space-y-2">
                <p className="font-semibold">พาสปอร์ตของ {s?.nickname || s?.name} <span className="font-normal text-gray-500">· ทีม {s?.teamNumber} {s?.teamName}</span></p>
                <PassportFields value={kidPassports[sid] || emptyPassport()} onChange={(p) => setKidPassports((m) => ({ ...m, [sid]: p }))} disabled={locked} tripEnd={tripEnd} />
              </div>
            )
          })}

          <div className="space-y-2">
            <Label className="text-base">ผู้ปกครองเดินทางไปด้วยไหม</Label>
            <RadioGroup value={accompany} onValueChange={(v) => { setAccompany(v as any); if (v === 'yes' && adults.length === 0) setAdults([emptyPassport()]) }} disabled={locked} className="gap-3">
              <label className="flex items-center gap-3"><RadioGroupItem value="yes" />ไปด้วย</label>
              <label className="flex items-center gap-3"><RadioGroupItem value="no" />ไม่ไป ฝากไปกับคุณครู</label>
            </RadioGroup>
          </div>
          {accompany === 'yes' && (
            <>
              {adults.map((a, i) => (
                <div key={i} className="rounded-lg bg-gray-50 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">พาสปอร์ตผู้ปกครองคนที่ {i + 1}</p>
                    {adults.length > 1 && !locked && (
                      <Button variant="ghost" size="icon" onClick={() => setAdults((xs) => xs.filter((_, k) => k !== i))} aria-label="ลบ"><Trash2 className="h-5 w-5 text-red-500" /></Button>
                    )}
                  </div>
                  <PassportFields value={a} onChange={(p) => setAdults((xs) => xs.map((x, k) => (k === i ? p : x)))} disabled={locked} tripEnd={tripEnd} />
                </div>
              ))}
              {!locked && <Button variant="outline" onClick={() => setAdults((xs) => [...xs, emptyPassport()])}><Plus className="h-5 w-5 mr-1" />เพิ่มผู้ปกครองอีกคน</Button>}
            </>
          )}
          <div className="grid gap-3">
            <div className="space-y-1"><Label className="text-base">ชื่อผู้ติดต่อ</Label><Input value={contactName} onChange={(e) => setContactName(e.target.value)} disabled={locked} /></div>
            <div className="space-y-1"><Label className="text-base">เบอร์โทร</Label><Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} inputMode="tel" disabled={locked} /></div>
          </div>
        </Section>

        <Section icon={Hotel} title="โรงแรม">
          <p className="text-gray-600">ราคาต่อห้องต่อคืน</p>
          <RadioGroup value={roomTypeId} onValueChange={setRoomTypeId} disabled={locked} className="gap-4">
            {trip.hotels.map((h) => (
              <div key={h.id} className="space-y-2">
                <p className="font-semibold">{h.name}</p>
                {h.note && <p className="text-gray-500 -mt-1">{h.note}</p>}
                {h.roomTypes.map((r) => (
                  <label key={r.id} className="flex items-center gap-3 rounded-lg bg-gray-50 p-3">
                    <RadioGroupItem value={r.id} />
                    <span className="flex-1">{r.name}{r.capacity ? ` (พักได้ ${r.capacity} คน)` : ''}</span>
                    <span className="num font-medium">{formatBaht(r.price_per_night)}</span>
                  </label>
                ))}
              </div>
            ))}
            <label className="flex items-center gap-3 rounded-lg bg-gray-50 p-3"><RadioGroupItem value={NONE} />จองที่พักเอง</label>
          </RadioGroup>
          {roomTypeId !== NONE && (
            <div className="grid gap-3">
              <div className="space-y-1">
                <Label className="text-base">วันเข้าพัก – วันออก</Label>
                <DateRangePicker value={stay} onChange={(r) => setStay(r || {})} disabled={locked} />
              </div>
              <div className="space-y-1">
                <Label className="text-base">จำนวนห้อง</Label>
                <NumberInput value={rooms} onValueChange={setRooms} min={1} max={10} suffix="ห้อง" disabled={locked} />
              </div>
            </div>
          )}
        </Section>

        <Section icon={Bus} title="รถรับส่งสนามบิน">
          <p className="text-gray-600">ราคาต่อครอบครัว</p>
          {([['arrival', 'ขาไป — รับจากสนามบิน', arrivals, arrivalId, setArrivalId], ['departure', 'ขากลับ — ส่งสนามบิน', departures, departureId, setDepartureId]] as const).map(([dir, label, list, value, setValue]) => (
            <div key={dir} className="space-y-2">
              <p className="font-semibold">{label}</p>
              <RadioGroup value={value} onValueChange={setValue as any} disabled={locked} className="gap-2">
                {list.map((t) => (
                  <label key={t.id} className="flex items-start gap-3 rounded-lg bg-gray-50 p-3">
                    <RadioGroupItem value={t.id} className="mt-1" />
                    <span className="flex-1">
                      <span className="block">{t.city}</span>
                      {t.route && <span className="block text-gray-500">{t.route}</span>}
                      {t.schedule_note && <span className="block text-gray-500">{t.schedule_note}</span>}
                    </span>
                    <span className="num font-medium">{formatBaht(t.price)}</span>
                  </label>
                ))}
                <label className="flex items-center gap-3 rounded-lg bg-gray-50 p-3"><RadioGroupItem value={NONE} />ไม่ใช้รถ</label>
              </RadioGroup>
              {value !== NONE && (
                <div className="grid gap-3 rounded-lg bg-blue-50 p-3">
                  <div className="space-y-1">
                    <Label className="text-base">เที่ยวบิน</Label>
                    <Input value={dir === 'arrival' ? arrivalFlight : departureFlight} onChange={(e) => (dir === 'arrival' ? setArrivalFlight : setDepartureFlight)(e.target.value.toUpperCase())} placeholder="เช่น TG664" disabled={locked} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-base">{dir === 'arrival' ? 'วันเวลาที่เครื่องถึง (เวลาท้องถิ่น)' : 'วันเวลาที่เครื่องออก (เวลาท้องถิ่น)'}</Label>
                    <div className="grid grid-cols-[1fr_8rem] gap-2">
                      <DateRangePicker mode="single" value={(dir === 'arrival' ? arrivalDate : departureDate) || undefined} onChange={(d) => (dir === 'arrival' ? setArrivalDate : setDepartureDate)(d || '')} disabled={locked} />
                      <TimePicker value={dir === 'arrival' ? arrivalTime : departureTime} onChange={(v: string) => (dir === 'arrival' ? setArrivalTime : setDepartureTime)(v)} disabled={locked} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </Section>

        {trip.meal_count > 0 && (
          <Section icon={Utensils} title="อาหารในงาน">
            <p className="text-gray-600">รวม {trip.meal_count} มื้อตลอดงาน × {formatBaht(trip.meal_price)} ต่อเด็ก 1 คน (ผู้ปกครองทานเอง)</p>
            <RadioGroup value={meals} onValueChange={(v) => setMeals(v as any)} disabled={locked} className="gap-3">
              <label className="flex items-center gap-3"><RadioGroupItem value="yes" />รับอาหาร ({formatBaht(trip.meal_count * trip.meal_price * Math.max(1, kidIds.length))})</label>
              <label className="flex items-center gap-3"><RadioGroupItem value="no" />ไม่รับ</label>
            </RadioGroup>
          </Section>
        )}

        <Section icon={Wallet} title="สรุปค่าใช้จ่าย">
          <div className="space-y-2">
            {priced.lines.length === 0 && <p className="text-gray-500">เลือกนักเรียนและตัวเลือกด้านบน</p>}
            {priced.lines.map((l) => (
              <div key={l.key} className="flex justify-between gap-3">
                <span>{l.label}<span className="block text-gray-500">{l.detail}</span></span>
                <span className="num">{formatBaht(l.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>รวม</span><span className="num">{formatBaht(priced.total)}</span></div>
          </div>
          <div className="space-y-1">
            <Label className="text-base">หมายเหตุถึงทีมงาน</Label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="เช่น แพ้อาหาร ขอห้องติดกับอีกครอบครัว" disabled={locked} />
          </div>
          {!locked && (
            <div className="space-y-2">
              <Button className="w-full" size="lg" onClick={save} disabled={saving}>
                <Check className="h-5 w-5 mr-1" />{saving ? 'กำลังบันทึก…' : registered ? 'บันทึกการแก้ไข' : 'ส่งฟอร์มลงทะเบียน'}
              </Button>
              {registered && <Button variant="ghost" className="w-full text-red-600" onClick={cancel}>ยกเลิกการเดินทาง</Button>}
            </div>
          )}
        </Section>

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
