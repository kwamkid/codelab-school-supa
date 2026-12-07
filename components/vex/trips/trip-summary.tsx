'use client'

// Admin: totals across all active registrations — headcount, money, and per-option counts
// (each airport transfer vs its minimum, rooms per hotel/room type, meals) to send the organizer.

import { Users, Baby, Wallet, Clock } from 'lucide-react'
import { KpiCard } from '@/components/ui/kpi-card'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Pill } from '@/components/ui/pill'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { formatBaht, formatNumber } from '@/lib/format'
import { tripNights } from '@/lib/vex/trip-pricing'
import type { TripConfig } from '@/lib/vex/trip-types'
import type { AdminRegistration } from './trip-registrations'

export function TripSummary({ trip, registrations }: { trip: TripConfig; registrations: AdminRegistration[] }) {
  const active = registrations.filter((r) => r.status === 'submitted')
  const kids = active.reduce((s, r) => s + r.travelers.filter((t) => t.kind === 'kid').length, 0)
  const adults = active.reduce((s, r) => s + r.travelers.filter((t) => t.kind === 'adult').length, 0)
  const total = active.reduce((s, r) => s + r.total_amount, 0)
  const paid = active.reduce((s, r) => s + r.balance.paid, 0)
  const transferRows = trip.transfers.map((t) => {
    const regs = active.filter((r) => (t.direction === 'arrival' ? r.arrival_transfer_id : r.departure_transfer_id) === t.id)
    return { ...t, families: regs.length, people: regs.reduce((s, r) => s + r.travelers.length, 0) }
  })
  type TransferRow = (typeof transferRows)[number]
  const transferColumns: DataTableColumn<TransferRow>[] = [
    { key: 'direction', label: 'ขา', render: (t) => (t.direction === 'arrival' ? 'ขาไป' : 'ขากลับ') },
    { key: 'city', label: 'เมือง / เส้นทาง', render: (t) => <>{t.city}<div className="text-gray-500">{t.route}</div></> },
    { key: 'families', label: 'ครอบครัว', align: 'right', render: (t) => <span className="num">{t.families}</span> },
    { key: 'people', label: 'คน', align: 'right', render: (t) => <span className="num">{t.people}</span> },
    {
      key: 'min', label: 'ขั้นต่ำ', sortValue: (t) => (t.min_families ? t.families - t.min_families : null),
      render: (t) => (t.min_families
        ? (t.families >= t.min_families ? <Pill tone="green">ถึงขั้นต่ำ ({t.min_families})</Pill> : <Pill tone="red">ขาดอีก {t.min_families - t.families}</Pill>)
        : '—'),
    },
  ]

  // one row per hotel room type + a last row for families who book their own stay
  const hotelRows = [
    ...trip.hotels.flatMap((h) => h.roomTypes.map((rt) => {
      const regs = active.filter((r) => r.room_type_id === rt.id)
      return {
        id: rt.id, hotel: h.name, roomType: rt.name as string | null, families: regs.length,
        rooms: regs.reduce((s, r) => s + (r.rooms || 0), 0) as number | null,
        roomNights: regs.reduce((s, r) => s + (r.rooms || 0) * tripNights(r.check_in ?? null, r.check_out ?? null), 0) as number | null,
      }
    })),
    { id: 'self', hotel: 'จองที่พักเอง', roomType: null, families: active.filter((r) => !r.room_type_id).length, rooms: null, roomNights: null },
  ]
  type HotelRow = (typeof hotelRows)[number]
  const hotelColumns: DataTableColumn<HotelRow>[] = [
    { key: 'hotel', label: 'โรงแรม', render: (r) => (r.id === 'self' ? <span className="text-gray-500">{r.hotel}</span> : r.hotel) },
    { key: 'roomType', label: 'ประเภทห้อง', render: (r) => r.roomType ?? '—' },
    { key: 'families', label: 'ครอบครัว', align: 'right', render: (r) => <span className="num">{r.families}</span> },
    { key: 'rooms', label: 'ห้อง', align: 'right', render: (r) => <span className="num">{r.rooms ?? '—'}</span> },
    { key: 'roomNights', label: 'ห้อง × คืน', align: 'right', render: (r) => <span className="num">{r.roomNights ?? '—'}</span> },
  ]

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

  const mealKids = active.filter((r) => r.want_meals).reduce((s, r) => s + r.travelers.filter((t) => t.kind === 'kid').length, 0)

  return (
    <div className="space-y-6 text-base">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Users} label="ครอบครัวที่ลงทะเบียน" value={formatNumber(active.length)} gradient="indigo" />
        <KpiCard icon={Baby} label="ผู้เดินทาง" value={`${kids + adults} คน`} sub={`เด็ก ${kids} · ผู้ใหญ่ ${adults}`} gradient="blue" />
        <KpiCard icon={Wallet} label="ยอดรวมทั้งหมด" value={formatBaht(total)} sub={`ค่าครูรวม ${formatBaht(kids * trip.coach_fee_per_kid)}`} gradient="emerald" />
        <KpiCard icon={Clock} label="โอนแล้ว" value={formatBaht(paid)} sub={`ค้าง ${formatBaht(Math.max(0, total - paid))}`} gradient="amber" />
      </div>

      <Card>
        <CardHeader><CardTitle>ยอดเงินแยกตามสาขา</CardTitle></CardHeader>
        <CardContent>
          <DataTable storageKey="vex-trip-sum-branches" columns={branchColumns} data={branchRows} getRowId={(r) => r.id} hideFooter emptyMessage="ยังไม่มีผู้ลงทะเบียน" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>รถรับส่งสนามบิน</CardTitle></CardHeader>
        <CardContent>
          <DataTable storageKey="vex-trip-sum-transfers" columns={transferColumns} data={transferRows} getRowId={(r) => r.id} hideFooter emptyMessage="ยังไม่มีรถรับส่ง" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>โรงแรม</CardTitle></CardHeader>
        <CardContent>
          <DataTable storageKey="vex-trip-sum-hotels" columns={hotelColumns} data={hotelRows} getRowId={(r) => r.id} hideFooter />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>อาหารในงาน</CardTitle></CardHeader>
        <CardContent>
          <p>เด็กที่สั่งอาหาร <b className="num">{mealKids}</b> คน × {trip.meal_count} มื้อ = <b className="num">{mealKids * trip.meal_count}</b> ชุด ({formatBaht(mealKids * trip.meal_count * trip.meal_price)})</p>
        </CardContent>
      </Card>
    </div>
  )
}
