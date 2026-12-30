'use client'

// components/layout/app-fab.tsx — the page's ONE main action, floating above the bottom tabs (phone app shell only).
// Portal to body: <main>'s content is transformed while pulling to refresh, which would drag a fixed child along.

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { type LucideIcon } from 'lucide-react'

export function AppFab({ href, icon: Icon, label }: { href: string; icon: LucideIcon; label: string }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return createPortal(
    <Link href={href} className="app-fab m-pressable"><Icon />{label}</Link>,
    document.body,
  )
}
