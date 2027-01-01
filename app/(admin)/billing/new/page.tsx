'use client'

// /billing/new · /billing/new?from=<bill id> = copy of an earlier bill (monthly billing)

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { RoleGate } from '@/components/auth/role-gate'
import { BillForm, type BillFormOptions } from '@/components/billing/bill-form'
import { PageLoading } from '@/components/ui/loading'
import { useBranch } from '@/contexts/BranchContext'
import { useAdminJson } from '@/hooks/useAdminJson'
import type { BillDetail } from '@/lib/billing/types'

function NewBill() {
  const from = useSearchParams().get('from')
  const { selectedBranchId } = useBranch()
  const { data: options } = useAdminJson<BillFormOptions>('/api/admin/billing/contacts')
  const { data: source, loading } = useAdminJson<BillDetail>(from ? `/api/admin/billing/bills/${from}` : null)
  if (!options || (from && loading && !source)) return <PageLoading />
  return <BillForm options={options} copyFrom={source?.bill} branchId={selectedBranchId} />
}

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <Suspense fallback={<PageLoading />}><NewBill /></Suspense>
    </RoleGate>
  )
}
