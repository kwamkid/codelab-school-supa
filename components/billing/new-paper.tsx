'use client'

// "New" page of every paper (bill · quotation · tax invoice · receipt · deposit). ?from=<id> = copy an earlier one of the same kind.

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { RoleGate } from '@/components/auth/role-gate'
import { BillForm, type BillFormOptions } from '@/components/billing/bill-form'
import { PageLoading } from '@/components/ui/loading'
import { useBranch } from '@/contexts/BranchContext'
import { useAdminJson } from '@/hooks/useAdminJson'
import { useBillingCompany } from '@/hooks/useBillingCompany'
import type { BillDetail, FormKind, QuotationDetail } from '@/lib/billing/types'

function Form({ kind }: { kind: FormKind }) {
  const from = useSearchParams().get('from')
  const { selectedBranchId } = useBranch()
  const { companyId, ready } = useBillingCompany()
  const { data: options } = useAdminJson<BillFormOptions>('/api/admin/billing/contacts')
  const path = kind === 'quotation' ? 'quotations' : 'bills'
  const { data: source, loading } = useAdminJson<Partial<BillDetail & QuotationDetail>>(from ? `/api/admin/billing/${path}/${from}` : null)
  if (!options || !ready || (from && loading && !source)) return <PageLoading />
  return <BillForm kind={kind} options={options} copyFrom={source?.bill ?? source?.quotation} branchId={selectedBranchId} companyId={companyId} />
}

export function NewPaperPage({ kind }: { kind: FormKind }) {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <Suspense fallback={<PageLoading />}><Form key={kind} kind={kind} /></Suspense>
    </RoleGate>
  )
}
