'use client'

// ใบเสนอราคา — list. Customer agrees → one press makes the draft bill.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Plus } from 'lucide-react'
import { RoleGate } from '@/components/auth/role-gate'
import { CompanyFilter } from '@/components/billing/company-filter'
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
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { QUOTATION_STATES, quotationState, type QuotationState } from '@/lib/billing/labels'
import { money } from '@/lib/billing/totals'
import type { Quotation } from '@/lib/billing/types'
import { thaiDateLabel } from '@/lib/format'

interface View extends Omit<StatusFilterTab, 'count'> { state: QuotationState | null }
const VIEWS: View[] = [
  { value: 'all', label: 'ทั้งหมด', state: null, always: true, activeBg: 'bg-blue-600', inactiveBg: 'bg-blue-50', inactiveLabel: 'text-blue-700', inactiveCount: 'text-blue-700' },
  { value: 'open', label: 'รอลูกค้าตอบ', state: 'open', always: true, activeBg: 'bg-amber-600', inactiveBg: 'bg-amber-50', inactiveLabel: 'text-amber-700', inactiveCount: 'text-amber-700' },
  { value: 'expired', label: 'เลยวันที่ใช้ได้', state: 'expired', activeBg: 'bg-red-600', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-700', inactiveCount: 'text-red-700' },
  { value: 'accepted', label: 'เปิดบิลแล้ว', state: 'accepted', activeBg: 'bg-green-600', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-700', inactiveCount: 'text-green-700' },
  { value: 'rejected', label: 'ลูกค้าไม่ตกลง', state: 'rejected', activeBg: 'bg-gray-600', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-600', inactiveCount: 'text-gray-700' },
  { value: 'void', label: 'ยกเลิก', state: 'void', activeBg: 'bg-gray-500', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-500', inactiveCount: 'text-gray-500' },
]

const COLUMNS: DataTableColumn<Quotation>[] = [
  { key: 'number', label: 'เลขที่', alwaysVisible: true, defaultWidth: 160, sortValue: (r) => r.number, render: (r) => <span className="num whitespace-nowrap font-medium">{r.number}</span> },
  {
    key: 'customer', label: 'ลูกค้า', alwaysVisible: true, grow: true, defaultWidth: 240, sortValue: (r) => r.customer.name,
    render: (r) => <div className="min-w-0"><div className="font-medium text-gray-900">{r.customer.name}</div>{r.title && <div className="text-gray-500">{r.title}</div>}</div>,
  },
  { key: 'branch', label: 'สาขา', defaultWidth: 130, sortValue: (r) => r.branchId, render: (r) => <BranchBadge branchId={r.branchId} size="sm" /> },
  { key: 'date', label: 'วันที่', defaultWidth: 110, sortValue: (r) => r.billDate, render: (r) => thaiDateLabel(r.billDate) },
  { key: 'due', label: 'ใช้ได้ถึง', defaultWidth: 110, sortValue: (r) => r.dueDate, render: (r) => r.dueDate ? thaiDateLabel(r.dueDate) : <span className="text-gray-400">—</span> },
  { key: 'total', label: 'ยอดรวม', align: 'right', defaultWidth: 130, sortValue: (r) => r.totalAmount, render: (r) => <span className="num font-semibold">{money(r.totalAmount)}</span> },
  {
    key: 'state', label: 'สถานะ', defaultWidth: 150, sortValue: quotationState,
    render: (r) => { const s = QUOTATION_STATES[quotationState(r)]; return <Pill tone={s.tone}>{s.label}</Pill> },
  },
  {
    key: 'actions', label: '', alwaysVisible: true, stopPropagation: true, sortable: false, defaultWidth: 110,
    render: (r) => (
      <RowActions>
        {r.status === 'open' && <RowAction kind="edit" href={`/billing/quotations/${r.id}/edit`} />}
        <RowAction kind="view" href={`/billing/quotations/${r.id}`} />
      </RowActions>
    ),
  },
]

function Quotations() {
  const router = useRouter()
  const { selectedBranchId } = useBranch()
  const company = useBillingCompany()
  const [view, setView] = useState('all')
  const [search, setSearch] = useState('')
  usePageRefresh()
  const { data, loading } = useAdminJson<{ rows: Quotation[] }>(`/api/admin/billing/quotations${selectedBranchId ? `?branchId=${selectedBranchId}` : ''}`)

  const q = search.trim().toLowerCase()
  const found = (data?.rows ?? []).filter((r) => company.inCompany({ companyId: r.invoiceCompanyId, branchId: r.branchId })
    && (!q || [r.number, r.customer.name, r.customer.phone, r.title].some((v) => v?.toLowerCase().includes(q))))
  const inView = (v: View) => (v.state ? found.filter((r) => quotationState(r) === v.state) : found)

  if (loading && !data) return <PageLoading />

  return (
    <div className="space-y-4">
      <PageHeader title="ใบเสนอราคา" description="ลูกค้าตกลงแล้วกดเปิดบิลต่อได้เลย ไม่ต้องกรอกใหม่" className="mb-0"
        action={<Button onClick={() => router.push('/billing/quotations/new')}><Plus className="h-5 w-5" /> สร้างใบเสนอราคา</Button>} />
      <StatusFilterTabs tabs={VIEWS.map((v) => ({ ...v, count: inView(v).length }))} value={view} onChange={setView} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <CompanyFilter company={company} />
        <SearchInput value={search} onChange={setSearch} placeholder="ค้นหาเลขที่ ชื่อ เบอร์โทร หรือเรื่อง" className="sm:max-w-md sm:flex-1" />
      </div>
      <DataTable
        storageKey="billing-quotations"
        columns={COLUMNS}
        data={inView(VIEWS.find((v) => v.value === view)!)}
        getRowId={(r) => r.id}
        refreshing={loading}
        pageSize={20}
        onRowClick={(r) => router.push(`/billing/quotations/${r.id}`)}
        rowClassName={(r) => (r.status === 'void' ? 'opacity-60' : '')}
        emptyIcon={FileText}
        emptyMessage="ยังไม่มีใบเสนอราคา"
      />
    </div>
  )
}

export default function Page() {
  return <RoleGate roles={['super_admin', 'branch_admin']}><Quotations /></RoleGate>
}
