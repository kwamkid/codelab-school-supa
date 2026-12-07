'use client'

// Admin: who registered for a trip, what they picked, passports, and money.
// Status tabs: ทั้งหมด / ยังไม่โอน / รอตรวจสลิป / โอนครบ / รอคืนเงิน / ยกเลิก.
// Expand a family → travellers + flights + slips (confirm / reject) + record a refund.

import { Fragment, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Check, ChevronDown, ChevronRight, X, Undo2, AlertTriangle, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Pill, type PillTone } from '@/components/ui/pill'
import { NumberInput } from '@/components/ui/number-input'
import { StatusFilterTabs, type StatusFilterTab } from '@/components/ui/status-filter-tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/ui/empty-state'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { authFetch } from '@/lib/auth-fetch'
import { formatBaht, thaiDateLabel, thaiDateTimeLabel, thaiNaiveDateTimeLabel } from '@/lib/format'
import { passportTooSoon, tripNights, TRIP_PAY_STATE_LABEL, type tripBalance } from '@/lib/vex/trip-pricing'
import type { TripConfig, TripRegistration } from '@/lib/vex/trip-types'

export interface AdminRegistration extends TripRegistration {
  familyName: string
  familyPhone: string | null
  balance: ReturnType<typeof tripBalance>
}

type PayState = AdminRegistration['balance']['state']
const STATE_TONE: Record<PayState, PillTone> = { unpaid: 'red', partial: 'orange', pending: 'amber', paid: 'green', refund: 'violet' }

export function useTripLookups(trip: TripConfig) {
  return useMemo(() => {
    const room = new Map<string, { hotel: string; name: string }>()
    for (const h of trip.hotels) for (const r of h.roomTypes) room.set(r.id, { hotel: h.name, name: r.name })
    const transfer = new Map(trip.transfers.map((t) => [t.id, t]))
    return { room, transfer }
  }, [trip])
}

export function TripRegistrations({ trip, registrations, onChanged }: { trip: TripConfig; registrations: AdminRegistration[]; onChanged: () => void }) {
  const confirm = useConfirm()
  const { room, transfer } = useTripLookups(trip)
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState<string | null>(null)
  const [refund, setRefund] = useState<Record<string, number | null>>({})
  const [busy, setBusy] = useState(false)

  const active = registrations.filter((r) => r.status === 'submitted')
  const count = (s: PayState) => active.filter((r) => r.balance.state === s).length
  const tabs: StatusFilterTab[] = [
    { value: 'all', label: 'ทั้งหมด', count: active.length, activeBg: 'bg-gray-800', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-600', inactiveCount: 'text-gray-900', always: true },
    { value: 'unpaid', label: 'ยังไม่โอน', count: count('unpaid') + count('partial'), activeBg: 'bg-red-600', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-700', inactiveCount: 'text-red-700' },
    { value: 'pending', label: 'รอตรวจสลิป', count: count('pending') + active.filter((r) => r.balance.state === 'partial' && r.balance.pending > 0).length, activeBg: 'bg-amber-500', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-700', inactiveCount: 'text-amber-700' },
    { value: 'paid', label: 'โอนครบ', count: count('paid'), activeBg: 'bg-green-600', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-700', inactiveCount: 'text-green-700' },
    { value: 'refund', label: 'รอคืนเงิน', count: count('refund'), activeBg: 'bg-violet-600', inactiveBg: 'bg-violet-50', inactiveLabel: 'text-violet-700', inactiveCount: 'text-violet-700' },
    { value: 'cancelled', label: 'ยกเลิก', count: registrations.length - active.length, activeBg: 'bg-gray-500', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-500', inactiveCount: 'text-gray-600', separatorBefore: true },
  ]

  const rows = registrations.filter((r) => {
    if (filter === 'cancelled') return r.status === 'cancelled'
    if (r.status !== 'submitted') return false
    if (filter === 'all') return true
    if (filter === 'unpaid') return r.balance.state === 'unpaid' || r.balance.state === 'partial'
    if (filter === 'pending') return r.balance.pending > 0
    return r.balance.state === filter
  })

  const call = async (method: 'PATCH' | 'POST', body: any, ok: string) => {
    setBusy(true)
    try {
      const res = await authFetch(`/api/admin/vex/trips/${trip.id}/payments`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success(ok)
      onChanged()
    } catch (e: any) {
      toast.error(e?.message || 'ไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4 text-base">
      <StatusFilterTabs tabs={tabs} value={filter} onChange={setFilter} />
      {rows.length === 0 ? (
        <EmptyState icon={Users} title="ยังไม่มีรายการ" description="ส่งลิงก์ฟอร์มเข้าไลน์กรุ๊ป แล้วรายชื่อจะเด้งเข้ามาที่นี่" />
      ) : (
        <div className="overflow-x-auto rounded-lg bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>ครอบครัว</TableHead>
                <TableHead>ผู้เดินทาง</TableHead>
                <TableHead>โรงแรม</TableHead>
                <TableHead>รถ ไป / กลับ</TableHead>
                <TableHead>อาหาร</TableHead>
                <TableHead className="text-right">ยอดรวม</TableHead>
                <TableHead className="text-right">โอนแล้ว</TableHead>
                <TableHead>สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const kids = r.travelers.filter((t) => t.kind === 'kid')
                const adults = r.travelers.filter((t) => t.kind === 'adult')
                const rm = r.room_type_id ? room.get(r.room_type_id) : null
                const arr = r.arrival_transfer_id ? transfer.get(r.arrival_transfer_id) : null
                const dep = r.departure_transfer_id ? transfer.get(r.departure_transfer_id) : null
                const isOpen = open === r.id
                return (
                  <Fragment key={r.id}>
                    <TableRow className="cursor-pointer hover:bg-gray-50" onClick={() => setOpen(isOpen ? null : r.id)}>
                      <TableCell>{isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
                      <TableCell>
                        <div className="font-medium">{r.familyName}</div>
                        <div className="text-gray-500">{r.familyPhone || '—'}</div>
                      </TableCell>
                      <TableCell>
                        <div>{kids.map((k) => k.studentName || k.passport_name).join(', ')}</div>
                        <div className="text-gray-500">{r.parent_accompanies ? `ผู้ปกครองไปด้วย ${adults.length} คน` : 'ฝากไปกับครู'}</div>
                      </TableCell>
                      <TableCell>
                        {rm ? (<><div>{rm.hotel}</div><div className="text-gray-500">{rm.name} × {r.rooms} ห้อง · {tripNights(r.check_in ?? null, r.check_out ?? null)} คืน</div></>) : <span className="text-gray-500">จองเอง</span>}
                      </TableCell>
                      <TableCell>
                        <div>{arr ? arr.city : '—'}</div>
                        <div className="text-gray-500">{dep ? dep.city : '—'}</div>
                      </TableCell>
                      <TableCell>{r.want_meals ? <Pill tone="green">เอา</Pill> : <Pill tone="gray">ไม่เอา</Pill>}</TableCell>
                      <TableCell className="text-right num">{formatBaht(r.total_amount)}</TableCell>
                      <TableCell className="text-right num">{formatBaht(r.balance.paid)}</TableCell>
                      <TableCell>
                        {r.status === 'cancelled' ? <Pill tone="gray">ยกเลิก</Pill> : <Pill tone={STATE_TONE[r.balance.state]}>{TRIP_PAY_STATE_LABEL[r.balance.state]}</Pill>}
                        {r.balance.pending > 0 && r.balance.state !== 'pending' && <Pill tone="amber" className="ml-1">สลิปรอตรวจ</Pill>}
                      </TableCell>
                    </TableRow>
                    {isOpen && (
                      <TableRow className="bg-gray-50 hover:bg-gray-50">
                        <TableCell colSpan={9} className="p-4">
                          <div className="grid gap-6 lg:grid-cols-2">
                            <div className="space-y-3">
                              <h4 className="font-semibold">ข้อมูลพาสปอร์ต</h4>
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead>ชื่อตามพาสปอร์ต</TableHead>
                                    <TableHead>เลขที่</TableHead>
                                    <TableHead>หมดอายุ</TableHead>
                                    <TableHead>วันเกิด</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {r.travelers.map((t) => (
                                    <TableRow key={t.id}>
                                      <TableCell>{t.passport_name}<div className="text-gray-500">{t.kind === 'kid' ? `เด็ก · ${t.studentName || ''}` : 'ผู้ปกครอง'}</div></TableCell>
                                      <TableCell className="num">{t.passport_number}</TableCell>
                                      <TableCell>
                                        {thaiDateLabel(t.passport_expiry)}
                                        {passportTooSoon(t.passport_expiry, trip.date_end || trip.date_start) && (
                                          <div className="text-red-600 flex items-center gap-1"><AlertTriangle className="h-4 w-4" />เหลือไม่ถึง 6 เดือน</div>
                                        )}
                                      </TableCell>
                                      <TableCell>{thaiDateLabel(t.birth_date)}</TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                              <div className="space-y-1">
                                {arr && <p>✈️ ขาไป {r.arrival_flight} · ถึง {thaiNaiveDateTimeLabel(r.arrival_at ?? null)} · รถ {arr.city}</p>}
                                {dep && <p>✈️ ขากลับ {r.departure_flight} · ออก {thaiNaiveDateTimeLabel(r.departure_at ?? null)} · รถ {dep.city}</p>}
                                {rm && <p>🏨 เข้าพัก {thaiDateLabel(r.check_in ?? null)} – {thaiDateLabel(r.check_out ?? null)}</p>}
                                {r.note && <p>📝 {r.note}</p>}
                                <p className="text-gray-500">แก้ล่าสุด {thaiDateTimeLabel(r.updated_at)} โดย {r.updated_by_name || '—'}</p>
                              </div>
                            </div>

                            <div className="space-y-3">
                              <h4 className="font-semibold">การโอนเงิน</h4>
                              <p>
                                ยอดรวม <b className="num">{formatBaht(r.total_amount)}</b> · โอนแล้ว <b className="num">{formatBaht(r.balance.paid)}</b>
                                {r.balance.due > 0 && <> · ค้าง <b className="num text-red-600">{formatBaht(r.balance.due)}</b></>}
                                {r.balance.due < 0 && <> · ต้องคืน <b className="num text-violet-700">{formatBaht(-r.balance.due)}</b></>}
                              </p>
                              {r.payments.length === 0 && <p className="text-gray-500">ยังไม่มีการแจ้งโอน</p>}
                              {r.payments.map((p) => (
                                <div key={p.id} className="flex gap-3 rounded-lg bg-white p-3">
                                  {p.slipUrl ? (
                                    <a href={p.slipUrl} target="_blank" rel="noreferrer" className="shrink-0">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={p.slipUrl} alt="สลิป" className="h-24 w-20 rounded object-cover" />
                                    </a>
                                  ) : <div className="h-24 w-20 shrink-0 rounded bg-violet-50 flex items-center justify-center"><Undo2 className="h-6 w-6 text-violet-500" /></div>}
                                  <div className="flex-1 space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <b className="num">{p.kind === 'refund' ? '−' : ''}{formatBaht(p.amount)}</b>
                                      {p.kind === 'refund' ? <Pill tone="violet">คืนเงินแล้ว</Pill>
                                        : p.status === 'confirmed' ? <Pill tone="green">ยืนยันแล้ว</Pill>
                                          : p.status === 'rejected' ? <Pill tone="red">ไม่ผ่าน</Pill>
                                            : <Pill tone="amber">รอตรวจ</Pill>}
                                    </div>
                                    <p className="text-gray-500">{p.transferred_at ? `โอน ${thaiNaiveDateTimeLabel(p.transferred_at)} · ` : ''}แจ้ง {thaiDateTimeLabel(p.created_at)} {p.created_by_name ? `โดย ${p.created_by_name}` : ''}</p>
                                    {p.note && <p className="text-gray-600">{p.note}</p>}
                                    {p.kind === 'payment' && (
                                      <div className="flex gap-2 pt-1">
                                        {p.status !== 'confirmed' && (
                                          <Button size="sm" disabled={busy} onClick={() => call('PATCH', { paymentId: p.id, status: 'confirmed' }, 'ยืนยันยอดแล้ว')}>
                                            <Check className="h-4 w-4 mr-1" />ยืนยัน
                                          </Button>
                                        )}
                                        {p.status !== 'rejected' && (
                                          <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                                            if (await confirm({ title: 'สลิปนี้ไม่ผ่าน?', description: 'ยอดนี้จะไม่ถูกนับ ผู้ปกครองจะเห็นว่ายังค้างชำระ', destructive: true })) {
                                              call('PATCH', { paymentId: p.id, status: 'rejected' }, 'บันทึกว่าไม่ผ่าน')
                                            }
                                          }}>
                                            <X className="h-4 w-4 mr-1" />ไม่ผ่าน
                                          </Button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                              {r.balance.due < 0 && (
                                <div className="flex gap-2 items-center rounded-lg bg-violet-50 p-3">
                                  <NumberInput value={refund[r.id] ?? -r.balance.due} onValueChange={(v) => setRefund((m) => ({ ...m, [r.id]: v }))} suffix="฿" className="w-40" />
                                  <Button disabled={busy} onClick={() => call('POST', { registrationId: r.id, amount: refund[r.id] ?? -r.balance.due }, 'บันทึกการคืนเงินแล้ว')}>
                                    <Undo2 className="h-5 w-5 mr-1" />บันทึกว่าโอนคืนแล้ว
                                  </Button>
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
