'use client'

// components/layout/app-fab.tsx — the page's ONE main action, floating above the bottom tabs (phone app shell only).
// `href` = go to a page, `onClick` = open a dialog on this page.
// Portal to body: <main>'s content is transformed while pulling to refresh, which would drag a fixed child along.

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { type LucideIcon } from 'lucide-react'

type AppFabProps = { icon: LucideIcon; label: string } & (
  | { href: string; onClick?: never }
  | { onClick: () => void; href?: never }
)

export function AppFab({ href, onClick, icon: Icon, label }: AppFabProps) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return createPortal(
    href
      ? <Link href={href} className="app-fab m-pressable"><Icon />{label}</Link>
      : <button type="button" onClick={onClick} className="app-fab m-pressable"><Icon />{label}</button>,
    document.body,
  )
}
