'use client'

// คืนเงิน / ยกเลิก — ONE dialog for bills, courses and trips. Money row + credit/refund notes + balance in one request.

import { useState } from 'react'
import { toast } from 'sonner'
import { successCheck } from '@kwamkid/ui/motion'
import PaymentMethodSelector from '@/components/enrollments/payment/payment-method-selector'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CurrencyInput } from '@/components/ui/currency-input'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/form-layout'
import { Textarea } from '@/components/ui/textarea'
import { usePaymentMethods } from '@/hooks/usePaymentMethods'
import { refundPayment, type RefundDocument } from '@/lib/billing/api'
import { money, round2 } from '@/lib/billing/totals'
import type { BillSource, DocumentKind } from '@/lib/billing/types'
import { bangkokToday } from '@/lib/format'

export interface RefundTarget {
  source: BillSource
  id: string
  /** who gets the money + for what, one line */
  title: string
  branchId: string
  /** money we hold */
  held: number
  /** first amount shown; left out = everything */
  amount?: number
  /** what "cancel it too" means here, e.g. ยกเลิกบิลนี้ด้วย */
  closeText: string
  /** always = this dialog was opened to cancel · on / off = a choice, and how it starts */
  close: 'always' | 'on' | 'off'
  /** runs after the money is back, for sources whose cancelling lives elsewhere (courses) */
  afterClose?: (reason: string) => Promise<void>
}

export function RefundDialog({ target, onClose, onDone }: {
  target: RefundTarget | null
  onClose: () => void
  onDone: (documents: RefundDocument[]) => void
}) {
  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {target && <RefundForm key={target.id} target={target} onClose={onClose} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  )
}

function RefundForm({ target, onClose, onDone }: { target: RefundTarget; onClose: () => void; onDone: (d: RefundDocument[]) => void }) {
  const { held } = target
  const [amount, setAmount] = useState<number | null>(target.amount ?? held)
  const [close, setClose] = useState(target.close !== 'off')
  const { settings, method, setMethod } = usePaymentMethods(target.branchId, target.source === 'bill')
  const [paidOn, setPaidOn] = useState(bangkokToday())
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const a = amount ?? 0
  const tooMuch = a > held
  const valid = !tooMuch && !!reason.trim() && (a > 0 || close)
  const quick = [
    { label: 'คืนทั้งหมด', value: held },
    { label: 'ครึ่งหนึ่ง', value: round2(held / 2) },
    ...(close ? [{ label: 'ไม่คืนเงิน', value: 0 }] : []),
  ]

  const submit = async () => {
    if (!valid || busy) return
    setBusy(true)
    try {
      let documents: RefundDocument[] = []
      if (a > 0 || !target.afterClose) {
        ({ documents } = await refundPayment({
          source: target.source, id: target.id, amount: a, method, paidOn, reason: reason.trim(), close: close && !target.afterClose,
        }))
      }
      if (close && target.afterClose) {
        try { await target.afterClose(reason.trim()) } catch {
          // the money part is saved: say so, so nobody gives it back twice
          toast.error(a > 0 ? 'บันทึกการคืนเงินแล้ว แต่ยกเลิกรายการไม่สำเร็จ ให้กดยกเลิกอีกครั้งโดยเลือก "ไม่คืนเงิน"' : 'ยกเลิกไม่สำเร็จ ลองอีกครั้ง', { duration: 15_000 })
          onClose()
          onDone(documents)
          return
        }
      }
      successCheck()
      onClose()
      onDone(documents)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
    } finally { setBusy(false) }
  }

  const always = target.close === 'always'
  return (
    <>
      <DialogHeader>
        <DialogTitle>{always ? target.closeText : 'คืนเงิน'}</DialogTitle>
        <DialogDescription className="text-base">{target.title}</DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        {!always && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <Checkbox checked={close} onCheckedChange={(v) => setClose(v === true)} />
            <span>{target.closeText}</span>
          </label>
        )}

        {held > 0 && (
          <Field label="ยอดที่คืน" required error={tooMuch ? `เกินยอดที่รับไว้ ${money(held)} บาท` : undefined} hint={`รับไว้ ${money(held)} บาท`}>
            <CurrencyInput value={amount} onValueChange={setAmount} decimals={2} />
            <div className="flex flex-wrap gap-2 pt-1">
              {quick.map((q) => (
                <Button key={q.label} type="button" variant={a === q.value ? 'default' : 'outline'} size="sm" onClick={() => setAmount(q.value)}>
                  {q.label} {q.value > 0 && <span className="num">{money(q.value)}</span>}
                </Button>
              ))}
            </div>
          </Field>
        )}

        {a > 0 && (
          <>
            <PaymentMethodSelector label="วิธีคืนเงิน" selectedMethod={method} onMethodChange={setMethod} paymentSettings={settings} />
            <Field label="วันที่คืนเงิน" required>
              <DateRangePicker mode="single" value={paidOn} onChange={(d) => setPaidOn(d || bangkokToday())} maxDate={new Date()} />
            </Field>
          </>
        )}

        <Field label="เหตุผล" required hint={a > 0 ? 'พิมพ์ลงในเอกสารคืนเงินด้วย' : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} />
        </Field>

        <div className="space-y-1 rounded-lg bg-gray-50 px-4 py-3 dark:bg-muted">
          <div className="flex justify-between font-medium"><span>เงินที่เราเก็บไว้</span><span className="num">{money(Math.max(0, held - a))}</span></div>
          <p className="text-gray-500">{a > 0 ? 'ระบบออกใบลดหนี้ให้ตามใบกำกับภาษี หรือใบบันทึกคืนเงินตามใบเสร็จ' : 'ไม่ออกเอกสารใหม่ ใบที่ออกไปแล้วใช้ได้ตามเดิม'}</p>
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>ปิด</Button>
        <Button variant={close ? 'destructive' : 'default'} onClick={submit} disabled={!valid || busy}>
          {busy ? 'กำลังบันทึก...' : close ? (a > 0 ? 'ยกเลิกและคืนเงิน' : 'ยกเลิก ไม่คืนเงิน') : 'บันทึกการคืนเงิน'}
        </Button>
      </DialogFooter>
    </>
  )
}

/** Toast after a refund, with its papers one press away. */
export function refundSavedToast(documents: RefundDocument[], print: (kind: DocumentKind, ids: string[]) => void) {
  const papers = documents.filter((d) => d.id && d.kind)
  if (!papers.length) { toast.success('บันทึกแล้ว'); return }
  toast.success(`คืนเงินแล้ว ออกเอกสาร ${papers.map((d) => d.number).join(', ')}`, {
    duration: 10_000, action: { label: 'พิมพ์', onClick: () => print(papers[0].kind!, papers.filter((d) => d.kind === papers[0].kind).map((d) => d.id!)) },
  })
}
