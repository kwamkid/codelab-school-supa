'use client'

// components/layout/page-slide.tsx — phone app shell: going into a page slides it in from the right,
// going up slides it from the left, switching tabs fades. Wraps every admin page once (admin layout), so
// links and router.push need nothing. The direction is read from the path depth and put on <html data-nav>
// for the rules in globals.css. Desktop: no animation. Browser back/swipe has the browser's own.

import { ViewTransition, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useIsAppShell } from '@/hooks/useMediaQuery'

function direction(from: string, to: string): 'forward' | 'back' | 'fade' {
  if (to.startsWith(from + '/')) return 'forward'
  if (from.startsWith(to + '/')) return 'back'
  const diff = to.split('/').length - from.split('/').length
  return diff > 0 ? 'forward' : diff < 0 ? 'back' : 'fade'
}

export function PageSlide({ pathname, children }: { pathname: string; children: ReactNode }) {
  const isPhone = useIsAppShell()
  const last = useRef(pathname)

  useLayoutEffect(() => {
    if (last.current === pathname) return
    document.documentElement.dataset.nav = direction(last.current, pathname)
    last.current = pathname
  }, [pathname])

  const cls = isPhone ? 'app-slide' : 'none'
  return (
    <ViewTransition key={pathname} enter={cls} exit={cls} update="none" default="none">
      {children}
    </ViewTransition>
  )
}
