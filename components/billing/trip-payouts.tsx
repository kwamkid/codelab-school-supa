'use client'

// Money we send abroad for overseas trips. Same block in two places: a tab of one trip, and /billing/payouts (all trips).

import { useRef, useState } from 'react'
import { FileClock, FileText, HandCoins, Paperclip, Plus, Send, Wallet, X } from 'lucide-react'
import { toast } from 'sonner'
import { CompanyFields, startCompany, type CompanyPick } from '@/components/billing/company-fields'
import { CompanyFilter } from '@/components/billing/company-filter'
import { ReasonDialog, type ReasonRequest } from '@/components/billing/reason-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CurrencyInput } from '@/components/ui/currency-input'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGrid } from '@/components/ui/form-layout'
import { FormSelect } from '@/components/ui/form-select'
import { Input } from '@/components/ui/input'
import { KpiCard } from '@/components/ui/kpi-card'
import { Notice } from '@/components/ui/notice'
import { NumberInput } from '@/components/ui/number-input'
import { Pill } from '@/components/ui/pill'
import { RowAction, RowActions } from '@/components/ui/row-actions'
import { Textarea } from '@/components/ui/textarea'
import { useBranch } from '@/contexts/BranchContext'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useBillingCompany } from '@/hooks/useBillingCompany'
import { cancelPayout, savePayout, uploadPayoutFile } from '@/lib/billing/api'
import { VAT_RATE, COUNTRY_CURRENCY, PAYOUT_CATEGORIES, PAYOUT_METHODS, PAYOUT_STATES, PP36_STATES, pp36Vat } from '@/lib/billing/labels'
import { money, round2 } from '@/lib/billing/totals'
import type { CompanyOptions, Payout, PayoutInput, PayoutTrip, Pp36 } from '@/lib/billing/types'
import type { TripConfig } from '@/lib/vex/trip-types'
import { CURRENCIES, bangkokToday, formatMoney, thaiDateLabel } from '@/lib/format'

const sum = (rows: Payout[], status: Payout['status']) => rows.filter((r) => r.status === status).reduce((s, r) => s + r.totalThb, 0)
const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))

const payoutColumns = (allTrips: boolean, edit: (r: Payout) => void, cancel: (r: Payout) => void): DataTableColumn<Payout>[] => [
  {
    key: 'payee', label: 'ผู้รับเงิน', alwaysVisible: true, grow: true, defaultWidth: 240, sortValue: (r) => r.payee,
    render: (r) => (
      <div className="min-w-0">
        <div className="font-medium text-gray-900">{r.payee}</div>
        <div className="text-gray-500">{[PAYOUT_CATEGORIES[r.category], r.description].filter(Boolean).join(' · ')}</div>
        {r.cancelReason && <div className="text-gray-500">ยกเลิก: {r.cancelReason}</div>}
      </div>
    ),
  },
  ...(allTrips ? [{ key: 'trip', label: 'ทริป', defaultWidth: 200, sortValue: (r) => r.tripName, render: (r) => r.tripName } satisfies DataTableColumn<Payout>] : []),
  { key: 'amount', label: 'ยอดโอน', align: 'right', defaultWidth: 130, sortValue: (r) => r.totalThb, render: (r) => <span className="num">{formatMoney(r.amount, r.currency)}</span> },
  { key: 'rate', label: 'เรต', align: 'right', defaultWidth: 90, sortable: false, render: (r) => <span className="num">{r.fxRate}</span> },
  {
    key: 'total', label: 'รวมเป็นเงินไทย', align: 'right', alwaysVisible: true, defaultWidth: 140, sortValue: (r) => r.totalThb,
    render: (r) => <span className="num font-semibold">{money(r.totalThb)}</span>,
    footer: (rows) => <span className="num">{money(rows.filter((r) => r.status !== 'cancelled').reduce((s, r) => s + r.totalThb, 0))}</span>,
  },
  {
    key: 'date', label: 'วันที่', defaultWidth: 130, sortValue: (r) => r.paidOn ?? r.dueDate,
    render: (r) => r.paidOn ? thaiDateLabel(r.paidOn) : r.dueDate ? <span>ภายใน {thaiDateLabel(r.dueDate)}</span> : <span className="text-gray-400">—</span>,
  },
  { key: 'status', label: 'สถานะ', defaultWidth: 100, sortValue: (r) => r.status, render: (r) => <Pill tone={PAYOUT_STATES[r.status].tone}>{PAYOUT_STATES[r.status].label}</Pill> },
  {
    key: 'pp36', label: 'ภ.พ.36', defaultWidth: 130, sortValue: (r) => r.pp36,
    render: (r) => r.status === 'cancelled' ? <span className="text-gray-400">—</span> : (
      <div>
        <Pill tone={PP36_STATES[r.pp36].tone}>{PP36_STATES[r.pp36].label}</Pill>
        {(r.pp36 === 'needed' || r.pp36 === 'filed') && <div className="num text-gray-500">{money(pp36Vat(r))}</div>}
      </div>
    ),
  },
  {
    key: 'reference', label: 'หลักฐาน', defaultWidth: 160, sortable: false, stopPropagation: true,
    render: (r) => (
      <div className="space-y-1">
        {r.reference && <div className="num">{r.reference}</div>}
        {r.files.map((f) => <FileLink key={f.path} file={f} />)}
        {!r.reference && !r.files.length && <span className="text-gray-400">—</span>}
      </div>
    ),
  },
  {
    key: 'actions', label: '', alwaysVisible: true, stopPropagation: true, sortable: false, defaultWidth: 110,
    render: (r) => r.status === 'cancelled' ? null : (
      <RowActions><RowAction kind="edit" onClick={() => edit(r)} /><RowAction kind="cancel" label="ยกเลิกรายการ" onClick={() => cancel(r)} /></RowActions>
    ),
  },
]

function FileLink({ file }: { file: Payout['files'][number] }) {
  return (
    <a href={file.url ?? undefined} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1 text-blue-600 hover:underline">
      <Paperclip className="h-4 w-4 shrink-0" /><span className="truncate">{file.name}</span>
    </a>
  )
}

export function TripPayouts({ trip, received }: {
  /** inside one trip; left out = every trip */
  trip?: { id: string; vat_mode: TripConfig['vat_mode'] }
  /** confirmed money from families of that trip, in baht */
  received?: number
}) {
  const { selectedBranchId } = useBranch()
  const company = useBillingCompany()
  const [editing, setEditing] = useState<Payout | 'new' | null>(null)
  const [reason, setReason] = useState<ReasonRequest | null>(null)
  const qs = new URLSearchParams()
  if (trip) qs.set('tripId', trip.id)
  else if (selectedBranchId) qs.set('branchId', selectedBranchId)
  const { data, loading, reload } = useAdminJson<{ rows: Payout[]; trips: PayoutTrip[] }>(`/api/admin/billing/payouts?${qs}`)
  const { data: companies } = useAdminJson<CompanyOptions>('/api/admin/billing/companies')

  const rows = (data?.rows ?? []).filter((r) => !!trip || company.inCompany(r))
  const paid = sum(rows, 'paid')
  const planned = sum(rows, 'planned')
  const toFile = rows.filter((r) => r.status === 'paid' && r.pp36 === 'needed')
  const undecided = rows.filter((r) => r.status === 'paid' && r.pp36 === 'undecided')
  // VAT inside the families' money is not ours to spend
  const vat = received != null && trip?.vat_mode !== 'none' ? round2(received - received / (1 + VAT_RATE / 100)) : 0
  const left = (received ?? 0) - vat - paid - planned
  const askCancel = (r: Payout) => setReason({
    title: `ยกเลิกรายการโอนให้ ${r.payee}?`, description: 'รายการยังอยู่ให้ดูย้อนหลัง แต่ไม่ถูกนับในยอด', confirmText: 'ยกเลิกรายการ',
    onConfirm: async (why) => { await cancelPayout(r.id, why); toast.success('ยกเลิกรายการแล้ว'); await reload() },
  })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {received != null && <KpiCard icon={HandCoins} label="รับจากผู้ปกครอง" value={money(received)} sub={vat > 0 ? `VAT ${money(vat)}` : undefined} gradient="emerald" />}
        <KpiCard icon={Send} label="โอนออกแล้ว" value={money(paid)} gradient="blue" />
        <KpiCard icon={FileText} label="รอโอน" value={money(planned)} gradient="amber" />
        {received != null && <KpiCard icon={Wallet} label="เหลือหลังโอนครบ" value={money(left)} sub={vat > 0 ? 'หัก VAT แล้ว' : undefined} gradient={left < 0 ? 'rose' : 'indigo'} />}
      </div>
      {(toFile.length > 0 || undecided.length > 0) && (
        <Notice tone="amber" icon={FileClock} title={toFile.length > 0
          ? <>รอยื่น ภ.พ.36 {toFile.length} รายการ รวม VAT <span className="num">{money(toFile.reduce((s, r) => s + pp36Vat(r), 0))}</span> บาท</>
          : 'มีรายการที่ยังไม่ได้ระบุเรื่อง ภ.พ.36'}>
          {undecided.length > 0 ? `โอนแล้วแต่ยังไม่ได้ระบุว่าต้องยื่นไหม ${undecided.length} รายการ ให้ฝ่ายบัญชีดู` : 'ยื่นภายในวันที่ 7 ของเดือนถัดจากเดือนที่โอน'}
        </Notice>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {trip ? <p className="text-gray-500">เงินที่เราโอนให้ผู้จัด โรงแรม หรือผู้ให้บริการในต่างประเทศ</p> : <CompanyFilter company={company} />}
        <Button onClick={() => setEditing('new')} disabled={!data || !companies}><Plus className="h-5 w-5" /> เพิ่มรายการโอน</Button>
      </div>
      <DataTable
        storageKey={trip ? 'trip-payouts' : 'billing-payouts'}
        columns={payoutColumns(!trip, setEditing, askCancel)}
        data={rows}
        getRowId={(r) => r.id}
        loading={loading && !data}
        refreshing={loading}
        pageSize={50}
        rowClassName={(r) => (r.status === 'cancelled' ? 'opacity-60' : '')}
        emptyIcon={Send}
        emptyMessage="ยังไม่มีรายการโอนเงินต่างประเทศ"
      />
      <Dialog open={!!editing} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {editing && data && companies && (
            <PayoutForm
              row={editing === 'new' ? null : editing} trips={data.trips} tripId={trip?.id} companies={companies}
              start={startCompany(companies, selectedBranchId, company.companyId)}
              onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }}
            />
          )}
        </DialogContent>
      </Dialog>
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
    </div>
  )
}

function PayoutForm({ row, trips, tripId, companies, start, onClose, onSaved }: {
  row: Payout | null
  trips: PayoutTrip[]
  tripId?: string
  companies: CompanyOptions
  start: CompanyPick
  onClose: () => void
  onSaved: () => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  /** the trip's own money settings are the best first guess */
  const moneyOf = (id: string) => {
    const t = trips.find((x) => x.id === id)
    const currency = t && t.currency !== 'THB' ? t.currency : COUNTRY_CURRENCY[t?.country_code ?? ''] ?? 'USD'
    return { currency, fxRate: t?.currency === currency ? t.fx_rate : 0 }
  }
  const [form, setForm] = useState<PayoutInput>(() => {
    if (row) {
      const { id: _id, tripName: _trip, totalThb: _total, cancelReason: _why, status, ...rest } = row
      return { ...rest, status: status === 'paid' ? 'paid' : 'planned' }
    }
    const firstTrip = tripId ?? (trips.length === 1 ? trips[0].id : '')
    return {
      tripId: firstTrip, branchId: start.branchId, category: 'entry_fee', payee: '', payeeBank: '', description: '', ...moneyOf(firstTrip), amount: 0, feeThb: 0,
      status: 'planned', dueDate: null, paidOn: null, method: 'swift', reference: '', files: [], note: '', pp36: 'undecided', pp36FiledOn: null,
    }
  })
  const [pick, setPick] = useState<CompanyPick>(() => row
    ? { companyId: companies.branches.find((b) => b.id === row.branchId)?.companyId ?? '', branchId: row.branchId } : start)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const set = (patch: Partial<PayoutInput>) => setForm((f) => ({ ...f, ...patch }))

  const paid = form.status === 'paid'
  const baht = round2(form.amount * form.fxRate)
  const errors = {
    trip: !form.tripId ? 'เลือกทริป' : undefined,
    payee: !form.payee.trim() ? 'ใส่ชื่อผู้รับเงิน' : undefined,
    amount: !(form.amount > 0) ? 'ใส่ยอดเงิน' : undefined,
    rate: !(form.fxRate > 0) ? 'ใส่เรตแลกเงิน' : undefined,
    paidOn: paid && !form.paidOn ? 'ใส่วันที่โอน' : undefined,
    filedOn: form.pp36 === 'filed' && !form.pp36FiledOn ? 'ใส่วันที่ยื่น ภ.พ.36' : undefined,
  }
  const shown = (e?: string) => (tried ? e : undefined)

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setUploading(true)
    try {
      for (const f of Array.from(files)) {
        const saved = await uploadPayoutFile(f)
        setForm((x) => ({ ...x, files: [...x.files, saved] }))
      }
    } catch (e) { toast.error(e instanceof Error ? e.message : 'อัปโหลดไม่สำเร็จ') } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const submit = async () => {
    if (busy || uploading) return
    setTried(true)
    const first = errors.trip || (!pick.branchId ? 'เลือกบริษัทที่จ่าย' : undefined) || errors.payee || errors.amount || errors.rate || errors.paidOn || errors.filedOn
    if (first) { toast.error(first); return }
    setBusy(true)
    try {
      await savePayout({ ...form, branchId: pick.branchId, id: row?.id, files: form.files.map(({ path, name }) => ({ path, name })) })
      toast.success('บันทึกรายการโอนแล้ว')
      onSaved()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
      setBusy(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{row ? 'แก้ไขรายการโอนเงินต่างประเทศ' : 'เพิ่มรายการโอนเงินต่างประเทศ'}</DialogTitle>
        <DialogDescription className="text-base">บันทึกไว้ในระบบเท่านั้น การโอนจริงทำที่ธนาคารหรือแอปของธนาคาร</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <FieldGrid>
          {!tripId && (
            <Field label="ทริป" required span="full" error={shown(errors.trip)}>
              <FormSelect value={form.tripId} onValueChange={(id) => set({ tripId: id, ...(form.amount ? {} : moneyOf(id)) })} placeholder="เลือกทริป"
                options={trips.map((t) => ({ value: t.id, label: t.name }))} />
            </Field>
          )}
          <CompanyFields options={companies} value={pick} onChange={setPick} label="จ่ายในนามบริษัท" tried={tried} />
          <Field label="ประเภท" required><FormSelect value={form.category} onValueChange={(category) => set({ category })} options={options(PAYOUT_CATEGORIES)} /></Field>
          <Field label="วิธีโอน" required><FormSelect value={form.method} onValueChange={(method) => set({ method })} options={options(PAYOUT_METHODS)} /></Field>
          <Field label="ผู้รับเงิน" required span="full" error={shown(errors.payee)}>
            <Input value={form.payee} onChange={(e) => set({ payee: e.target.value })} maxLength={200} placeholder="ชื่อผู้จัด โรงแรม หรือบริษัท" />
          </Field>
          <Field label="บัญชีปลายทาง" span="full" hint="ธนาคาร เลขบัญชี และ SWIFT code">
            <Textarea value={form.payeeBank} onChange={(e) => set({ payeeBank: e.target.value })} rows={2} maxLength={500} />
          </Field>
          <Field label="ค่าอะไร" span="full"><Input value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} placeholder="เช่น ค่าสมัคร 3 ทีม" /></Field>
        </FieldGrid>
        <FieldGrid cols={2}>
          <Field label="สกุลเงิน" required>
            <FormSelect value={form.currency} onValueChange={(currency) => set({ currency, fxRate: 0 })} options={CURRENCIES.filter((c) => c !== 'THB').map((c) => ({ value: c, label: c }))} />
          </Field>
          <Field label="ยอดโอน" required error={shown(errors.amount)}>
            <CurrencyInput symbol={form.currency} value={form.amount || null} onValueChange={(n) => set({ amount: n ?? 0 })} decimals={2} />
          </Field>
          <Field label="เรตแลกเงิน" required hint={`1 ${form.currency} เท่ากับกี่บาท`} error={shown(errors.rate)}>
            <NumberInput value={form.fxRate || null} onValueChange={(n) => set({ fxRate: n ?? 0 })} decimals={6} min={0} />
          </Field>
          <Field label="ค่าธรรมเนียมธนาคาร"><CurrencyInput value={form.feeThb || null} onValueChange={(n) => set({ feeThb: n ?? 0 })} decimals={2} placeholder="0" /></Field>
        </FieldGrid>
        <div className="flex justify-between gap-4 rounded-lg bg-gray-50 px-4 py-3 font-medium dark:bg-muted">
          <span>รวมเป็นเงินไทย</span><span className="num">{money(baht + form.feeThb)}</span>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <Checkbox checked={paid} onCheckedChange={(v) => set(v === true ? { status: 'paid', paidOn: form.paidOn ?? bangkokToday() } 
            : { status: 'planned', paidOn: null, ...(form.pp36 === 'filed' ? { pp36: 'needed' as const, pp36FiledOn: null } : {}) })} />
          <span>โอนแล้ว</span>
        </label>
        <FieldGrid>
          {paid ? (
            <>
              <Field label="วันที่โอน" required error={shown(errors.paidOn)}>
                <DateRangePicker mode="single" value={form.paidOn ?? undefined} onChange={(d) => set({ paidOn: d ?? null })} maxDate={new Date()} />
              </Field>
              <Field label="เลขอ้างอิงการโอน"><Input value={form.reference} onChange={(e) => set({ reference: e.target.value })} maxLength={100} /></Field>
            </>
          ) : (
            <Field label="ต้องโอนภายใน"><DateRangePicker mode="single" value={form.dueDate ?? undefined} onChange={(d) => set({ dueDate: d ?? null })} placeholder="ไม่กำหนด" /></Field>
          )}
          <Field label="ภ.พ.36" hint={form.pp36 === 'needed' || form.pp36 === 'filed' ? `VAT ที่นำส่ง ${money(pp36Vat(form))} บาท (7% ของยอดโอน)` : 'VAT ของค่าบริการที่ซื้อจากต่างประเทศ'}>
            <FormSelect value={form.pp36} onValueChange={(v) => set({ pp36: v as Pp36, pp36FiledOn: v === 'filed' ? form.pp36FiledOn ?? bangkokToday() : null })}
              options={Object.entries(PP36_STATES).filter(([k]) => paid || k !== 'filed').map(([value, s]) => ({ value, label: s.label }))} />
          </Field>
          {form.pp36 === 'filed' && (
            <Field label="วันที่ยื่น" required error={shown(errors.filedOn)}>
              <DateRangePicker mode="single" value={form.pp36FiledOn ?? undefined} onChange={(d) => set({ pp36FiledOn: d ?? null })} maxDate={new Date()} />
            </Field>
          )}
          <Field label="ใบแจ้งหนี้และหลักฐานการโอน" span="full" hint="รูปหรือ PDF ไม่เกิน 10 MB ต่อไฟล์">
            <div className="space-y-2">
              {form.files.map((f) => (
                <div key={f.path} className="flex items-center justify-between gap-2">
                  <FileLink file={f} />
                  <Button type="button" variant="ghost" size="icon" aria-label={`เอา ${f.name} ออก`} onClick={() => set({ files: form.files.filter((x) => x.path !== f.path) })}><X className="h-4 w-4" /></Button>
                </div>
              ))}
              <input ref={fileInput} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => addFiles(e.target.files)} />
              <Button type="button" variant="outline" disabled={uploading || form.files.length >= 10} onClick={() => fileInput.current?.click()}>
                <Paperclip className="h-4 w-4" /> {uploading ? 'กำลังอัปโหลด...' : 'แนบไฟล์'}
              </Button>
            </div>
          </Field>
          <Field label="หมายเหตุ" span="full"><Input value={form.note} onChange={(e) => set({ note: e.target.value })} maxLength={1000} /></Field>
        </FieldGrid>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>ปิด</Button>
        <Button onClick={submit} disabled={busy || uploading}>{busy ? 'กำลังบันทึก...' : 'บันทึก'}</Button>
      </DialogFooter>
    </>
  )
}
