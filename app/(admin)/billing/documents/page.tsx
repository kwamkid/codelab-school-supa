'use client'

// เอกสารที่ออกแล้ว — receipts, tax invoices, credit notes and refund notes in one page (?kind=…)

import { Suspense, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FileText, Printer, UserPen } from 'lucide-react'
import { RoleGate } from '@/components/auth/role-gate'
import AddBillingInfoDialog from '@/components/invoices/add-billing-info-dialog'
import PrintDialogs from '@/components/shared/print-dialogs'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { PageLoading } from '@/components/ui/loading'
import { PageHeader } from '@/components/ui/page-header'
import { Pill } from '@/components/ui/pill'
import { RowAction, RowActions } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useBranch } from '@/contexts/BranchContext'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useDocumentPrint } from '@/hooks/useDocumentPrint'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { DOCUMENT_KINDS, SOURCE_LINKS } from '@/lib/billing/labels'
import { money } from '@/lib/billing/totals'
import type { DocumentKind, DocumentRow } from '@/lib/billing/types'
import { bangkokParts, bangkokToday, thaiDateLabel } from '@/lib/format'

const KINDS = Object.keys(DOCUMENT_KINDS) as DocumentKind[]
const sourceOf = (r: DocumentRow) => (r.billId ? SOURCE_LINKS.bill(r.billId) : r.enrollmentId ? SOURCE_LINKS.enrollment(r.enrollmentId) : null)

const documentColumns = (kind: DocumentKind, print: (ids: string[]) => void, addTaxInfo: (r: DocumentRow) => void): DataTableColumn<DocumentRow>[] => [
  { key: 'number', label: 'เลขที่', alwaysVisible: true, defaultWidth: 160, sortValue: (r) => r.number, render: (r) => <span className="num font-medium">{r.number}</span> },
  { key: 'date', label: 'วันที่ออก', defaultWidth: 110, sortValue: (r) => r.issuedAt, render: (r) => thaiDateLabel(bangkokParts(r.issuedAt).date) },
  {
    key: 'customer', label: 'ลูกค้า', alwaysVisible: true, grow: true, defaultWidth: 220, sortValue: (r) => r.customer,
    render: (r) => <div className="min-w-0"><div className="font-medium text-gray-900">{r.customer}</div>{r.taxId && <div className="num text-gray-500">{r.taxId}</div>}</div>,
  },
  { key: 'branch', label: 'สาขา', defaultWidth: 130, sortValue: (r) => r.branchId, render: (r) => <BranchBadge branchId={r.branchId} size="sm" /> },
  {
    key: 'total', label: 'ยอดเงิน', align: 'right', defaultWidth: 120, sortValue: (r) => r.total, render: (r) => <span className="num font-semibold">{money(r.total)}</span>,
    footer: (rows) => <span className="num">{money(rows.filter((r) => r.status !== 'void').reduce((s, r) => s + r.total, 0))}</span>,
  },
  ...(kind === 'receipt' || kind === 'refund-note' ? [] : [{
    key: 'vat', label: 'VAT', align: 'right', defaultWidth: 100, sortValue: (r) => r.vat, render: (r) => <span className="num">{money(r.vat)}</span>,
    footer: (rows) => <span className="num">{money(rows.filter((r) => r.status !== 'void').reduce((s, r) => s + r.vat, 0))}</span>,
  } satisfies DataTableColumn<DocumentRow>]),
  {
    key: 'status', label: 'สถานะ', defaultWidth: 170, sortValue: (r) => r.status,
    render: (r) => (
      <div className="flex flex-wrap items-center gap-1">
        {r.status === 'void' ? <Pill tone="gray">ยกเลิก</Pill> : <Pill tone="green">ใช้งาน</Pill>}
        {r.replacedBy && <span className="text-gray-500">แทนด้วย <span className="num">{r.replacedBy}</span></span>}
        {r.creditNotes && <Pill tone="red">ลดหนี้ <span className="num">{r.creditNotes}</span></Pill>}
      </div>
    ),
  },
  ...(kind === 'tax-invoice' ? [] : [{
    key: 'note', label: 'หมายเหตุ', defaultWidth: 200, sortable: false, render: (r) => r.note || <span className="text-gray-400">—</span>,
  } satisfies DataTableColumn<DocumentRow>]),
  {
    key: 'actions', label: '', alwaysVisible: true, stopPropagation: true, sortable: false, defaultWidth: 110,
    render: (r) => (
      <RowActions>
        {kind === 'tax-invoice' && r.status === 'active' && !r.taxId && !r.creditNotes && (
          <RowAction icon={UserPen} label="ใส่ข้อมูลผู้เสียภาษี" onClick={() => addTaxInfo(r)} />
        )}
        <RowAction icon={Printer} label="พิมพ์" onClick={() => print([r.id])} />
      </RowActions>
    ),
  },
]

function Documents() {
  const router = useRouter()
  const wanted = useSearchParams().get('kind') as DocumentKind | null
  const kind = wanted && KINDS.includes(wanted) ? wanted : 'tax-invoice'
  const { selectedBranchId } = useBranch()
  const print = useDocumentPrint()
  const { printPapers } = print
  const [range, setRange] = useState(() => ({ from: `${bangkokToday().slice(0, 7)}-01`, to: bangkokToday() }))
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [taxFor, setTaxFor] = useState<DocumentRow | null>(null)
  usePageRefresh()

  const qs = new URLSearchParams({ kind, ...range })
  if (selectedBranchId) qs.set('branchId', selectedBranchId)
  const { data, loading, reload } = useAdminJson<{ rows: DocumentRow[] }>(`/api/admin/billing/documents?${qs}`)

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = data?.rows ?? []
    return q ? all.filter((r) => [r.number, r.customer, r.phone, r.taxId].some((v) => v?.toLowerCase().includes(q))) : all
  }, [data, search])
  const columns = useMemo(() => documentColumns(kind, (ids) => printPapers(kind, ids), setTaxFor), [kind, printPapers])
  // only papers still in the list: filters may have changed since they were ticked
  const printable = rows.filter((r) => picked.has(r.id)).map((r) => r.id)

  return (
    <div className="space-y-4">
      <PageHeader
        title="เอกสารที่ออกแล้ว"
        className="mb-0"
        action={printable.length > 0 && <Button onClick={() => printPapers(kind, printable)}><Printer className="h-4 w-4" /> พิมพ์ที่เลือก ({printable.length})</Button>}
      />
      <Tabs value={kind} onValueChange={(k) => { setPicked(new Set()); router.replace(`/billing/documents?kind=${k}`) }}>
        <TabsList variant="line">{KINDS.map((k) => <TabsTrigger key={k} value={k}>{DOCUMENT_KINDS[k].label}</TabsTrigger>)}</TabsList>
      </Tabs>
      <div className="flex flex-col gap-3 sm:flex-row">
        <DateRangePicker value={range} onChange={(r) => { if (r) setRange(r) }} className="sm:w-72" />
        <SearchInput value={search} onChange={setSearch} placeholder="ค้นหาเลขที่ ชื่อ เบอร์โทร หรือเลขผู้เสียภาษี" className="sm:max-w-md sm:flex-1" />
      </div>
      <DataTable
        key={kind}
        storageKey={`billing-documents-${kind}`}
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        loading={loading && !data}
        refreshing={loading}
        pageSize={50}
        selectedIds={picked}
        onSelectionChange={setPicked}
        rowClassName={(r) => (r.status === 'void' ? 'opacity-60' : '')}
        onRowClick={(r) => { const to = sourceOf(r); if (to) router.push(to) }}
        emptyIcon={FileText}
        emptyMessage={`ไม่มี${DOCUMENT_KINDS[kind].label}ในช่วงนี้`}
      />
      {taxFor && (
        <AddBillingInfoDialog
          open
          onOpenChange={(open) => { if (!open) setTaxFor(null) }}
          invoice={{ id: taxFor.id, customer_name: taxFor.customer }}
          onSuccess={(newId) => { setTaxFor(null); reload(); printPapers('tax-invoice', [newId]) }}
        />
      )}
      <PrintDialogs print={print} />
    </div>
  )
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <Suspense fallback={<PageLoading />}><Documents /></Suspense>
    </RoleGate>
  )
}
