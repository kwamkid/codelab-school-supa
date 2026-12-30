'use client'

// hooks/useAppBack.ts — the phone top bar's back arrow. The installed app has no browser back button:
// go back in history when we came from another page of the app, otherwise (opened from a push, a link
// or after a reload) up to `fallback`, so the arrow always leads somewhere.

import { useCallback, useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'

export function useAppBack(fallback: string) {
  const router = useRouter()
  const pathname = usePathname()
  const trail = useRef<string[]>([])

  useEffect(() => {
    const t = trail.current
    if (t[t.length - 1] === pathname) return
    if (t[t.length - 2] === pathname) t.pop()
    else t.push(pathname)
  }, [pathname])

  return useCallback(() => {
    if (trail.current.length > 1) router.back()
    else router.replace(fallback)
  }, [router, fallback])
}
