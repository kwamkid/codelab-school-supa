'use client'

// Admin: totals across all active registrations — headcount, money, and per-option counts
// (each airport transfer vs its minimum, rooms per hotel/room type, meals) to send the organizer.

import { Users, Baby, Wallet, Clock } from 'lucide-react'
import { KpiCard } from '@/components/ui/kpi-card'
import { Section } from '@/components/ui/section';
import { Pill } from '@/components/ui/pill'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { addDaysYmd, formatBaht, formatNumber, thaiWeekdayDateLabel } from '@/lib/format'
import { breakfastEaters, nightDates, tripHeads, tripNights } from '@/lib/vex/trip-pricing'
import type { TripConfig } from '@/lib/vex/trip-types'
import type { AdminRegistration } from './trip-registrations'

export function TripSummary({ trip, registrations }: { trip: TripConfig; registrations: AdminRegistration[] }) {
  const active = registrations.filter((r) => r.status === 'submitted')
  const kids = active.reduce((s, r) => s + r.travelers.filter((t) => t.kind === 'kid').length, 0)
  const adults = active.reduce((s, r) => s + r.travelers.filter((t) => t.kind === 'adult').length, 0)
  const followers = active.reduce((s, r) => s + r.travelers.filter((t) => t.kind === 'child').length, 0)
  const total = active.reduce((s, r) => s + r.total_amount, 0)
  const paid = active.reduce((s, r) => s + r.balance.paid, 0)
  const transferRows = trip.transfers.map((t) => {
    const regs = active.filter((r) => (t.direction === 'arrival' ? r.arrival_transfer_id : r.departure_transfer_id) === t.id)
    const people = regs.reduce((s, r) => s + r.travelers.length, 0)
    return { ...t, families: regs.length, people, count: t.price_unit === 'person' ? people : regs.length }
  })
  type TransferRow = (typeof transferRows)[number]
  const transferColumns: DataTableColumn<TransferRow>[] = [
    { key: 'direction', label: 'ขา', render: (t) => (t.direction === 'arrival' ? 'ขาไป' : 'ขากลับ') },
    { key: 'city', label: 'เมือง / เส้นทาง', render: (t) => <>{t.city}<div className="text-gray-500">{t.route}</div></> },
    { key: 'families', label: 'ครอบครัว', align: 'right', render: (t) => <span className="num">{t.families}</span> },
    { key: 'people', label: 'คน', align: 'right', render: (t) => <span className="num">{t.people}</span> },
    {
      key: 'min', label: 'ขั้นต่ำ', sortValue: (t) => (t.min_families ? t.count - t.min_families : null),
      render: (t) => (t.min_families
        ? (t.count >= t.min_families ? <Pill tone="green">ถึงขั้นต่ำ ({t.min_families})</Pill> : <Pill tone="red">ขาดอีก {t.min_families - t.count} {t.price_unit === 'person' ? 'คน' : 'ครอบครัว'}</Pill>)
        : '—'),
    },
  ]

  // one row per hotel room type + families who book their own stay + kids with the coach
  const live = active.filter((r) => r.parent_accompanies)
  const hotelRows = [
    ...trip.hotels.flatMap((h) => h.roomTypes.map((rt) => {
      const picks = live.filter((r) => r.hotel_id === h.id).flatMap((r) => (r.room_picks || []).filter((p) => p.room_type_id === rt.id).map((p) => ({ p, r })))
      return {
        id: rt.id, hotel: h.name, roomType: rt.name as string | null, families: new Set(picks.map((x) => x.r.id)).size,
        rooms: picks.reduce((s, x) => s + x.p.qty, 0) as number | null,
        beds: picks.reduce((s, x) => s + (x.p.extra_beds || 0), 0) as number | null,
        roomNights: picks.reduce((s, x) => s + x.p.qty * tripNights(x.r.check_in, x.r.check_out), 0) as number | null,
      }
    })),
    { id: 'self', hotel: 'จองที่พักเอง', roomType: null, families: live.filter((r) => !r.hotel_id).length, rooms: null, beds: null, roomNights: null },
    { id: 'coach', hotel: 'ฝากไปกับครู (ทีมงานจัดห้อง)', roomType: null, families: active.length - live.length, rooms: null, beds: null, roomNights: null },
  ]
  type HotelRow = (typeof hotelRows)[number]
  const hotelColumns: DataTableColumn<HotelRow>[] = [
    { key: 'hotel', label: 'ที่พัก', render: (r) => (r.roomType == null ? <span className="text-gray-500">{r.hotel}</span> : r.hotel) },
    { key: 'roomType', label: 'ประเภทห้อง', render: (r) => r.roomType ?? '—' },
    { key: 'families', label: 'ครอบครัว', align: 'right', render: (r) => <span className="num">{r.families}</span> },
    { key: 'rooms', label: 'ห้อง', align: 'right', render: (r) => <span className="num">{r.rooms ?? '—'}</span> },
    { key: 'beds', label: 'เตียงเสริม', align: 'right', render: (r) => <span className="num">{r.beds ?? '—'}</span> },
    { key: 'roomNights', label: 'ห้อง × คืน', align: 'right', render: (r) => <span className="num">{r.roomNights ?? '—'}</span> },
  ]

  // meals & per-day items: one row per (thing, date) with the head-count to order
  const mealMap = new Map<string, { id: string; what: string; date: string | null; people: number }>()
  const addMeal = (what: string, date: string | null, people: number) => {
    if (people <= 0) return
    const k = `${what}|${date}`
    const row = mealMap.get(k) || { id: k, what, date, people: 0 }
    row.people += people
    mealMap.set(k, row)
  }
  for (const r of active) {
    const people = r.travelers.length
    const kidsN = r.travelers.filter((t) => t.kind !== 'adult').length
    const adultsN = r.travelers.filter((t) => t.kind === 'adult').length
    for (const it of trip.items) {
      const max = it.unit === 'family' ? 1 : it.unit === 'kid' ? kidsN : it.unit === 'adult' ? adultsN : people
      if (it.required) {
        if (it.dates.length) it.dates.forEach((d) => addMeal(it.name, d, max))
        else addMeal(it.name, null, max)
        continue
      }
      const pick = (r.item_picks || []).find((p) => p.item_id === it.id)
      if (!pick) continue
      const qty = Math.min(max, pick.qty)
      if (it.dates.length) pick.dates.forEach((d) => addMeal(it.name, d, qty))
      else addMeal(it.name, null, qty)
    }
    const h = r.parent_accompanies && r.hotel_id ? trip.hotels.find((x) => x.id === r.hotel_id) : null
    if (h) {
      for (const d of r.dinner_dates || []) addMeal(`อาหารเย็น · ${h.name}`, d, r.dinner_qty || 0)
      if (r.breakfast_extra !== false && (h.breakfast_price || 0) > 0) {
        const included = (r.room_picks || []).reduce((s, p) => s + p.qty * (h.roomTypes.find((x) => x.id === p.room_type_id)?.breakfast_included || 0), 0)
        const eaters = breakfastEaters(h, tripHeads(r.travelers))
        for (const d of nightDates(r.check_in, r.check_out)) addMeal(`อาหารเช้าเพิ่ม · ${h.name}`, addDaysYmd(d, 1), Math.max(0, eaters - included))
      }
    }
  }
  const mealRows = Array.from(mealMap.values()).sort((a, b) => (a.what === b.what ? String(a.date).localeCompare(String(b.date)) : a.what.localeCompare(b.what)))
  type MealRow = (typeof mealRows)[number]
  const mealColumns: DataTableColumn<MealRow>[] = [
    { key: 'what', label: 'รายการ', render: (r) => r.what },
    { key: 'date', label: 'วันที่', render: (r) => (r.date ? thaiWeekdayDateLabel(r.date) : 'ทั้งทริป') },
    { key: 'people', label: 'จำนวน', align: 'right', render: (r) => <span className="num">{r.people}</span> },
  ]
  const diets = active.flatMap((r) => r.travelers.filter((t) => t.diet).map((t) => ({ id: `${r.id}-${t.passport_number}`, name: t.studentName || t.passport_name, family: r.familyName, diet: t.diet! })))

  // money is per branch: each branch has its own bank account
  const branchRows = Array.from(new Set(active.map((r) => r.branchName || 'ไม่ระบุสาขา'))).sort().map((name) => {
    const regs = active.filter((r) => (r.branchName || 'ไม่ระบุสาขา') === name)
    const t = regs.reduce((s, r) => s + r.total_amount, 0)
    const p = regs.reduce((s, r) => s + r.balance.paid, 0)
    return { id: name, name, families: regs.length, total: t, paid: p, due: t - p }
  })
  type BranchRow = (typeof branchRows)[number]
  const branchColumns: DataTableColumn<BranchRow>[] = [
    { key: 'name', label: 'สาขา', render: (r) => r.name },
    { key: 'families', label: 'ครอบครัว', align: 'right', render: (r) => <span className="num">{r.families}</span> },
    { key: 'total', label: 'ยอดรวม', align: 'right', render: (r) => <span className="num">{formatBaht(r.total)}</span> },
    { key: 'paid', label: 'โอนแล้ว (ยืนยัน)', align: 'right', render: (r) => <span className="num">{formatBaht(r.paid)}</span> },
    { key: 'due', label: 'ค้าง', align: 'right', render: (r) => <span className={`num ${r.due > 0 ? 'text-red-600' : ''}`}>{formatBaht(r.due)}</span> },
  ]


  return (
    <div className="space-y-6 text-base">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Users} label="ครอบครัวที่ลงทะเบียน" value={formatNumber(active.length)} gradient="indigo" />
        <KpiCard icon={Baby} label="ผู้เดินทาง" value={`${kids + adults + followers} คน`} sub={`นักเรียน ${kids} · ผู้ใหญ่ ${adults}${followers ? ` · ผู้ติดตามเด็ก ${followers}` : ''}`} gradient="blue" />
        <KpiCard icon={Wallet} label="ยอดรวมทั้งหมด" value={formatBaht(total)} sub={`ค่าครูรวม ${formatBaht(kids * trip.coach_fee_per_kid)}`} gradient="emerald" />
        <KpiCard icon={Clock} label="โอนแล้ว" value={formatBaht(paid)} sub={`ค้าง ${formatBaht(Math.max(0, total - paid))}`} gradient="amber" />
      </div>

      <Section title="ยอดเงินแยกตามสาขา">
        <DataTable storageKey="vex-trip-sum-branches" columns={branchColumns} data={branchRows} getRowId={(r) => r.id} hideFooter emptyMessage="ยังไม่มีผู้ลงทะเบียน" />
      </Section>

      <Section title="การเดินทาง">
        <DataTable storageKey="vex-trip-sum-transfers" columns={transferColumns} data={transferRows} getRowId={(r) => r.id} hideFooter emptyMessage="ยังไม่มีรถรับส่ง" />
      </Section>

      <Section title="โรงแรม">
        <DataTable storageKey="vex-trip-sum-hotels" columns={hotelColumns} data={hotelRows} getRowId={(r) => r.id} hideFooter />
      </Section>

      <Section title="อาหารและรายการตามวัน" description="จำนวนที่ต้องสั่งกับผู้จัด (อาหารเช้าเพิ่ม = คนที่เกินจากห้อง นับเป็นเช้าหลังคืนที่พัก)">
        <DataTable storageKey="vex-trip-sum-meals" columns={mealColumns} data={mealRows} getRowId={(r) => r.id} hideFooter emptyMessage="ยังไม่มีการสั่ง" />
      </Section>

      {diets.length > 0 && (
        <Section title="อาหารพิเศษ / แพ้อาหาร" count={diets.length}>
          <ul className="space-y-1">{diets.map((d) => <li key={d.id}><b>{d.name}</b> <span className="text-gray-500">({d.family})</span> — {d.diet}</li>)}</ul>
        </Section>
      )}
    </div>
  )
}
