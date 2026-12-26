'use client'

// Copy the trip form link: short https://app.codelabthailand.com/e/<code>, which
// redirects to the LIFF form (parents open it in LINE → /liff/trip/<id>).
// The link is posted in team LINE groups / sent to parents directly.

import { useState } from 'react'
import { toast } from 'sonner'
import { Check, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { copyTextAsync } from '@/components/ui/copy-button'
import { getTripFormUrl } from '@/lib/short-links'

/** Copy the trip's short form link; toasts the result. Shared by the button and the row menu. */
export async function copyTripFormLink(tripId: string): Promise<boolean> {
  const ok = await copyTextAsync(getTripFormUrl(tripId))
  if (ok) toast.success('คัดลอกลิงก์ฟอร์มแล้ว — วางในไลน์กรุ๊ปได้เลย')
  else toast.error('คัดลอกไม่สำเร็จ')
  return ok
}

/** compact = icon-only (table rows) with a tooltip */
export function TripLinkButton({ tripId, variant = 'default', compact = false }: { tripId: string; variant?: 'default' | 'outline'; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (!(await copyTripFormLink(tripId))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  const icon = copied ? <Check className="h-5 w-5" /> : <Link2 className="h-5 w-5" />
  if (compact) {
    return (
      <Tooltip label="คัดลอกลิงก์ฟอร์ม">
        <Button variant={variant} size="icon" onClick={copy} aria-label="คัดลอกลิงก์ฟอร์ม">{icon}</Button>
      </Tooltip>
    )
  }
  return (
    <Button variant={variant} onClick={copy}>
      {icon}<span className="ml-1">คัดลอกลิงก์ฟอร์ม</span>
    </Button>
  )
}
