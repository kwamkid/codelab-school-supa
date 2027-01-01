'use client'

// Which company the accounting pages show. One choice for all of them, kept on this device.
// A branch picked in the top bar already means one company, so the choice only counts when looking at all branches.

import { useCallback, useEffect, useState } from 'react'
import { useBranch } from '@/contexts/BranchContext'
import { useAdminJson } from '@/hooks/useAdminJson'
import type { CompanyOptions } from '@/lib/billing/types'

const KEY = 'billing:company'

export function useBillingCompany() {
  const { selectedBranchId } = useBranch()
  const { data } = useAdminJson<CompanyOptions>('/api/admin/billing/companies')
  const [picked, setPicked] = useState('')
  useEffect(() => { setPicked(localStorage.getItem(KEY) ?? '') }, [])

  const companies = data?.companies ?? []
  const choosing = companies.length > 1 && !selectedBranchId
  const companyId = choosing && companies.some((c) => c.id === picked) ? picked : ''

  const setCompanyId = useCallback((id: string) => { setPicked(id); localStorage.setItem(KEY, id) }, [])
  const ofBranch = (branchId: string) => data?.branches.find((b) => b.id === branchId)?.companyId
  /** rows without their own company belong to the company of their branch */
  const inCompany = (r: { companyId?: string | null; branchId: string }) => !companyId || (r.companyId ?? ofBranch(r.branchId)) === companyId

  return { ready: !!data, companies, companyId, setCompanyId, choosing, inCompany }
}
