'use client'

import { FormSelect } from '@/components/ui/form-select'
import type { useBillingCompany } from '@/hooks/useBillingCompany'

const ALL = 'all'

/** Company picker above every accounting list. Nothing to pick = nothing shown. */
export function CompanyFilter({ company }: { company: ReturnType<typeof useBillingCompany> }) {
  if (!company.choosing) return null
  return (
    <FormSelect
      value={company.companyId || ALL}
      onValueChange={(v) => company.setCompanyId(v === ALL ? '' : v)}
      options={[{ value: ALL, label: 'ทุกบริษัท' }, ...company.companies.map((c) => ({ value: c.id, label: c.name }))]}
      className="sm:w-72"
    />
  )
}
