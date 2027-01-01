'use client'

// Admin: who registered for a trip, what they picked, passports, and money.
// Status tabs: ทั้งหมด / ยังไม่โอน / รอตรวจสลิป / โอนครบ / รอคืนเงิน / ยกเลิก.
// Expand a family → travellers + flights + slips (confirm / reject) + record a refund.

import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import Link from 'next/link'
import { Ban, Check, X, Undo2, AlertTriangle, Users, BadgeCheck, HandCoins, Pencil, Printer, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReasonDialog, type ReasonRequest } from '@/components/billing/reason-dialog'
import { ReceivePaymentDialog, paymentSavedToast, type ReceiveTarget } from '@/components/billing/receive-payment-dialog'
import { RefundDialog, refundSavedToast, type RefundTarget } from '@/components/billing/refund-dialog'
import PrintDialogs from '@/components/shared/print-dialogs'
import { useDocumentPrint } from '@/hooks/useDocumentPrint'
import { cancelPayment, cancelledText } from '@/lib/billing/api'
import { Pill, type PillTone } from '@/components/ui/pill'
import { StatusFilterTabs, type StatusFilterTab } from '@/components/ui/status-filter-tabs'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { authFetch } from '@/lib/auth-fetch'
import { formatBaht, thaiDateLabel, thaiDateTimeLabel, thaiNaiveDateTimeLabel } from '@/lib/format'
import { passportTooSoon, tripNights, TRIP_PAY_STATE_LABEL, type tripBalance } from '@/lib/vex/trip-pricing'
import { TripAdminEdit } from './trip-admin-edit'
import type { TripConfig, TripRegistration } from '@/lib/vex/trip-types'

export interface AdminRegistration extends TripRegistration {
  familyName: string
  familyPhone: string | null
  branchName: string | null
  balance: ReturnType<typeof tripBalance>
}

type PayState = AdminRegistration['balance']['state']
const STATE_TONE: Record<PayState, PillTone> = { unpaid: 'red', partial: 'orange', pending: 'amber', paid: 'green', refund: 'violet' }

export function useTripLookups(trip: TripConfig) {
  return useMemo(() => {
    const room = new Map<string, { hotel: string; name: string }>()
    for (const h of trip.hotels) for (const r of h.roomTypes) room.set(r.id, { hotel: h.name, name: r.name })
    const hotel = new Map(trip.hotels.map((h) => [h.id, h]))
    const transfer = new Map(trip.transfers.map((t) => [t.id, t]))
    const item = new Map(trip.items.map((i) => [i.id, i]))
    return { room, hotel, transfer, item }
  }, [trip])
}

export function TripRegistrations({ trip, registrations, onChanged }: { trip: TripConfig; registrations: AdminRegistration[]; onChanged: () => void }) {
  const confirm = useConfirm()
  const { room, hotel, transfer } = useTripLookups(trip)
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState<string | null>(null)
  const [target, setTarget] = useState<ReceiveTarget | null>(null)
  const [reason, setReason] = useState<ReasonRequest | null>(null)
  const print = useDocumentPrint()
  const [refund, setRefund] = useState<RefundTarget | null>(null)
  const [busy, setBusy] = useState(false)

  const real = registrations.filter((r) => !r.is_test)
  const test = registrations.filter((r) => r.is_test)
  const active = real.filter((r) => r.status === 'submitted')
  // payment opens only after staff approve (owner 2026-12-10) → money tabs count approved families only
  const approved = active.filter((r) => !!r.approved_at)
  const count = (s: PayState) => approved.filter((r) => r.balance.state === s).length
  const tabs: StatusFilterTab[] = [
    { value: 'all', label: 'ทั้งหมด', count: active.length, activeBg: 'bg-gray-800', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-600', inactiveCount: 'text-gray-900', always: true },
    { value: 'review', label: 'รอตรวจ/อนุมัติ', count: active.length - approved.length, activeBg: 'bg-blue-600', inactiveBg: 'bg-blue-50', inactiveLabel: 'text-blue-700', inactiveCount: 'text-blue-700' },
    { value: 'unpaid', label: 'ยังไม่โอน', count: count('unpaid') + count('partial'), activeBg: 'bg-red-600', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-700', inactiveCount: 'text-red-700' },
    { value: 'pending', label: 'รอตรวจสลิป', count: count('pending') + approved.filter((r) => r.balance.state === 'partial' && r.balance.pending > 0).length, activeBg: 'bg-amber-500', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-700', inactiveCount: 'text-amber-700' },
    { value: 'paid', label: 'โอนครบ', count: count('paid'), activeBg: 'bg-green-600', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-700', inactiveCount: 'text-green-700' },
    { value: 'refund', label: 'รอคืนเงิน', count: count('refund'), activeBg: 'bg-violet-600', inactiveBg: 'bg-violet-50', inactiveLabel: 'text-violet-700', inactiveCount: 'text-violet-700' },
    { value: 'cancelled', label: 'ยกเลิก', count: real.length - active.length, activeBg: 'bg-gray-500', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-500', inactiveCount: 'text-gray-600', separatorBefore: true },
    ...(test.length ? [{ value: 'test', label: 'ข้อมูลทดสอบ', count: test.length, activeBg: 'bg-amber-600', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-800', inactiveCount: 'text-amber-800' }] : []),
  ]

  const rows = (filter === 'test' ? test : real).filter((r) => {
    if (filter === 'test') return true
    if (filter === 'cancelled') return r.status === 'cancelled'
    if (r.status !== 'submitted') return false
    if (filter === 'all') return true
    if (filter === 'review') return !r.approved_at
    if (!r.approved_at) return false
    if (filter === 'unpaid') return r.balance.state === 'unpaid' || r.balance.state === 'partial'
    if (filter === 'pending') return r.balance.pending > 0
    return r.balance.state === filter
  })

  const askRefund = (r: AdminRegistration, close: RefundTarget['close']) => setRefund({
    source: 'trip', id: r.id, branchId: r.branch_id || '', title: `${r.familyName} · ${trip.name}`, held: r.balance.paid,
    amount: r.balance.due < 0 ? Math.min(-r.balance.due, r.balance.paid) : undefined,
    closeText: close === 'always' ? 'ยกเลิกทริปของครอบครัวนี้' : r.status === 'cancelled' ? 'จบเรื่องเงิน ไม่ต้องคืนเพิ่ม' : 'ยกเลิกทริปของครอบครัวนี้ด้วย', close,
  })

  const call = async (method: 'PATCH', body: any, ok: string) => {
    setBusy(true)
    try {
      const res = await authFetch(`/api/admin/vex/trips/${trip.id}/payments`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      if (json.document?.id && body.status === 'confirmed') paymentSavedToast(json, print.printPapers)
      else toast.success(ok)
      onChanged()
    } catch (e: any) {
      toast.error(e?.message || 'ไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }

  const setApproved = async (r: AdminRegistration, approve: boolean) => {
    if (!approve && !(await confirm({ title: 'ยกเลิกการอนุมัติ?', description: 'แท็บชำระเงินของผู้ปกครองจะถูกซ่อน และผู้ปกครองกลับมาแก้ฟอร์มได้อีก (ถ้ายังไม่เลยกำหนด)' }))) return
    setBusy(true)
    try {
      const res = await authFetch(`/api/admin/vex/trips/${trip.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ registrationId: r.id, approve }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success(approve ? (r.is_test ? 'อนุมัติแล้ว (ข้อมูลทดสอบ ไม่ส่ง LINE)' : 'อนุมัติแล้ว · ส่ง LINE แจ้งผู้ปกครองให้ชำระเงิน') : 'ยกเลิกการอนุมัติแล้ว')
      onChanged()
    } catch (e: any) {
      toast.error(e?.message || 'ไม่สำเร็จ')
    } finally {
      setBusy(false)
    }
  }

  type Traveler = AdminRegistration['travelers'][number]
  const passportColumns: DataTableColumn<Traveler>[] = [
    { key: 'name', label: 'ชื่อตามพาสปอร์ต', alwaysVisible: true, sortValue: (t) => t.passport_name, render: (t) => <>{t.passport_name}<div className="text-gray-500">{t.kind === 'kid' ? `นักเรียน · ${t.studentName || ''}${t.teamNumber ? ` · ทีม ${t.teamNumber}` : ''}` : t.kind === 'child' ? 'ผู้ติดตามเด็ก' : 'ผู้ใหญ่'}{t.kind !== 'adult' && t.tall === false ? ' · ต่ำกว่า 1.2 ม.' : ''}</div>{t.diet && <div className="text-amber-700">🍽 {t.diet}</div>}{t.room_note && <div className="text-blue-700">🛏 {t.room_note}</div>}</> },
    { key: 'passport_number', label: 'เลขที่', render: (t) => <span className="num">{t.passport_number}</span> },
    {
      key: 'passport_expiry', label: 'หมดอายุ',
      render: (t) => (
        <>
          {thaiDateLabel(t.passport_expiry)}
          {passportTooSoon(t.passport_expiry, trip.date_end || trip.date_start) && (
            <div className="text-red-600 flex items-center gap-1"><AlertTriangle className="h-4 w-4" />เหลือไม่ถึง 6 เดือน</div>
          )}
        </>
      ),
    },
    { key: 'birth_date', label: 'วันเกิด', render: (t) => thaiDateLabel(t.birth_date) },
  ]

  // detail panel under a family (desktop: row under it · phone: under its card)
  const renderDetail = (r: AdminRegistration) => {
    const arr = r.arrival_transfer_id ? transfer.get(r.arrival_transfer_id) : null
    const dep = r.departure_transfer_id ? transfer.get(r.departure_transfer_id) : null
    const ticket = (t: typeof arr) => (t?.ticket_kind === 'train' ? '🚄' : '✈️')
    return (
      <div className="space-y-4">
      {r.status === 'submitted' && (
        <div className={r.approved_at ? 'trip-approve-bar trip-approve-bar-done' : 'trip-approve-bar'}>
          <div className="min-w-0 flex-1">
            {r.approved_at
              ? <><p className="font-semibold">อนุมัติแล้ว · ผู้ปกครองเห็นแท็บชำระเงิน</p><p className="text-gray-600">โดย {r.approved_by_name || '—'} · {thaiDateTimeLabel(r.approved_at)}</p></>
              : <><p className="font-semibold">รอตรวจ · ผู้ปกครองยังไม่เห็นยอดชำระ</p><p className="text-gray-600">เช็คกับผู้จัด ปรับยอดด้านล่างได้ แล้วกดอนุมัติ → ระบบส่ง LINE ให้ผู้ปกครองเข้าลิงก์เดิมไปชำระเงิน</p></>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild><Link href={`/vexteam/trips/${trip.id}/edit/${r.id}`}><Pencil className="h-5 w-5 mr-1" />แก้ข้อมูลแทนผู้ปกครอง</Link></Button>
            {r.approved_at
              ? <Button variant="outline" disabled={busy} onClick={() => setApproved(r, false)}><RotateCcw className="h-5 w-5 mr-1" />ยกเลิกการอนุมัติ</Button>
              : <Button disabled={busy} onClick={() => setApproved(r, true)}><BadgeCheck className="h-5 w-5 mr-1" />อนุมัติ · เปิดให้ชำระเงิน</Button>}
          </div>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h4 className="font-semibold">ผู้เดินทาง</h4>
          <DataTable
            storageKey="vex-trip-passports"
            columns={passportColumns}
            data={r.travelers}
            getRowId={(t) => t.id!}
            hideFooter
            emptyMessage="ยังไม่มีผู้เดินทาง"
          />
          <div className="space-y-1">
            {r.travel_from && <p>📅 เดินทาง {thaiDateLabel(r.travel_from)} – {thaiDateLabel(r.travel_to ?? null)}</p>}
            {arr && <p>{ticket(arr)} ขาไป {r.arrival_flight} · ถึง {thaiNaiveDateTimeLabel(r.arrival_at ?? null)} · {arr.city}</p>}
            {dep && <p>{ticket(dep)} ขากลับ {r.departure_flight} · ออก {thaiNaiveDateTimeLabel(r.departure_at ?? null)} · {dep.city}</p>}
            {r.hotel_id && <p>🏨 {hotel.get(r.hotel_id)?.name} · {thaiDateLabel(r.check_in ?? null)} – {thaiDateLabel(r.check_out ?? null)} ({tripNights(r.check_in, r.check_out)} คืน)</p>}
            {r.note && <p>📝 {r.note}</p>}
            {r.admin_note && <p className="text-blue-700">🔒 {r.admin_note}</p>}
            <p className="text-gray-500">แก้ล่าสุด {thaiDateTimeLabel(r.updated_at)} โดย {r.updated_by_name || '—'}{r.terms_accepted_at ? ` · รับทราบเงื่อนไข ${thaiDateTimeLabel(r.terms_accepted_at)}` : ''}</p>
          </div>
          {(r.price_lines?.length || 0) > 0 && (
            <div className="space-y-1 rounded-lg bg-white p-3">
              {r.price_lines!.map((l) => (
                <div key={l.key} className="flex justify-between gap-3"><span className="min-w-0">{l.label}<span className="block text-gray-500">{l.detail}</span></span><span className="num shrink-0">{formatBaht(l.amount)}</span></div>
              ))}
              <div className="flex justify-between border-t pt-1 font-semibold"><span>รวม</span><span className="num">{formatBaht(r.total_amount)}</span></div>
            </div>
          )}
          {r.status === 'submitted' && <TripAdminEdit key={r.updated_at} tripId={trip.id} reg={r} onSaved={onChanged} />}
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
              ) : p.kind === 'refund'
                ? <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded bg-violet-50"><Undo2 className="h-6 w-6 text-violet-500" /></div>
                : <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded bg-green-50"><HandCoins className="h-6 w-6 text-green-600" /></div>}
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <b className="num">{p.kind === 'refund' ? '−' : ''}{formatBaht(p.amount)}</b>
                  {p.kind === 'refund' ? (p.status === 'rejected' ? <Pill tone="gray">ยกเลิกแล้ว</Pill> : <Pill tone="violet">คืนเงินแล้ว</Pill>)
                    : p.status === 'confirmed' ? <Pill tone="green">ยืนยันแล้ว</Pill>
                      : p.status === 'rejected' ? <Pill tone="red">ไม่ผ่าน</Pill>
                        : <Pill tone="amber">รอตรวจ</Pill>}
                </div>
                <p className="text-gray-500">{p.transferred_at ? `โอน ${thaiNaiveDateTimeLabel(p.transferred_at)} · ` : ''}แจ้ง {thaiDateTimeLabel(p.created_at)} {p.created_by_name ? `โดย ${p.created_by_name}` : ''}</p>
                {p.note && <p className="text-gray-600">{p.note}</p>}
                {p.kind === 'refund' && p.status === 'confirmed' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {p.credit_note_id && (
                      <Button size="sm" variant="outline" onClick={() => print.printCreditNote(p.credit_note_id!)}><Printer className="h-4 w-4" />พิมพ์เอกสารคืนเงิน</Button>
                    )}
                    {r.status === 'submitted' && (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => setReason({
                        title: `ยกเลิกรายการคืนเงิน ${formatBaht(p.amount)}?`, confirmText: 'ยกเลิกรายการคืนเงิน', description: 'ใช้เมื่อลงรายการผิด เอกสารคืนเงินใบนี้จะถูกยกเลิกด้วย',
                        onConfirm: async (why) => { await cancelPayment('trip', p.id, why); toast.success('ยกเลิกรายการคืนเงินแล้ว'); onChanged() },
                      })}><X className="h-4 w-4" />ยกเลิกรายการ</Button>
                    )}
                  </div>
                )}
                {p.kind === 'payment' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {p.status === 'confirmed' && (p.tax_invoice_id || p.receipt_id) && (
                      <Button size="sm" variant="outline" onClick={() => print.printPapers(p.tax_invoice_id ? 'tax-invoice' : 'receipt', [(p.tax_invoice_id || p.receipt_id)!])}>
                    <Printer className="h-4 w-4" />พิมพ์เอกสาร
                  </Button>
                    )}
                    {p.status !== 'confirmed' && (
                      <Button size="sm" disabled={busy} onClick={() => call('PATCH', { paymentId: p.id, status: 'confirmed' }, 'ยืนยันยอดแล้ว')}>
                        <Check className="h-4 w-4 mr-1" />ยืนยัน
                      </Button>
                    )}
                    {p.status !== 'rejected' && (
                      <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                        if (p.status === 'confirmed' && !r.is_test) {
                          setReason({
                            title: `ยกเลิกรับเงิน ${formatBaht(p.amount)}?`, confirmText: 'ยกเลิกรับเงิน',
                            description: 'ยอดนี้จะไม่ถูกนับ เอกสารที่ออกไว้จะถูกยกเลิก หรือออกใบลดหนี้ให้ถ้าออกไว้เดือนก่อน',
                            onConfirm: async (why) => { const d = await cancelPayment('trip', p.id, why); toast.success(cancelledText(d.document)); onChanged() },
                          })
                          return
                        }
                        if (await confirm({ title: 'สลิปนี้ไม่ผ่าน?', description: 'ยอดนี้จะไม่ถูกนับ ผู้ปกครองจะเห็นว่ายังค้างชำระ', destructive: true })) {
                          call('PATCH', { paymentId: p.id, status: 'rejected' }, 'บันทึกว่าไม่ผ่าน')
                        }
                      }}>
                        <X className="h-4 w-4" />{p.status === 'confirmed' && !r.is_test ? 'ยกเลิกรับเงิน' : 'ไม่ผ่าน'}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {r.approved_at && r.status === 'submitted' && !r.is_test && r.balance.due > 0 && r.balance.pending === 0 && (
            <Button disabled={busy} onClick={() => setTarget({
              source: 'trip', id: r.id, branchId: r.branch_id || '', total: r.total_amount, paid: r.balance.paid, title: `${r.familyName} · ${trip.name}`,
            })}>
              <HandCoins className="h-5 w-5" />รับเงิน
            </Button>
          )}
          <div className="flex flex-wrap gap-2">
            {r.balance.paid > 0 && (
              <Button variant={r.balance.due < 0 ? 'default' : 'outline'} disabled={busy} onClick={() => askRefund(r, r.status === 'cancelled' ? 'on' : 'off')}><Undo2 className="h-5 w-5" />คืนเงิน</Button>
            )}
            {r.status === 'submitted' && (
              <Button variant="outline" disabled={busy} onClick={() => askRefund(r, 'always')}><Ban className="h-5 w-5" />ยกเลิกทริป</Button>
            )}
          </div>
        </div>
      </div>
      </div>
    )
  }

  const columns: DataTableColumn<AdminRegistration>[] = [
    {
      key: 'family', label: 'ครอบครัว', alwaysVisible: true, defaultWidth: 170, sortValue: (r) => r.familyName,
      render: (r) => (<><div className="font-medium">{r.familyName}{r.is_test && <Pill tone="amber" size="sm" className="ml-1">ทดสอบ</Pill>}</div><div className="text-gray-500">{r.familyPhone || '—'}</div></>),
    },
    { key: 'branch', label: 'สาขา', defaultWidth: 110, sortValue: (r) => r.branchName, render: (r) => r.branchName || <span className="text-gray-400">—</span> },
    {
      key: 'travelers', label: 'ผู้เดินทาง', defaultWidth: 200, sortValue: (r) => r.travelers.length,
      render: (r) => {
        const kids = r.travelers.filter((t) => t.kind === 'kid')
        const adults = r.travelers.filter((t) => t.kind === 'adult')
        return (<><div>{kids.map((k) => `${k.studentName || k.passport_name}${k.teamNumber ? ` (${k.teamNumber})` : ''}`).join(', ')}</div><div className="text-gray-500">{r.parent_accompanies ? `ไปด้วยกัน · ผู้ใหญ่ ${adults.length}${r.travelers.some((t) => t.kind === 'child') ? ` · ผู้ติดตามเด็ก ${r.travelers.filter((t) => t.kind === 'child').length}` : ''}` : 'ฝากไปกับครู'}</div></>)
      },
    },
    {
      key: 'hotel', label: 'ที่พัก', defaultWidth: 200, sortValue: (r) => (r.hotel_id ? hotel.get(r.hotel_id)?.name : null),
      render: (r) => {
        if (!r.parent_accompanies) return <span className="text-gray-500">ทีมงานจัดให้</span>
        const h = r.hotel_id ? hotel.get(r.hotel_id) : null
        if (!h) return <span className="text-gray-500">จองเอง</span>
        const picks = (r.room_picks || []).map((p) => `${room.get(p.room_type_id)?.name || 'ห้อง'} × ${p.qty}${p.extra_beds ? ` +เตียง ${p.extra_beds}` : ''}`).join(', ')
        return (<><div>{h.name}</div><div className="text-gray-500">{picks} · {tripNights(r.check_in, r.check_out)} คืน</div></>)
      },
    },
    {
      key: 'transfer', label: 'รถ ไป / กลับ', defaultWidth: 140, sortable: false,
      render: (r) => (<><div>{(r.arrival_transfer_id && transfer.get(r.arrival_transfer_id)?.city) || '—'}</div><div className="text-gray-500">{(r.departure_transfer_id && transfer.get(r.departure_transfer_id)?.city) || '—'}</div></>),
    },
    { key: 'total', label: 'ยอดรวม', align: 'right', defaultWidth: 110, sortValue: (r) => r.total_amount, render: (r) => <span className="num">{formatBaht(r.total_amount)}</span> },
    { key: 'paid', label: 'โอนแล้ว', align: 'right', defaultWidth: 110, sortValue: (r) => r.balance.paid, render: (r) => <span className="num">{formatBaht(r.balance.paid)}</span> },
    {
      key: 'state', label: 'สถานะ', defaultWidth: 150, sortValue: (r) => r.balance.state,
      render: (r) => (
        <>
          {r.status === 'cancelled' ? <Pill tone="gray">ยกเลิก</Pill>
            : !r.approved_at ? <Pill tone="blue">รอตรวจ/อนุมัติ</Pill>
              : <Pill tone={STATE_TONE[r.balance.state]}>{TRIP_PAY_STATE_LABEL[r.balance.state]}</Pill>}
          {r.balance.pending > 0 && r.balance.state !== 'pending' && <Pill tone="amber" className="ml-1">สลิปรอตรวจ</Pill>}
        </>
      ),
    },
  ]
  const toggleOpen = (id: string) => setOpen((cur) => (cur === id ? null : id))

  return (
    <div className="space-y-4 text-base">
      {/* status cards only once someone applied — an empty "ทั้งหมด 0" card under the tabs read as noise */}
      {registrations.length > 0 && <StatusFilterTabs tabs={tabs} value={filter} onChange={setFilter} />}
      <DataTable
        storageKey="vex-trip-registrations"
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        renderExpanded={renderDetail}
        expandedIds={open ? new Set([open]) : new Set<string>()}
        onToggleExpand={toggleOpen}
        onRowClick={(r) => toggleOpen(r.id)}
        emptyIcon={Users}
        emptyMessage="ยังไม่มีรายการ"
        emptyDescription="ส่งลิงก์ฟอร์มเข้าไลน์กรุ๊ป แล้วรายชื่อจะเด้งเข้ามาที่นี่"
      />
      <ReceivePaymentDialog target={target} onClose={() => setTarget(null)} onDone={(r) => { paymentSavedToast(r, print.printPapers); onChanged() }} />
      <RefundDialog target={refund} onClose={() => setRefund(null)} onDone={(d) => { refundSavedToast(d, print.printPapers); onChanged() }} />
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      <PrintDialogs print={print} />
    </div>
  )
}
