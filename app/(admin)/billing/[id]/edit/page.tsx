'use client'

import { useParams } from 'next/navigation'
import { FileX } from 'lucide-react'
import { RoleGate } from '@/components/auth/role-gate'
import { BillForm, type BillFormOptions } from '@/components/billing/bill-form'
import { EmptyState } from '@/components/ui/empty-state'
import { PageLoading } from '@/components/ui/loading'
import { useAdminJson } from '@/hooks/useAdminJson'
import type { BillDetail } from '@/lib/billing/types'

function EditBill() {
  const { id } = useParams<{ id: string }>()
  const { data: options, loading: a } = useAdminJson<BillFormOptions>('/api/admin/billing/contacts')
  const { data: detail, loading: b } = useAdminJson<BillDetail>(`/api/admin/billing/bills/${id}`)
  if ((a && !options) || (b && !detail)) return <PageLoading />
  if (!options || !detail || detail.bill.status === 'void') return <EmptyState icon={FileX} title="แก้บิลนี้ไม่ได้" description="บิลถูกยกเลิกแล้วหรือไม่พบข้อมูล" />
  return <BillForm options={options} doc={{ ...detail.bill, number: detail.bill.billNumber }} issued={detail.bill.status === 'issued'} branchId={detail.bill.branchId} />
}

export default function Page() {
  return <RoleGate roles={['super_admin', 'branch_admin']}><EditBill /></RoleGate>
}
