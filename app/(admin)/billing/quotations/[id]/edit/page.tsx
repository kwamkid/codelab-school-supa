'use client'

import { useParams } from 'next/navigation'
import { FileX } from 'lucide-react'
import { RoleGate } from '@/components/auth/role-gate'
import { BillForm, type BillFormOptions } from '@/components/billing/bill-form'
import { EmptyState } from '@/components/ui/empty-state'
import { PageLoading } from '@/components/ui/loading'
import { useAdminJson } from '@/hooks/useAdminJson'
import type { QuotationDetail } from '@/lib/billing/types'

function EditQuotation() {
  const { id } = useParams<{ id: string }>()
  const { data: options, loading: a } = useAdminJson<BillFormOptions>('/api/admin/billing/contacts')
  const { data: detail, loading: b } = useAdminJson<QuotationDetail>(`/api/admin/billing/quotations/${id}`)
  if ((a && !options) || (b && !detail)) return <PageLoading />
  if (!options || !detail || detail.quotation.status !== 'open') {
    return <EmptyState icon={FileX} title="แก้ใบเสนอราคานี้ไม่ได้" description="ใบนี้ปิดไปแล้ว ให้คัดลอกเป็นใบใหม่แทน" />
  }
  return <BillForm kind="quotation" options={options} doc={detail.quotation} issued branchId={detail.quotation.branchId} />
}

export default function Page() {
  return <RoleGate roles={['super_admin', 'branch_admin']}><EditQuotation /></RoleGate>
}
