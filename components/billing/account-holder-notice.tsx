import Link from 'next/link'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { wrongHolders } from '@/lib/billing/bank-holder'

/** Shown when the branch's bank account belongs to another company than the one on its papers. */
export function AccountHolderNotice({ companyName, accounts, link }: {
  companyName?: string | null
  accounts: { bankName: string; accountName: string }[]
  /** button to the settings page */
  link?: boolean
}) {
  const wrong = wrongHolders(companyName, accounts)
  if (!wrong.length) return null
  return (
    <Notice
      tone="red" icon={TriangleAlert} title="บัญชีรับเงินไม่ใช่ชื่อบริษัทที่ออกเอกสาร"
      action={link && <Button variant="outline" asChild><Link href="/settings/payment">แก้บัญชีรับเงิน</Link></Button>}
    >
      เอกสารออกในนาม {companyName?.trim()} แต่บัญชีที่ลูกค้าเห็นเป็นของ {wrong.map((a) => `${a.accountName.trim()} (${a.bankName})`).join(', ')}
    </Notice>
  )
}
