'use client'

// The one form of the accounting pages: bill, quotation, and papers that take the money at once (FORM_KINDS).
// One screen: which company → who pays → lines → totals. Same form for new, copy and edit.

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CurrencyInput } from '@/components/ui/currency-input'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { Field, FieldGrid, FormActions, FormSection, FormSheet } from '@/components/ui/form-layout'
import { FormSelect } from '@/components/ui/form-select'
import { Input } from '@/components/ui/input'
import { Notice } from '@/components/ui/notice'
import { NumberInput } from '@/components/ui/number-input'
import { PageHeader } from '@/components/ui/page-header'
import { Textarea } from '@/components/ui/textarea'
import { BillTotalsList } from '@/components/billing/bill-totals-list'
import { CompanyFields, startCompany, type CompanyPick } from '@/components/billing/company-fields'
import { paymentSavedToast } from '@/components/billing/receive-payment-dialog'
import PaymentMethodSelector from '@/components/enrollments/payment/payment-method-selector'
import { useDocumentPrint } from '@/hooks/useDocumentPrint'
import { usePaymentMethods } from '@/hooks/usePaymentMethods'
import { addDaysYmd, bangkokToday } from '@/lib/format'
import { createBill, createPaid, createQuotation, saveContact, updateBill, updateQuotation } from '@/lib/billing/api'
import { FORM_KINDS, PRICE_MODE_LABELS, WHT_OPTIONS } from '@/lib/billing/labels'
import { billTotals, lineTotal, money, round2 } from '@/lib/billing/totals'
import type { BillCustomer, BillInput, BillItem, BillingContact, CompanyOptions, FormKind, PaidKind, PriceMode } from '@/lib/billing/types'

export interface BillFormOptions extends CompanyOptions { contacts: BillingContact[] }

/** the saved paper being edited */
export type FormDoc = BillInput & { id: string; revision: number; number: string | null; paidAmount?: number }

const NEW_CONTACT = 'new'
const EMPTY_CUSTOMER: BillCustomer = { name: '', taxId: '', branchLabel: 'สำนักงานใหญ่', address: '', contactName: '', phone: '', email: '' }
const EMPTY_ITEM: BillItem = { description: '', qty: 1, unit: '', unitPrice: 0 }

interface Line extends BillItem { key: number }

const onlyCustomer = (c: BillCustomer): BillCustomer => ({
  name: c.name, taxId: c.taxId || '', branchLabel: c.branchLabel || '', address: c.address || '', contactName: c.contactName || '', phone: c.phone || '', email: c.email || '',
})

/** VAT choice that fits the company and the kind of paper */
function fitPriceMode(mode: PriceMode, vatCompany: boolean | undefined, kind: FormKind): PriceMode {
  const rule = FORM_KINDS[kind].vat
  if (!vatCompany || rule === 'never') return 'none'
  return rule === 'needed' && mode === 'none' ? 'inclusive' : mode
}

function startValues(kind: FormKind, from: BillInput | null, copy: boolean, options: CompanyOptions, branchId: string | null, companyId: string): BillInput {
  const today = bangkokToday()
  const due = FORM_KINDS[kind].dueLabel ? addDaysYmd(today, 30) : null
  if (from) {
    const { contactId, title, reference, billDate, dueDate, items, priceMode, discountAmount, whtRate, depositAmount, note } = from
    const keep = {
      invoiceCompanyId: from.invoiceCompanyId, branchId: from.branchId, contactId, customer: onlyCustomer(from.customer), title, items, priceMode,
      discountAmount, whtRate, depositAmount, note,
    }
    return copy ? { ...keep, reference: '', billDate: today, dueDate: due } : { ...keep, reference, billDate, dueDate }
  }
  const start = startCompany(options, branchId, companyId)
  const vat = options.companies.find((c) => c.id === start.companyId)?.vat
  return {
    invoiceCompanyId: start.companyId, branchId: start.branchId, contactId: null, customer: EMPTY_CUSTOMER, title: '', reference: '', billDate: today,
    dueDate: due, items: [EMPTY_ITEM], priceMode: fitPriceMode('exclusive', vat, kind), discountAmount: 0, whtRate: 0, depositAmount: 0, note: '',
  }
}

export function BillForm({ kind = 'bill', options: all, doc, issued = false, copyFrom, branchId, companyId = '' }: {
  kind?: FormKind
  options: BillFormOptions
  /** editing this one */
  doc?: FormDoc
  /** has a number: the company can no longer change */
  issued?: boolean
  /** new one with this content */
  copyFrom?: BillInput
  branchId: string | null
  /** company chosen on the lists */
  companyId?: string
}) {
  const k = FORM_KINDS[kind]
  const options = useMemo(() => (k.vat === 'needed' ? { ...all, companies: all.companies.filter((c) => c.vat) } : all), [all, k.vat])
  const print = useDocumentPrint()
  const router = useRouter()
  const nextKey = useRef(0)
  const [form, setForm] = useState<BillInput>(() => startValues(kind, doc ?? copyFrom ?? null, !doc, options, branchId, companyId))
  const [lines, setLines] = useState<Line[]>(() => form.items.map((i) => ({ ...i, key: nextKey.current++ })))
  const [contactKey, setContactKey] = useState(form.contactId ?? NEW_CONTACT)
  const [remember, setRemember] = useState(!doc)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)

  const set = (patch: Partial<BillInput>) => setForm((f) => ({ ...f, ...patch }))
  const setCustomer = (patch: Partial<BillCustomer>) => setForm((f) => ({ ...f, customer: { ...f.customer, ...patch } }))
  const setLine = (key: number, patch: Partial<BillItem>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const pay = usePaymentMethods(form.branchId, true)
  const received = doc?.paidAmount ?? 0
  const paid = received > 0
  const company = options.companies.find((c) => c.id === form.invoiceCompanyId)
  const totals = useMemo(() => billTotals({ ...form, items: lines }), [form, lines])

  const setCompany = (v: CompanyPick) => {
    const next = options.companies.find((c) => c.id === v.companyId)
    // leaving a company without VAT: offer VAT again
    const mode = next?.vat && !company?.vat && form.priceMode === 'none'
      ? options.contacts.find((c) => c.id === form.contactId)?.priceMode ?? 'exclusive' : form.priceMode
    set({ invoiceCompanyId: v.companyId, branchId: v.branchId, priceMode: fitPriceMode(mode, next?.vat, kind) })
  }
  const pickContact = (id: string) => {
    setContactKey(id)
    const c = options.contacts.find((x) => x.id === id)
    if (!c) { set({ contactId: null, customer: EMPTY_CUSTOMER }); return }
    set({
      contactId: c.id, customer: onlyCustomer(c), whtRate: c.whtRate,
      ...(kind === 'bill' ? { dueDate: addDaysYmd(form.billDate, c.creditDays) } : {}),
      priceMode: fitPriceMode(c.priceMode, company?.vat, kind),
    })
  }

  const errors = {
    company: !form.invoiceCompanyId ? 'เลือกบริษัทที่ออกเอกสาร' : !form.branchId ? 'เลือกสาขา' : undefined,
    date: k.pays && form.billDate > bangkokToday() ? 'เป็นวันในอนาคต' : undefined,
    name: !form.customer.name.trim() ? 'ใส่ชื่อลูกค้า' : undefined,
    taxId: form.customer.taxId && !/^\d{13}$/.test(form.customer.taxId) ? 'ต้องมี 13 หลัก' : undefined,
    due: form.dueDate && form.dueDate < form.billDate ? `อยู่ก่อน${k.dateLabel}` : undefined,
    lines: lines.some((l) => !l.description.trim() || !(l.qty > 0)) ? 'ใส่ชื่อรายการและจำนวนให้ครบทุกบรรทัด' : undefined,
    total: totals.total <= 0 ? 'ยอดรวมต้องมากกว่า 0' : totals.total < received ? `ยอดใหม่ต่ำกว่าเงินที่รับมาแล้ว (${money(received)})` : undefined,
    deposit: k.pays === 'deposit' && !(form.depositAmount > 0 && form.depositAmount < totals.total) ? 'ใส่ยอดมัดจำที่น้อยกว่ายอดรวม'
      : form.depositAmount > totals.total ? 'มัดจำมากกว่ายอดรวม' : undefined,
  }
  const shown = (e?: string) => (tried ? e : undefined)

  const save = async (issue: boolean) => {
    if (busy) return
    setTried(true)
    const first = errors.company || errors.name || errors.taxId || errors.date || errors.due || errors.lines || (issue || issued ? errors.total : undefined) || errors.deposit
    if (first) { toast.error(first); return }
    setBusy(true)
    try {
      let contactId = form.contactId
      if (remember && !paid) {
        const known = options.contacts.find((c) => c.id === contactId)
        // only a bill says how long this customer may take to pay
        const creditDays = kind !== 'bill' ? known?.creditDays ?? 30 : form.dueDate ? Math.round((Date.parse(form.dueDate) - Date.parse(form.billDate)) / 86_400_000) : 30
        contactId = (await saveContact({
          ...form.customer, id: contactId ?? undefined, creditDays: Math.min(365, Math.max(0, creditDays)), priceMode: form.priceMode, whtRate: form.whtRate,
        })).id
        set({ contactId })
      }
      const payload: BillInput = {
        ...form, contactId, items: lines.map(({ description, qty, unit, unitPrice }) => ({ description: description.trim(), qty, unit, unitPrice })),
      }
      if (k.pays) {
        const made = await createPaid(payload, { kind: kind as PaidKind, method: pay.method })
        paymentSavedToast(made, print.printPapers)
        router.replace(`/billing/${made.id}`)
      } else if (kind === 'quotation') {
        const saved = doc ? await updateQuotation(doc.id, doc.revision, payload) : await createQuotation(payload)
        toast.success(`บันทึกใบเสนอราคา ${saved.number} แล้ว`)
        router.replace(`/billing/quotations/${saved.id}`)
      } else {
        const saved = doc ? await updateBill(doc.id, doc.revision, payload, issue) : await createBill(payload, issue)
        toast.success(issue ? 'ออกบิลแล้ว' : issued ? 'บันทึกการแก้ไขแล้ว' : 'บันทึกร่างแล้ว')
        router.replace(`/billing/${saved.id}`)
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={doc ? `แก้ไข${k.noun} ${doc.number ?? '(ร่าง)'}` : k.title} backHref={doc ? `${k.back}/${doc.id}` : k.back} className="mb-0" />

      {paid && (
        <Notice tone="amber" title={`บิลนี้รับเงินมาแล้ว ${money(received)} บาท`}>
          แก้รายการและยอดได้ แต่เปลี่ยนลูกค้า สาขา หรือแบบ VAT ไม่ได้ เพราะออกใบกำกับหรือใบเสร็จไปแล้ว
        </Notice>
      )}

      {k.vat === 'needed' && !options.companies.length && (
        <Notice tone="amber" title="ยังไม่มีบริษัทที่จด VAT">บริษัทที่ไม่ได้จด VAT ออกใบกำกับภาษีไม่ได้ ให้ออกใบเสร็จรับเงินแทน</Notice>
      )}

      <FormSheet>
        <FormSection title="บริษัทที่ออกเอกสาร">
          <FieldGrid>
            <CompanyFields options={options} value={{ companyId: form.invoiceCompanyId, branchId: form.branchId }} onChange={setCompany} label="ออกในนาม"
              companyLocked={issued || paid} branchLocked={paid} tried={tried} />
          </FieldGrid>
        </FormSection>

        <FormSection title="ลูกค้า">
          <FieldGrid>
            <Field label="เลือกลูกค้า" span="full">
              <FormSelect
                value={contactKey}
                onValueChange={pickContact}
                disabled={paid}
                options={[
                  { value: NEW_CONTACT, label: '+ ลูกค้าใหม่' },
                  ...options.contacts.map((c) => ({ value: c.id, label: c.name, hint: c.branchLabel || undefined, keywords: [c.taxId, c.contactName, c.phone].filter(Boolean).join(' ') })),
                ]}
              />
            </Field>
            <Field label="ชื่อบนเอกสาร" required error={shown(errors.name)} span="full">
              <Input value={form.customer.name} onChange={(e) => setCustomer({ name: e.target.value })} disabled={paid} placeholder="ชื่อโรงเรียน บริษัท หรือบุคคล" />
            </Field>
            <Field label="เลขประจำตัวผู้เสียภาษี" error={errors.taxId && (tried || (form.customer.taxId?.length ?? 0) >= 13) ? errors.taxId : undefined}>
              <Input value={form.customer.taxId ?? ''} inputMode="numeric" maxLength={17} disabled={paid}
                onChange={(e) => setCustomer({ taxId: e.target.value.replace(/\D/g, '') })} placeholder="13 หลัก" />
            </Field>
            <Field label="สำนักงานใหญ่ / สาขา">
              <Input value={form.customer.branchLabel ?? ''} onChange={(e) => setCustomer({ branchLabel: e.target.value })} disabled={paid} />
            </Field>
            <Field label="ที่อยู่" span="full">
              <Textarea value={form.customer.address ?? ''} onChange={(e) => setCustomer({ address: e.target.value })} rows={2} disabled={paid} />
            </Field>
            <Field label="ผู้ติดต่อ">
              <Input value={form.customer.contactName ?? ''} onChange={(e) => setCustomer({ contactName: e.target.value })} disabled={paid} />
            </Field>
            <Field label="เบอร์โทร">
              <Input value={form.customer.phone ?? ''} type="tel" onChange={(e) => setCustomer({ phone: e.target.value })} disabled={paid} />
            </Field>
          </FieldGrid>
          {!paid && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <Checkbox checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
              <span>{form.contactId ? 'อัปเดตข้อมูลลูกค้ารายนี้ไว้ใช้ครั้งหน้า' : 'จำลูกค้ารายนี้ไว้ใช้ครั้งหน้า'}</span>
            </label>
          )}
        </FormSection>

        <FormSection title="ข้อมูลเอกสาร">
          <FieldGrid>
            <Field label={k.dateLabel} required error={errors.date}>
              <DateRangePicker mode="single" value={form.billDate} onChange={(d) => d && set({ billDate: d })} />
            </Field>
            {k.dueLabel && (
              <Field label={k.dueLabel} error={errors.due}>
                <DateRangePicker mode="single" value={form.dueDate ?? undefined} onChange={(d) => set({ dueDate: d ?? null })} placeholder="ไม่กำหนด" />
              </Field>
            )}
            <Field label="เรื่อง" hint="เช่น ค่าสอน Robotics เดือนมกราคม">
              <Input value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength={200} />
            </Field>
            <Field label="เลขอ้างอิงของลูกค้า" hint="เลขใบสั่งซื้อหรือเลขอ้างอิงอื่น ถ้ามี">
              <Input value={form.reference} onChange={(e) => set({ reference: e.target.value })} maxLength={100} />
            </Field>
          </FieldGrid>
        </FormSection>

        <FormSection title="รายการ">
          <div className="bill-lines">
            <div className="bill-line bill-line-head" aria-hidden="true">
              <span>รายการ</span><span>จำนวน</span><span>หน่วย</span><span>ราคา/หน่วย</span><span className="text-right">รวม</span><span />
            </div>
            {lines.map((l, i) => (
              <div key={l.key} className="bill-line">
                <Input aria-label={`รายการที่ ${i + 1}`} value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} placeholder="ชื่อรายการ"
                  aria-invalid={tried && !l.description.trim()} />
                <NumberInput aria-label="จำนวน" value={l.qty || null} onValueChange={(n) => setLine(l.key, { qty: n ?? 0 })} decimals={2} min={0} placeholder="จำนวน" />
                <Input aria-label="หน่วย" value={l.unit} onChange={(e) => setLine(l.key, { unit: e.target.value })} placeholder="ชม. / คน" maxLength={30} />
                <CurrencyInput aria-label="ราคาต่อหน่วย" value={l.unitPrice || null} onValueChange={(n) => setLine(l.key, { unitPrice: n ?? 0 })} decimals={2} min={0} placeholder="ราคา" />
                <span className="bill-line-total num">{money(lineTotal(l))}</span>
                <Button type="button" variant="ghost" size="icon" aria-label="ลบรายการ" disabled={lines.length === 1}
                  onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
          {shown(errors.lines) && <p className="text-red-600">{errors.lines}</p>}
          <Button type="button" variant="outline" onClick={() => setLines((ls) => [...ls, { ...EMPTY_ITEM, unit: ls.at(-1)?.unit ?? '', key: nextKey.current++ }])}>
            <Plus className="h-4 w-4" /> เพิ่มรายการ
          </Button>
        </FormSection>

        <FormSection title="ยอดเงิน">
          <div className="grid gap-6 lg:grid-cols-2">
            <FieldGrid>
              <Field label="VAT">
                <FormSelect value={form.priceMode} onValueChange={(v) => set({ priceMode: v as PriceMode })} disabled={paid || !company?.vat || k.vat === 'never'}
                  options={(Object.keys(PRICE_MODE_LABELS) as PriceMode[]).filter((v) => k.vat !== 'needed' || v !== 'none').map((v) => ({ value: v, label: PRICE_MODE_LABELS[v] }))} />
              </Field>
              <Field label="ส่วนลด">
                <CurrencyInput value={form.discountAmount || null} onValueChange={(n) => set({ discountAmount: n ?? 0 })} decimals={2} min={0} placeholder="0" />
              </Field>
              <Field label="ลูกค้าหัก ณ ที่จ่าย">
                <FormSelect value={String(form.whtRate)} onValueChange={(v) => set({ whtRate: Number(v) })} options={WHT_OPTIONS} />
              </Field>
              {k.depositLabel && (
                <Field label={k.depositLabel} required={k.pays === 'deposit'} error={k.pays === 'deposit' && !form.depositAmount ? shown(errors.deposit) : errors.deposit}>
                  <CurrencyInput value={form.depositAmount || null} onValueChange={(n) => set({ depositAmount: n ?? 0 })} decimals={2} min={0} placeholder={k.pays ? '0' : 'ไม่มี'} />
                  {totals.total > 0 && (
                    <div className="flex gap-2 pt-1">
                      {[30, 50].map((p) => (
                        <Button key={p} type="button" variant="outline" size="sm" onClick={() => set({ depositAmount: round2((totals.total * p) / 100) })}>{p}%</Button>
                      ))}
                    </div>
                  )}
                </Field>
              )}
              <Field label="หมายเหตุบนเอกสาร" span="full">
                <Textarea value={form.note} onChange={(e) => set({ note: e.target.value })} rows={3} maxLength={2000} />
              </Field>
            </FieldGrid>
            <BillTotalsList totals={totals} priceMode={form.priceMode} whtRate={form.whtRate} error={shown(errors.total)} />
          </div>
        </FormSection>

        {k.pays && (
          <FormSection title="การรับเงิน" description={`รับเงิน ${money(k.pays === 'deposit' ? form.depositAmount : totals.total)} บาท แล้วออกเอกสารทันที`}>
            <PaymentMethodSelector selectedMethod={pay.method} onMethodChange={pay.setMethod} paymentSettings={pay.settings} />
          </FormSection>
        )}
      </FormSheet>

      <FormActions>
        {k.pays || kind === 'quotation' ? (
          <Button onClick={() => save(true)} disabled={busy}>{busy ? 'กำลังบันทึก...' : k.submit}</Button>
        ) : issued ? (
          <Button onClick={() => save(false)} disabled={busy}>บันทึกการแก้ไข</Button>
        ) : (
          <>
            <Button variant="outline" onClick={() => save(false)} disabled={busy}>บันทึกร่าง</Button>
            <Button onClick={() => save(true)} disabled={busy}>{busy ? 'กำลังบันทึก...' : k.submit}</Button>
          </>
        )}
      </FormActions>
    </div>
  )
}
