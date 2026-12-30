'use client'

// hooks/usePageRefresh.ts — what "pull to refresh" does on a page (components/layout/pull-to-refresh.tsx).
//   • usePageRefresh(fn?)  — call once in a page that can re-read ALL its data without a reload.
//                            React Query data and useAdminJson() refresh by themselves; pass `fn` for the rest.
//   • useRefreshPart(fn)   — a component / hook inside such a page that loads its own data.
//   • useRefreshTick()     — same, as a number to put in a loading effect's deps.
// A page without usePageRefresh() is reloaded instead, so it never shows half-old data.

import { useEffect, useRef, useState } from 'react'

type Refresher = () => unknown

const parts = new Set<Refresher>()
let pages = 0

export function useRefreshPart(fn?: Refresher) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const run: Refresher = () => ref.current?.()
    parts.add(run)
    return () => { parts.delete(run) }
  }, [])
}

export function usePageRefresh(fn?: Refresher) {
  useRefreshPart(fn)
  useEffect(() => {
    pages += 1
    return () => { pages -= 1 }
  }, [])
}

export function useRefreshTick(): number {
  const [tick, setTick] = useState(0)
  useRefreshPart(() => setTick((t) => t + 1))
  return tick
}

export const canRefreshInPlace = () => pages > 0

export const refreshParts = () => Promise.allSettled(Array.from(parts, async (run) => run()))
