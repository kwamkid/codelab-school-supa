'use client'

// One "คัดลอก" button for the whole app (owner 2026-12-10: copy a hotel's Chinese name to search Amap/Agoda).
// Copy icon → green check for 1.5 s. Works inside the LINE in-app browser too: falls back to a hidden
// textarea + execCommand when navigator.clipboard is blocked. Stops the click so it can sit inside a
// clickable row / radio card without selecting it.

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { tr } from '@/lib/i18n/core'

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.className = 'copy-fallback'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}

/**
 * Copy text that is still being fetched (e.g. a short link from the API).
 * Safari drops the click's permission once we await, so hand the clipboard a
 * pending ClipboardItem when supported; otherwise await then copy.
 */
export async function copyTextAsync(text: Promise<string>): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })])
      return true
    }
  } catch {
    // fall through to the plain path
  }
  return copyText(await text)
}

export function CopyButton({ text, label = tr('คัดลอก'), size = 'sm', variant = 'outline', className }: {
  text: string
  label?: string
  size?: 'sm' | 'default'
  variant?: 'outline' | 'ghost' | 'secondary'
  className?: string
}) {
  const [done, setDone] = useState(false)
  const run = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (await copyText(text)) {
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    } else {
      toast.error(tr('คัดลอกไม่ได้ ลองกดค้างที่ข้อความแทน'))
    }
  }
  return (
    <Button type="button" variant={variant} size={size} onClick={run} className={className}>
      {done ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
      {done ? tr('คัดลอกแล้ว') : label}
    </Button>
  )
}
