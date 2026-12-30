'use client'

// hooks/useMediaQuery.ts — for work that should only RUN on one layout (extra queries, a second list).
// Pure show/hide stays in CSS (`lg:hidden` / `hidden lg:block`).

import { useCallback, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const mq = window.matchMedia(query)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}

/** the phone app shell (bottom tabs) is on — same breakpoint as Tailwind `lg` */
export const useIsAppShell = () => useMediaQuery('(max-width: 1023px)')
