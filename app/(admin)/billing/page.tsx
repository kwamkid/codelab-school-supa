'use client'

// บิลและรับเงิน — everything to collect in one list: bills to schools/companies + courses with a balance.

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, HandCoins, Plus } from 'lucide-react'
import { RoleGate } from '@/components/auth/role-gate'
import { CompanyFilter } from '@/components/billing/company-filter'
import { BillStatePill } from '@/components/billing/bill-state-pill'
import { ReceivePaymentDialog, paymentSavedToast, type ReceiveTarget } from '@/components/billing/receive-payment-dialog'
import PrintDialogs from '@/components/shared/print-dialogs'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { PageLoading } from '@/components/ui/loading'
import { PageHeader } from '@/components/ui/page-header'
import { Pill } from '@/components/ui/pill'
import { RowAction, RowActions } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { StatusFilterTabs, type StatusFilterTab } from '@/components/ui/status-filter-tabs'
import { useBranch } from '@/contexts/BranchContext'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useBillingCompany } from '@/hooks/useBillingCompany'
import { useDocumentPrint } from '@/hooks/useDocumentPrint'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { SOURCE_LINKS, SOURCE_PILLS, billState, type BillState } from '@/lib/billing/labels'
import { money } from '@/lib/billing/totals'
import type { BoardRow } from '@/lib/billing/types'
import { thaiDateLabel } from '@/lib/format'

const COLLECT: BillState[] = ['waiting', 'partial', 'overdue']

interface View extends Omit<StatusFilterTab, 'count' | 'subtitle'> { states: BillState[] | null; showLeft?: boolean }
const VIEWS: View[] = [
  { value: 'collect', label: 'ต้องเก็บเงิน', states: COLLECT, showLeft: true, always: true, activeBg: 'bg-amber-600', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-700', inactiveCount: 'text-amber-700' },
  { value: 'overdue', label: 'เกินกำหนด', states: ['overdue'], showLeft: true, activeBg: 'bg-red-600', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-700', inactiveCount: 'text-red-700' },
  { value: 'draft', label: 'ร่าง', states: ['draft'], activeBg: 'bg-gray-600', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-600', inactiveCount: 'text-gray-700' },
  { value: 'paid', label: 'ชำระครบ', states: ['paid'], activeBg: 'bg-green-600', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-700', inactiveCount: 'text-green-700' },
  { value: 'void', label: 'ยกเลิก', states: ['void'], activeBg: 'bg-gray-500', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-500', inactiveCount: 'text-gray-500' },
  { value: 'all', label: 'ทั้งหมด', states: null, always: true, activeBg: 'bg-blue-600', inactiveBg: 'bg-blue-50', inactiveLabel: 'text-blue-700', inactiveCount: 'text-blue-700' },
]

const left = (r: BoardRow) => r.total - r.paid
const sumLeft = (rows: BoardRow[]) => rows.reduce((s, r) => s + left(r), 0)

const boardColumns = (receive: (r: BoardRow) => void): DataTableColumn<BoardRow>[] => [
  {
    key: 'number', label: 'เลขที่', alwaysVisible: true, defaultWidth: 180, sortValue: (r) => r.number ?? '',
    render: (r) => SOURCE_PILLS[r.source] ? <Pill tone={SOURCE_PILLS[r.source]!.tone}>{SOURCE_PILLS[r.source]!.label}</Pill> : r.number ? <span className="num whitespace-nowrap font-medium">{r.number}</span> : <span className="text-gray-400">ยังไม่มีเลข</span>,
  },
  {
    key: 'customer', label: 'ลูกค้า', alwaysVisible: true, grow: true, defaultWidth: 240, sortValue: (r) => r.customer,
    render: (r) => <div className="min-w-0"><div className="font-medium text-gray-900">{r.customer}</div>{r.detail && <div className="text-gray-500">{r.detail}</div>}</div>,
  },
  { key: 'branch', label: 'สาขา', defaultWidth: 130, sortValue: (r) => r.branchId, render: (r) => <BranchBadge branchId={r.branchId} size="sm" /> },
  { key: 'date', label: 'วันที่', defaultWidth: 110, sortValue: (r) => r.date, render: (r) => thaiDateLabel(r.date) },
  { key: 'due', label: 'ครบกำหนด', defaultWidth: 110, sortValue: (r) => r.dueDate, render: (r) => r.dueDate ? thaiDateLabel(r.dueDate) : <span className="text-gray-400">—</span> },
  { key: 'total', label: 'ยอดรวม', align: 'right', defaultWidth: 120, sortValue: (r) => r.total, render: (r) => <span className="num">{money(r.total)}</span> },
  { key: 'left', label: 'คงเหลือ', align: 'right', defaultWidth: 120, sortValue: left, render: (r) => <span className="num font-semibold">{r.status === 'void' ? '—' : money(left(r))}</span> },
  { key: 'state', label: 'สถานะ', defaultWidth: 120, sortValue: (r) => billState(r), render: (r) => <BillStatePill bill={r} /> },
  {
    key: 'actions', label: '', alwaysVisible: true, stopPropagation: true, sortable: false, defaultWidth: 110,
    render: (r) => (
      <RowActions>
        {COLLECT.includes(billState(r)) && <RowAction icon={HandCoins} label="รับเงิน" tone="success" onClick={() => receive(r)} />}
        <RowAction kind="view" href={SOURCE_LINKS[r.source](r)} />
      </RowActions>
    ),
  },
]

function BillingBoard() {
  const router = useRouter()
  const { selectedBranchId } = useBranch()
  const print = useDocumentPrint()
  const company = useBillingCompany()
  const [view, setView] = useState('collect')
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<ReceiveTarget | null>(null)
  usePageRefresh()
  const { data, loading, reload } = useAdminJson<{ rows: BoardRow[] }>(`/api/admin/billing${selectedBranchId ? `?branchId=${selectedBranchId}` : ''}`)

  const q = search.trim().toLowerCase()
  const rows = (data?.rows ?? []).filter(company.inCompany)
  const found = q ? rows.filter((r) => [r.number, r.customer, r.phone, r.detail].some((v) => v?.toLowerCase().includes(q))) : rows

  const inView = (v: View) => (v.states ? found.filter((r) => v.states!.includes(billState(r))) : found)
  const tabs: StatusFilterTab[] = VIEWS.map((v) => {
    const rows = inView(v)
    return { ...v, count: rows.length, subtitle: v.showLeft ? `${money(sumLeft(rows))} บาท` : undefined }
  })
  const columns = useMemo(() => boardColumns((r) => setTarget({
    source: r.source, id: r.id, branchId: r.branchId, total: r.total, paid: r.paid,
    title: [r.number, r.customer, r.detail].filter(Boolean).join(' · '),
    depositAmount: r.depositAmount, netAmount: r.netAmount, whtRate: r.whtRate,
  })), [])

  if (loading && !data) return <PageLoading />

  return (
    <div className="space-y-4">
      <PageHeader
        title="บิลและรับเงิน"
        description="บิลที่เปิดให้โรงเรียนหรือบริษัท ค่าเรียน และค่าทริปแข่งที่ยังค้างชำระ"
        className="mb-0"
        action={<Button onClick={() => router.push('/billing/new')}><Plus className="h-5 w-5" /> เปิดบิล</Button>}
      />
      <StatusFilterTabs tabs={tabs} value={view} onChange={setView} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <CompanyFilter company={company} />
        <SearchInput value={search} onChange={setSearch} placeholder="ค้นหาชื่อ เบอร์โทร หรือเลขที่บิล" className="sm:max-w-md sm:flex-1" />
      </div>
      <DataTable
        storageKey="billing-board"
        columns={columns}
        data={inView(VIEWS.find((v) => v.value === view)!)}
        getRowId={(r) => `${r.source}:${r.id}`}
        refreshing={loading}
        pageSize={20}
        onRowClick={(r) => router.push(SOURCE_LINKS[r.source](r))}
        emptyIcon={FileText}
        emptyMessage={view === 'collect' ? 'ไม่มียอดค้างเก็บ' : 'ไม่มีรายการ'}
      />
      <ReceivePaymentDialog target={target} onClose={() => setTarget(null)} onDone={(r) => { paymentSavedToast(r, print.printPapers); reload() }} />
      <PrintDialogs print={print} />
    </div>
  )
}

export default function Page() {
  return <RoleGate roles={['super_admin', 'branch_admin']}><BillingBoard /></RoleGate>
}
