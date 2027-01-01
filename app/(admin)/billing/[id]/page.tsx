'use client'

// One bill: what it is for, what has been paid, what to do next.

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Ban, Copy, FileX, HandCoins, History, MoreHorizontal, Pencil, Printer, Send, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { RoleGate } from '@/components/auth/role-gate'
import { AccountHolderNotice } from '@/components/billing/account-holder-notice'
import { BillContent } from '@/components/billing/bill-content'
import { BillStatePill } from '@/components/billing/bill-state-pill'
import { ReasonDialog, type ReasonRequest } from '@/components/billing/reason-dialog'
import { ReceivePaymentDialog, paymentSavedToast, type ReceiveTarget } from '@/components/billing/receive-payment-dialog'
import { RefundDialog, refundSavedToast, type RefundTarget } from '@/components/billing/refund-dialog'
import PrintDialogs from '@/components/shared/print-dialogs'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { DetailPanel, DetailRow, DetailRows, DetailSection } from '@/components/ui/detail-panel'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/ui/empty-state'
import { PageLoading } from '@/components/ui/loading'
import { Notice } from '@/components/ui/notice'
import { PageHeader } from '@/components/ui/page-header'
import { Pill } from '@/components/ui/pill'
import { RowAction, RowActions } from '@/components/ui/row-actions'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useDocumentPrint } from '@/hooks/useDocumentPrint'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { cancelPayment, cancelledText, issueBill, voidBill } from '@/lib/billing/api'
import { DOCUMENT_KINDS, PAYMENT_METHOD_LABELS } from '@/lib/billing/labels'
import { money } from '@/lib/billing/totals'
import type { BillDetail, BillHistoryRow, BillPayment } from '@/lib/billing/types'
import { thaiDateLabel, thaiDateTimeLabel } from '@/lib/format'

const HISTORY_TEXT: Record<string, (d: Record<string, any>) => string> = {
  create: () => 'สร้างบิล',
  edit: (d) => `แก้ไขบิล${d.from !== d.to ? ` ยอด ${money(d.from)} เป็น ${money(d.to)}` : ''}`,
  issue: (d) => `ออกบิล ${d.number ?? ''}`,
  void: (d) => `ยกเลิกบิล: ${d.reason ?? ''}`,
  payment: (d) => `รับเงิน ${money(d.amount)} ออกเอกสาร ${d.number ?? ''}`,
  refund: (d) => `คืนเงิน ${money(d.amount)}: ${d.reason ?? ''}`,
  refund_cancel: (d) => `ยกเลิกรายการคืนเงิน ${money(d.amount)}: ${d.reason ?? ''}`,
  payment_cancel: (d) => `ยกเลิกรับเงิน ${money(d.amount)}: ${d.reason ?? ''}`,
}
const historyText = (h: BillHistoryRow) => HISTORY_TEXT[h.action]?.(h.detail) ?? h.action

function BillPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const confirm = useConfirm()
  const print = useDocumentPrint()
  const [target, setTarget] = useState<ReceiveTarget | null>(null)
  const [refund, setRefund] = useState<RefundTarget | null>(null)
  const [reason, setReason] = useState<ReasonRequest | null>(null)
  const [busy, setBusy] = useState(false)
  usePageRefresh()
  const { data, loading, reload } = useAdminJson<BillDetail>(`/api/admin/billing/bills/${id}`)

  if (loading && !data) return <PageLoading />
  if (!data) return <EmptyState icon={FileX} title="ไม่พบบิลนี้" />

  const { bill, payments, history } = data
  const state = { status: bill.status, total: bill.totalAmount, paid: bill.paidAmount, dueDate: bill.dueDate }
  const left = bill.totalAmount - bill.paidAmount
  const held = bill.paidAmount - bill.refundedAmount
  const canReceive = bill.status === 'issued' && left > 0

  const receive = () => setTarget({
    source: 'bill', id: bill.id, title: `${bill.billNumber} · ${bill.customer.name}`, branchId: bill.branchId, total: bill.totalAmount, paid: bill.paidAmount,
    depositAmount: bill.depositAmount, netAmount: bill.netAmount, whtRate: bill.whtRate,
  })
  const issue = async () => {
    if (busy || !(await confirm({ title: 'ออกบิลนี้?', description: 'บิลจะได้เลขที่ และเริ่มรับเงินได้ ยังแก้ไขภายหลังได้', confirmText: 'ออกบิล' }))) return
    setBusy(true)
    try {
      const { number } = await issueBill(bill.id)
      toast.success(`ออกบิล ${number} แล้ว`)
      await reload()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'ออกบิลไม่สำเร็จ') } finally { setBusy(false) }
  }
  const askVoid = () => setReason({
    title: 'ยกเลิกบิลนี้?', description: 'เลขที่บิลจะไม่ถูกนำไปใช้ซ้ำ และแก้ไขบิลนี้ต่อไม่ได้', confirmText: 'ยกเลิกบิล',
    onConfirm: async (why) => { await voidBill(bill.id, why); toast.success('ยกเลิกบิลแล้ว'); await reload() },
  })
  const askRefund = (close: RefundTarget['close']) => setRefund({
    source: 'bill', id: bill.id, title: `${bill.billNumber} · ${bill.customer.name}`, branchId: bill.branchId, held,
    closeText: close === 'always' ? 'ยกเลิกบิลนี้' : 'ยกเลิกบิลนี้ด้วย', close,
  })
  const askCancelRefund = (p: BillPayment) => setReason({
    title: `ยกเลิกรายการคืนเงิน ${money(p.amount)} บาท?`, description: 'ใช้เมื่อลงรายการผิด เอกสารคืนเงินใบนี้จะถูกยกเลิกด้วย', confirmText: 'ยกเลิกรายการคืนเงิน',
    onConfirm: async (why) => { await cancelPayment('bill', p.id, why); toast.success('ยกเลิกรายการคืนเงินแล้ว'); await reload() },
  })
  const askCancelPayment = (p: BillPayment) => setReason({
    title: `ยกเลิกรับเงิน ${money(p.amount)} บาท?`,
    description: `${p.document ? `เอกสาร ${p.document.number} ` : ''}จะถูกยกเลิกถ้าออกในเดือนนี้ ถ้าออกเดือนก่อน ระบบจะออกใบลดหนี้ให้แทน`,
    confirmText: 'ยกเลิกรับเงิน',
    onConfirm: async (why) => { const r = await cancelPayment('bill', p.id, why); toast.success(cancelledText(r.document)); await reload() },
  })

  const main = bill.status === 'draft'
    ? { label: 'ออกบิล', icon: Send, onClick: issue } : canReceive ? { label: 'รับเงิน', icon: HandCoins, onClick: receive } : null

  return (
    <div className="app-page mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={bill.billNumber ?? 'ร่างบิล'}
        backHref="/billing"
        className="mb-0"
        badge={<BillStatePill bill={state} />}
        description={<span className="flex flex-wrap items-center gap-2">{bill.title}<BranchBadge branchId={bill.branchId} size="sm" /></span>}
        action={
          <>
            <Button variant="outline" onClick={() => print.printBill(data)}><Printer className="h-4 w-4" /> พิมพ์</Button>
            {bill.status !== 'void' && <Button variant="outline" onClick={() => router.push(`/billing/${bill.id}/edit`)}><Pencil className="h-4 w-4" /> แก้ไข</Button>}
            {main && <Button className="max-lg:hidden" onClick={main.onClick} disabled={busy}><main.icon className="h-4 w-4" /> {main.label}</Button>}
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="เพิ่มเติม"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => router.push(`/billing/new?from=${bill.id}`)}><Copy className="h-4 w-4" /> คัดลอกเป็นบิลใหม่</DropdownMenuItem>
                {bill.status === 'issued' && held > 0 && (
                  <DropdownMenuItem onClick={() => askRefund('off')}><Undo2 className="h-4 w-4" /> คืนเงิน</DropdownMenuItem>
                )}
                {bill.status === 'issued' && bill.paidAmount > 0 && (
                  <DropdownMenuItem onClick={() => askRefund('always')} className="text-red-600"><Ban className="h-4 w-4" /> ยกเลิกบิล</DropdownMenuItem>
                )}
                {bill.status !== 'void' && bill.paidAmount === 0 && (
                  <DropdownMenuItem onClick={askVoid} className="text-red-600"><Ban className="h-4 w-4" /> ยกเลิกบิล</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {bill.status === 'void' && <Notice tone="red" title="บิลนี้ยกเลิกแล้ว">{bill.voidReason}</Notice>}

      {bill.status !== 'void' && <AccountHolderNotice companyName={data.company.name} accounts={data.banks} link />}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <BillContent paper={bill} companyName={data.company.name} />

        <DetailPanel>
          <DetailSection title="การรับเงิน">
            <div className="space-y-1">
              <div className="flex justify-between"><span className="text-gray-500">วันที่บิล</span><span>{thaiDateLabel(bill.billDate)}</span></div>
              {bill.dueDate && <div className="flex justify-between"><span className="text-gray-500">ครบกำหนด</span><span>{thaiDateLabel(bill.dueDate)}</span></div>}
              {bill.reference && <div className="flex justify-between gap-4"><span className="text-gray-500">อ้างอิง</span><span className="num">{bill.reference}</span></div>}
              {bill.depositAmount > 0 && <div className="flex justify-between"><span className="text-gray-500">มัดจำ</span><span className="num">{money(bill.depositAmount)}</span></div>}
              <div className="flex justify-between"><span className="text-gray-500">รับแล้ว</span><span className="num">{money(bill.paidAmount)}</span></div>
              {bill.refundedAmount > 0 && <div className="flex justify-between"><span className="text-gray-500">คืนแล้ว</span><span className="num">-{money(bill.refundedAmount)}</span></div>}
              <div className="flex justify-between text-lg font-semibold"><span>{bill.status === 'void' ? 'เก็บไว้' : 'คงเหลือ'}</span><span className="num">{money(bill.status === 'void' ? held : left)}</span></div>
            </div>
          </DetailSection>
          {payments.length > 0 && (
            <DetailSection title="รายการรับเงิน" icon={HandCoins}>
              <DetailRows>
                {payments.map((p) => (
                  <DetailRow
                    key={p.id}
                    muted={p.status === 'cancelled'}
                    dotClassName={p.status === 'cancelled' ? 'bg-gray-300' : p.kind === 'refund' ? 'bg-violet-500' : 'bg-green-500'}
                    right={
                      <RowActions>
                        {p.document && <RowAction icon={Printer} label={`พิมพ์${DOCUMENT_KINDS[p.document.kind].label}`} onClick={() => print.printPapers(p.document!.kind, [p.document!.id])} />}
                        {p.creditNote && <RowAction icon={Printer} label={`พิมพ์${DOCUMENT_KINDS[p.creditNote.kind].label}`} tone="danger" onClick={() => print.printPapers(p.creditNote!.kind, [p.creditNote!.id])} />}
                        {p.status === 'active' && bill.status !== 'void' && (p.kind === 'refund'
                          ? <RowAction kind="cancel" label="ยกเลิกรายการคืนเงิน" onClick={() => askCancelRefund(p)} />
                          : <RowAction kind="cancel" label="ยกเลิกรับเงิน" onClick={() => askCancelPayment(p)} />)}
                      </RowActions>
                    }
                  >
                    <div className="flex items-center gap-2"><span className="num font-semibold">{p.kind === 'refund' && '-'}{money(p.amount)}</span>{p.kind === 'refund' && <Pill tone="violet" size="sm">คืนเงิน</Pill>}{p.isDeposit && <Pill tone={DOCUMENT_KINDS.deposit.tone} size="sm">มัดจำ</Pill>}</div>
                    <div className="text-gray-500">
                      <p>{thaiDateLabel(p.paidOn)} · {PAYMENT_METHOD_LABELS[p.method] ?? p.method}</p>
                      {p.document && <p className="num">{p.document.number}</p>}
                      {p.kind === 'refund' && p.creditNote && p.status === 'active' && <p className="num">{p.creditNote.number}</p>}
                      {p.whtAmount > 0 && <p>หัก ณ ที่จ่าย {money(p.whtAmount)}</p>}
                      {p.note && <p>{p.note}</p>}
                      {p.status === 'cancelled' && <p>ยกเลิก: {p.cancelReason}{p.creditNote ? ` · ${p.creditNote.number}` : ''}</p>}
                    </div>
                  </DetailRow>
                ))}
              </DetailRows>
            </DetailSection>
          )}
          <DetailSection title="ประวัติ" icon={History}>
            <ul className="space-y-3">
              {history.map((h) => (
                <li key={h.id}>
                  <div>{historyText(h)}</div>
                  <div className="text-sm text-gray-500">{thaiDateTimeLabel(h.at)}{h.actor ? ` · ${h.actor}` : ''}</div>
                </li>
              ))}
            </ul>
          </DetailSection>
        </DetailPanel>
      </div>

      {main && (
        <div className="app-foot">
          <Button size="lg" className="min-w-0 flex-1" onClick={main.onClick} disabled={busy}><main.icon className="h-5 w-5" /> {main.label}</Button>
        </div>
      )}

      <ReceivePaymentDialog target={target} onClose={() => setTarget(null)} onDone={(r) => { paymentSavedToast(r, print.printPapers); reload() }} />
      <RefundDialog target={refund} onClose={() => setRefund(null)} onDone={(d) => { refundSavedToast(d, print.printPapers); reload() }} />
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      <PrintDialogs print={print} />
    </div>
  )
}

export default function Page() {
  return <RoleGate roles={['super_admin', 'branch_admin']}><BillPage /></RoleGate>
}
