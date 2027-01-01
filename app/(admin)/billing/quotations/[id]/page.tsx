'use client'

// One quotation: what we offered, and the next step (customer agreed → bill).

import { useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Ban, Copy, FileCheck, FileX, History, MoreHorizontal, Pencil, Printer, RotateCcw, ThumbsDown } from 'lucide-react'
import { toast } from 'sonner'
import { RoleGate } from '@/components/auth/role-gate'
import { BillContent } from '@/components/billing/bill-content'
import { ReasonDialog, type ReasonRequest } from '@/components/billing/reason-dialog'
import PrintDialogs from '@/components/shared/print-dialogs'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { DetailPanel, DetailSection } from '@/components/ui/detail-panel'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/ui/empty-state'
import { PageLoading } from '@/components/ui/loading'
import { Notice } from '@/components/ui/notice'
import { PageHeader } from '@/components/ui/page-header'
import { Pill } from '@/components/ui/pill'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useDocumentPrint } from '@/hooks/useDocumentPrint'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { quotationToBill, setQuotationStatus } from '@/lib/billing/api'
import { QUOTATION_STATES, quotationState } from '@/lib/billing/labels'
import { money } from '@/lib/billing/totals'
import type { BillHistoryRow, QuotationDetail } from '@/lib/billing/types'
import { thaiDateLabel, thaiDateTimeLabel } from '@/lib/format'

const HISTORY_TEXT: Record<string, (d: Record<string, any>) => string> = {
  create: () => 'สร้างใบเสนอราคา',
  edit: (d) => `แก้ไข${d.from !== d.to ? ` ยอด ${money(d.from)} เป็น ${money(d.to)}` : ''}`,
  accepted: () => 'ลูกค้าตกลง เปิดบิลแล้ว',
  open: () => 'กลับมารอลูกค้าตอบ',
  rejected: (d) => `ลูกค้าไม่ตกลง: ${d.reason ?? ''}`,
  void: (d) => `ยกเลิก: ${d.reason ?? ''}`,
}
const historyText = (h: BillHistoryRow) => HISTORY_TEXT[h.action]?.(h.detail) ?? h.action

function QuotationPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const confirm = useConfirm()
  const print = useDocumentPrint()
  const [reason, setReason] = useState<ReasonRequest | null>(null)
  const [busy, setBusy] = useState(false)
  usePageRefresh()
  const { data, loading, reload } = useAdminJson<QuotationDetail>(`/api/admin/billing/quotations/${id}`)

  if (loading && !data) return <PageLoading />
  if (!data) return <EmptyState icon={FileX} title="ไม่พบใบเสนอราคานี้" />

  const { quotation: q, history } = data
  const state = QUOTATION_STATES[quotationState(q)]
  const open = q.status === 'open'

  const run = async (job: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    try { await job() } catch (e) { toast.error(e instanceof Error ? e.message : 'ทำรายการไม่สำเร็จ') } finally { setBusy(false) }
  }
  const makeBill = async () => {
    if (!(await confirm({ title: 'ลูกค้าตกลงแล้ว เปิดบิลเลย?', description: 'ระบบจะสร้างร่างบิลจากใบนี้ ตรวจอีกครั้งก่อนกดออกบิลได้', confirmText: 'สร้างร่างบิล' }))) return
    await run(async () => { const bill = await quotationToBill(q.id); toast.success('สร้างร่างบิลแล้ว'); router.push(`/billing/${bill.id}`) })
  }
  const ask = (status: 'rejected' | 'void', title: string, description: string, confirmText: string) => setReason({
    title, description, confirmText, onConfirm: async (why) => { await setQuotationStatus(q.id, status, why); toast.success('บันทึกแล้ว'); await reload() },
  })

  const main = <><FileCheck className="h-4 w-4" /> ลูกค้าตกลง เปิดบิล</>

  return (
    <div className="app-page mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={q.number}
        backHref="/billing/quotations"
        className="mb-0"
        badge={<Pill tone={state.tone}>{state.label}</Pill>}
        description={<span className="flex flex-wrap items-center gap-2">{q.title}<BranchBadge branchId={q.branchId} size="sm" /></span>}
        action={
          <>
            <Button variant="outline" onClick={() => print.printQuotation(data)}><Printer className="h-4 w-4" /> พิมพ์</Button>
            {open && <Button variant="outline" onClick={() => router.push(`/billing/quotations/${q.id}/edit`)}><Pencil className="h-4 w-4" /> แก้ไข</Button>}
            {open && <Button className="max-lg:hidden" onClick={makeBill} disabled={busy}>{main}</Button>}
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="เพิ่มเติม"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => router.push(`/billing/quotations/new?from=${q.id}`)}><Copy className="h-4 w-4" /> คัดลอกเป็นใบใหม่</DropdownMenuItem>
                {open && (
                  <DropdownMenuItem onClick={() => ask('rejected', 'ลูกค้าไม่ตกลง?', 'เก็บเหตุผลไว้ดูย้อนหลัง เปิดกลับมาได้ถ้าลูกค้าเปลี่ยนใจ', 'บันทึก')}>
                    <ThumbsDown className="h-4 w-4" /> ลูกค้าไม่ตกลง
                  </DropdownMenuItem>
                )}
                {q.status === 'rejected' && (
                  <DropdownMenuItem onClick={() => run(async () => { await setQuotationStatus(q.id, 'open'); await reload() })}><RotateCcw className="h-4 w-4" /> กลับมารอลูกค้าตอบ</DropdownMenuItem>
                )}
                {(open || q.status === 'rejected') && (
                  <DropdownMenuItem className="text-red-600" onClick={() => ask('void', 'ยกเลิกใบเสนอราคานี้?', 'เลขที่จะไม่ถูกนำไปใช้ซ้ำ และแก้ไขใบนี้ต่อไม่ได้', 'ยกเลิกใบเสนอราคา')}>
                    <Ban className="h-4 w-4" /> ยกเลิกใบเสนอราคา
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {q.statusReason && <Notice tone={q.status === 'void' ? 'red' : 'amber'} title={state.label}>{q.statusReason}</Notice>}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <BillContent paper={q} companyName={data.company.name} />
        <DetailPanel>
          <DetailSection title="ใบเสนอราคา">
            <div className="space-y-1">
              <div className="flex justify-between"><span className="text-gray-500">วันที่</span><span>{thaiDateLabel(q.billDate)}</span></div>
              {q.dueDate && <div className="flex justify-between"><span className="text-gray-500">ใช้ได้ถึง</span><span>{thaiDateLabel(q.dueDate)}</span></div>}
              {q.reference && <div className="flex justify-between gap-4"><span className="text-gray-500">อ้างอิง</span><span className="num">{q.reference}</span></div>}
              {q.depositAmount > 0 && <div className="flex justify-between"><span className="text-gray-500">มัดจำก่อนเริ่มงาน</span><span className="num">{money(q.depositAmount)}</span></div>}
            </div>
            {q.billId && <Button asChild variant="outline" className="w-full"><Link href={`/billing/${q.billId}`}>เปิดบิล {q.billNumber ?? '(ร่าง)'}</Link></Button>}
          </DetailSection>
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

      {open && (
        <div className="app-foot"><Button size="lg" className="min-w-0 flex-1" onClick={makeBill} disabled={busy}>{main}</Button></div>
      )}
      <ReasonDialog request={reason} onClose={() => setReason(null)} />
      <PrintDialogs print={print} />
    </div>
  )
}

export default function Page() {
  return <RoleGate roles={['super_admin', 'branch_admin']}><QuotationPage /></RoleGate>
}
