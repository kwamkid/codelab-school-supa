'use client'

// "Which company?" in every accounting form. The person picks the company; the branch follows, and is asked only
// when that company has several branches they look after.

import { Field } from '@/components/ui/form-layout'
import { FormSelect } from '@/components/ui/form-select'
import type { CompanyOptions } from '@/lib/billing/types'

export interface CompanyPick { companyId: string; branchId: string }

/** Starting point: the top-bar branch, else the company chosen on the lists, else the only company. Several left = empty, so nobody issues for the wrong one. */
export function startCompany({ companies, branches }: CompanyOptions, branchId: string | null, companyId: string): CompanyPick {
  const usable = branches.filter((b) => companies.some((c) => c.id === b.companyId))
  const branch = usable.find((b) => b.id === branchId)
  if (branch) return { companyId: branch.companyId!, branchId: branch.id }
  const company = companies.find((c) => c.id === companyId) ?? (companies.length === 1 ? companies[0] : undefined)
  return company ? pickCompany({ companies, branches }, company.id, '') : { companyId: '', branchId: '' }
}

/** Keeps the branch when it belongs to the company; several to choose from = ask. */
export function pickCompany({ branches }: CompanyOptions, companyId: string, branchId: string): CompanyPick {
  const own = branches.filter((b) => b.companyId === companyId)
  return { companyId, branchId: own.find((b) => b.id === branchId)?.id ?? (own.length === 1 ? own[0].id : '') }
}

export function CompanyFields({ options, value, onChange, label, companyLocked, branchLocked, tried }: {
  options: CompanyOptions
  value: CompanyPick
  onChange: (v: CompanyPick) => void
  label: string
  companyLocked?: boolean
  branchLocked?: boolean
  tried: boolean
}) {
  const company = options.companies.find((c) => c.id === value.companyId)
  const own = options.branches.filter((b) => b.companyId === value.companyId)
  return (
    <>
      <Field label={label} required span={own.length > 1 ? undefined : 'full'} error={tried && !value.companyId ? 'เลือกบริษัท' : undefined}
        hint={company ? [company.taxId && `เลขผู้เสียภาษี ${company.taxId}`, company.vat ? 'จดทะเบียน VAT' : 'ไม่ได้จด VAT'].filter(Boolean).join(' · ') : undefined}>
        <FormSelect value={value.companyId} onValueChange={(id) => onChange(pickCompany(options, id, value.branchId))} disabled={companyLocked}
          placeholder="เลือกบริษัท" options={options.companies.map((c) => ({ value: c.id, label: c.name }))} />
      </Field>
      {own.length > 1 && (
        <Field label="สาขา" required error={tried && !value.branchId ? 'เลือกสาขา' : undefined}>
          <FormSelect value={value.branchId} onValueChange={(branchId) => onChange({ ...value, branchId })} disabled={branchLocked}
            placeholder="เลือกสาขา" options={own.map((b) => ({ value: b.id, label: b.name }))} />
        </Field>
      )}
    </>
  )
}
