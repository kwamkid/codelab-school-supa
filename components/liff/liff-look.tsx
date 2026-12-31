'use client'

// Puts the parent-app look on <html> while a portal page is open: colours of `.liff-theme` for sheets
// (portaled to <body>) + phone dialogs as bottom sheets (`app-sheets`) + pull to refresh of the document.

import { useEffect, useRef, type ReactNode } from 'react'
import { PullToRefresh } from '@/components/layout/pull-to-refresh'
import { useAppShellViewport } from '@/hooks/useAppShellViewport'

export function LiffLook({ children }: { children: ReactNode }) {
  useAppShellViewport({ pinned: false })
  // the document scrolls, not a box; children's effects (PullToRefresh) run after this render
  const scrollRef = useRef<HTMLElement>(null as unknown as HTMLElement)
  if (typeof document !== 'undefined' && !scrollRef.current) {
    scrollRef.current = document.scrollingElement as HTMLElement
  }
  useEffect(() => {
    document.documentElement.classList.add('liff-theme')
    return () => document.documentElement.classList.remove('liff-theme')
  }, [])
  return (
    <div className="liff-frame">
      <PullToRefresh scrollRef={scrollRef} />
      <div>{children}</div>
    </div>
  )
}
