'use client'

// Puts the parent-app look on <html> while a portal page is open: colours of `.liff-theme` for sheets
// (portaled to <body>) + dialogs as bottom sheets on every screen (`app-sheets`) + pull to refresh of <body>.

import { useEffect, useRef, type ReactNode } from 'react'
import { PullToRefresh } from '@/components/layout/pull-to-refresh'
import { useAppShellViewport } from '@/hooks/useAppShellViewport'

export function LiffLook({ children }: { children: ReactNode }) {
  useAppShellViewport({ pinned: false, sheets: 'always' })
  // <body> is what scrolls (globals.css: html + body are both height 100% + overflow-x hidden, so
  // document.scrollingElement stays at 0 forever); PullToRefresh's effect runs after this render
  const scrollRef = useRef<HTMLElement>(null as unknown as HTMLElement)
  if (typeof document !== 'undefined' && !scrollRef.current) {
    scrollRef.current = document.body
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
