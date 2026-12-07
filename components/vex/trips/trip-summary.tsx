'use client'

// Admin: totals across all active registrations — headcount, money, and per-option counts
// (each airport transfer vs its minimum, rooms per hotel/room type, meals) to send the organizer.

import { Users, Baby, Wallet, Clock } from 'lucide-react'
import { KpiCard } from '@/components/ui/kpi-card'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Pill } from '@/components/ui/pill'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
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
        <CardHeader><CardTitle>รถรับส่งสนามบิน</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ขา</TableHead>
                <TableHead>เมือง / เส้นทาง</TableHead>
                <TableHead className="text-right">ครอบครัว</TableHead>
                <TableHead className="text-right">คน</TableHead>
                <TableHead>ขั้นต่ำ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {trip.transfers.map((t) => {
                const regs = active.filter((r) => (t.direction === 'arrival' ? r.arrival_transfer_id : r.departure_transfer_id) === t.id)
                const people = regs.reduce((s, r) => s + r.travelers.length, 0)
                const ok = !t.min_families || regs.length >= t.min_families
                return (
                  <TableRow key={t.id}>
                    <TableCell>{t.direction === 'arrival' ? 'ขาไป' : 'ขากลับ'}</TableCell>
                    <TableCell>{t.city}<div className="text-gray-500">{t.route}</div></TableCell>
                    <TableCell className="text-right num">{regs.length}</TableCell>
                    <TableCell className="text-right num">{people}</TableCell>
                    <TableCell>
                      {t.min_families ? (ok ? <Pill tone="green">ถึงขั้นต่ำ ({t.min_families})</Pill> : <Pill tone="red">ขาดอีก {t.min_families - regs.length}</Pill>) : '—'}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>โรงแรม</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>โรงแรม</TableHead>
                <TableHead>ประเภทห้อง</TableHead>
                <TableHead className="text-right">ครอบครัว</TableHead>
                <TableHead className="text-right">ห้อง</TableHead>
                <TableHead className="text-right">ห้อง × คืน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {trip.hotels.flatMap((h) => h.roomTypes.map((rt) => {
                const regs = active.filter((r) => r.room_type_id === rt.id)
                return (
                  <TableRow key={rt.id}>
                    <TableCell>{h.name}</TableCell>
                    <TableCell>{rt.name}</TableCell>
                    <TableCell className="text-right num">{regs.length}</TableCell>
                    <TableCell className="text-right num">{regs.reduce((s, r) => s + (r.rooms || 0), 0)}</TableCell>
                    <TableCell className="text-right num">{regs.reduce((s, r) => s + (r.rooms || 0) * tripNights(r.check_in ?? null, r.check_out ?? null), 0)}</TableCell>
                  </TableRow>
                )
              }))}
              <TableRow>
                <TableCell colSpan={2} className="text-gray-500">จองที่พักเอง</TableCell>
                <TableCell className="text-right num">{active.filter((r) => !r.room_type_id).length}</TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableBody>
          </Table>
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
