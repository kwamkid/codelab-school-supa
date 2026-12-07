'use client'

// Copy the LIFF link of a trip form (parents open it in LINE → /liff/trip/<id>).
// The link is posted in team LINE groups / sent to parents directly.

import { useState } from 'react'
import { toast } from 'sonner'
import { Check, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { parentLiffUrl } from '@/lib/line/liff-id'

export const tripFormUrl = (tripId: string) => parentLiffUrl(`/trip/${tripId}`)

/** compact = icon-only (table rows) with a tooltip */
export function TripLinkButton({ tripId, variant = 'default', compact = false }: { tripId: string; variant?: 'default' | 'outline'; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tripFormUrl(tripId))
      setCopied(true)
      toast.success('คัดลอกลิงก์ฟอร์มแล้ว — วางในไลน์กรุ๊ปได้เลย')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('คัดลอกไม่สำเร็จ')
    }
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
