'use client'

// รับเงิน — ONE dialog for bills and courses. Saves payment + document + balance in one request.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { successCheck } from '@kwamkid/ui/motion'
import { Button } from '@/components/ui/button'
import { CurrencyInput } from '@/components/ui/currency-input'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGrid } from '@/components/ui/form-layout'
import { Input } from '@/components/ui/input'
import PaymentMethodSelector from '@/components/enrollments/payment/payment-method-selector'
import { getBranchPaymentSettings, getDefaultBranchPaymentSettings } from '@/lib/services/branch-payment-settings'
import { bangkokToday } from '@/lib/format'
import { receivePayment, type ReceivedPayment } from '@/lib/billing/api'
import { money, round2, whtOnPayment } from '@/lib/billing/totals'
import type { BillSource } from '@/lib/billing/types'
import type { BranchPaymentSettings, PaymentMethod } from '@/types/models'

export interface ReceiveTarget {
  source: BillSource
  id: string
  /** who pays + for what, one line */
  title: string
  branchId: string
  total: number
  paid: number
  depositAmount?: number
  netAmount?: number
  whtRate?: number
}

export function ReceivePaymentDialog({ target, onClose, onDone }: {
  target: ReceiveTarget | null
  onClose: () => void
  onDone: (result: ReceivedPayment) => void
}) {
  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>{target && <ReceiveForm key={target.id} target={target} onClose={onClose} onDone={onDone} />}</DialogContent>
    </Dialog>
  )
}

function ReceiveForm({ target, onClose, onDone }: { target: ReceiveTarget; onClose: () => void; onDone: (r: ReceivedPayment) => void }) {
  const left = round2(target.total - target.paid)
  const deposit = target.paid === 0 && target.depositAmount && target.depositAmount < left ? target.depositAmount : 0
  const whtOf = (n: number) => whtOnPayment(n, { totalAmount: target.total, netAmount: target.netAmount ?? target.total, whtRate: target.whtRate ?? 0 })

  const [amount, setAmountOnly] = useState<number | null>(deposit || left)
  const [wht, setWht] = useState<number | null>(whtOf(deposit || left))
  const [settings, setSettings] = useState<BranchPaymentSettings>(() => getDefaultBranchPaymentSettings(target.branchId))
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer')
  const [paidOn, setPaidOn] = useState(bangkokToday())
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    getBranchPaymentSettings(target.branchId).then((s) => {
      if (!live) return
      // schools may pay by cheque
      const enabledMethods: PaymentMethod[] = target.source === 'bill' ? [...s.enabledMethods, 'cheque'] : s.enabledMethods
      setSettings({ ...s, enabledMethods })
      setMethod((m) => (enabledMethods.includes(m) ? m : enabledMethods[0] ?? 'cash'))
    }).catch(() => {})
    return () => { live = false }
  }, [target.branchId, target.source])

  const setAmount = (n: number | null) => { setAmountOnly(n); setWht(whtOf(n ?? 0)) }
  const a = amount ?? 0
  const w = wht ?? 0
  const tooMuch = a > left
  const valid = a > 0 && !tooMuch && w < a

  const submit = async () => {
    if (!valid || busy) return
    setBusy(true)
    try {
      const result = await receivePayment({ source: target.source, id: target.id, amount: a, whtAmount: w, method, paidOn, note })
      successCheck()
      onClose()
      onDone(result)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
    } finally { setBusy(false) }
  }

  const quick = [
    ...(deposit ? [{ label: 'มัดจำ', value: deposit }] : []),
    { label: 'ครึ่งหนึ่ง', value: round2(left / 2) },
    { label: 'เต็มจำนวน', value: left },
  ]

  return (
    <>
      <DialogHeader>
        <DialogTitle>รับเงิน</DialogTitle>
        <DialogDescription className="text-base">{target.title}</DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <Field label="ยอดที่รับ" required error={tooMuch ? `เกินยอดค้าง ${money(left)} บาท` : undefined} hint={`ยอดค้าง ${money(left)} บาท`}>
          <CurrencyInput value={amount} onValueChange={setAmount} decimals={2} autoFocus />
          <div className="flex flex-wrap gap-2 pt-1">
            {quick.map((q) => (
              <Button key={q.label} type="button" variant={a === q.value ? 'default' : 'outline'} size="sm" onClick={() => setAmount(q.value)}>
                {q.label} <span className="num">{money(q.value)}</span>
              </Button>
            ))}
          </div>
        </Field>

        {target.source === 'bill' && (target.whtRate ?? 0) > 0 && (
          <Field label={`หัก ณ ที่จ่าย ${target.whtRate}%`} hint={`เงินเข้าบัญชีจริง ${money(a - w)} บาท`} error={a > 0 && w >= a ? 'ต้องน้อยกว่ายอดที่รับ' : undefined}>
            <CurrencyInput value={wht} onValueChange={setWht} decimals={2} />
          </Field>
        )}

        <PaymentMethodSelector selectedMethod={method} onMethodChange={setMethod} paymentSettings={settings} />

        <FieldGrid>
          <Field label="วันที่รับเงิน" required>
            <DateRangePicker mode="single" value={paidOn} onChange={(d) => setPaidOn(d || bangkokToday())} maxDate={new Date()} />
          </Field>
          <Field label="หมายเหตุ">
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="ถ้ามี" />
          </Field>
        </FieldGrid>

        <div className="flex justify-between rounded-lg bg-gray-50 px-4 py-3 font-medium dark:bg-muted">
          <span>คงเหลือหลังรับเงิน</span>
          <span className="num">{money(Math.max(0, left - a))}</span>
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>ปิด</Button>
        <Button onClick={submit} disabled={!valid || busy}>{busy ? 'กำลังบันทึก...' : 'รับเงินและออกเอกสาร'}</Button>
      </DialogFooter>
    </>
  )
}

/** Toast after money is taken, with the paper one press away. */
export function paymentSavedToast(r: ReceivedPayment, print: (kind: NonNullable<ReceivedPayment['document']>['kind'], ids: string[]) => void) {
  const doc = r.document
  if (!doc) { toast.success('รับเงินแล้ว (สาขานี้ยังไม่ได้ตั้งบริษัทผู้ออกเอกสาร)'); return }
  toast.success(`รับเงินแล้ว ออกเอกสาร ${doc.number}`, { duration: 10_000, action: { label: 'พิมพ์', onClick: () => print(doc.kind, [doc.id]) } })
}
