'use client'

/**
 * Pull down to refresh, like a phone app — touch devices, installed app and browser alike.
 * Box-scroll version of the shared aoo behaviour (aoo-techstack/pwa-push/PULL-TO-REFRESH.md): the page follows
 * the finger at half speed, the logo turns in the gap · 64px + release = refresh · ≥ 1 s · gives up after 10 s.
 * Living refresh: the content after the gap pulses while loading, then fades in — so this must stay the FIRST
 * child of the scrolling box (`scrollRef`), with the content as its sibling.
 * What a refresh does: page called usePageRefresh() → its data is re-read in place · otherwise a reload.
 * Never starts: scrolled down · dialog/menu open · in a text field · sideways · two fingers · inside
 * `data-ptr-ignore` (chat messages) · a reload that would throw away something typed.
 * Look: `.ptr-*` in globals.css.
 */
import { useEffect, useRef, useState, type RefObject } from 'react'
import Image from 'next/image'
import { useQueryClient } from '@tanstack/react-query'
import { canRefreshInPlace, refreshParts } from '@/hooks/usePageRefresh'
import { hasDraft } from '@/components/ui/stale-page-overlay'

const TRIGGER_PX = 64
const MAX_PX = 110
const RESISTANCE = 0.5
const MIN_SPIN_MS = 1000
const REVEAL_MS = 400
const GIVE_UP_MS = 10_000
const RELOAD_FLAG = 'app-ptr-done'
const OPEN_LAYER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-floating-panel]'
/** the menu badges listen to these (app/(admin)/layout.tsx) */
const COUNT_EVENTS = ['makeup-changed', 'trial-booking-changed', 'followups-changed', 'vex-practices-changed']

type Phase = 'idle' | 'pull' | 'ready' | 'refreshing' | 'done'

export function PullToRefresh({ scrollRef }: { scrollRef: RefObject<HTMLElement> }) {
  const queryClient = useQueryClient()
  const gapRef = useRef<HTMLDivElement>(null)
  const busyRef = useRef(false)
  const [phase, setPhase] = useState<Phase>('idle')

  // a pull that reloaded the page: the new page fades in too
  useEffect(() => {
    if (!sessionStorage.getItem(RELOAD_FLAG)) return
    sessionStorage.removeItem(RELOAD_FLAG)
    setPhase('done')
  }, [])
  useEffect(() => {
    if (phase !== 'done') return
    const id = window.setTimeout(() => setPhase('idle'), REVEAL_MS)
    return () => window.clearTimeout(id)
  }, [phase])

  useEffect(() => {
    const box = scrollRef.current
    if (!box || !window.matchMedia('(pointer: coarse)').matches) return

    const setGap = (px: number) => gapRef.current?.style.setProperty('--pull', String(px))
    const g = { x: 0, y: 0, dist: 0, on: false }

    const canPullFrom = (target: EventTarget | null): boolean => {
      if (box.scrollTop > 0 || document.querySelector(OPEN_LAYER)) return false
      const el = target instanceof Element ? target : null
      if (el?.closest('input, textarea, [contenteditable], [data-ptr-ignore]')) return false
      for (let n = el; n && n !== box; n = n.parentElement) {
        if (n.scrollTop > 0 || getComputedStyle(n).touchAction === 'none') return false
      }
      return canRefreshInPlace() || !hasDraft()
    }
    const cancel = () => {
      g.on = false
      g.dist = 0
      if (busyRef.current) return
      setGap(0)
      setPhase('idle')
    }
    const onStart = (e: TouchEvent) => {
      if (g.on) return cancel() // second finger = pinch
      if (busyRef.current || e.touches.length !== 1 || !canPullFrom(e.target)) return
      Object.assign(g, { x: e.touches[0].clientX, y: e.touches[0].clientY, dist: 0, on: true })
    }
    const onMove = (e: TouchEvent) => {
      if (!g.on) return
      const dy = e.touches[0].clientY - g.y
      const dx = Math.abs(e.touches[0].clientX - g.x)
      if (g.dist === 0 && (dy <= 0 || dx > dy)) {
        if (dy < 0 || dx > 8) g.on = false // scrolling up or swiping sideways: not ours
        return
      }
      if (e.defaultPrevented || box.scrollTop > 0) return cancel()
      if (e.cancelable) e.preventDefault() // no iOS bounce under the gap
      g.dist = Math.min(MAX_PX, Math.max(0, dy) * RESISTANCE)
      setGap(g.dist)
      setPhase(g.dist >= TRIGGER_PX ? 'ready' : 'pull')
    }
    const onEnd = () => {
      if (!g.on) return
      if (g.dist < TRIGGER_PX) return cancel()
      g.on = false
      g.dist = 0
      busyRef.current = true
      setGap(TRIGGER_PX)
      setPhase('refreshing')
      if (!canRefreshInPlace()) {
        sessionStorage.setItem(RELOAD_FLAG, '1')
        window.location.reload()
        return
      }
      COUNT_EVENTS.forEach((name) => window.dispatchEvent(new Event(name)))
      const wait = (ms: number) => new Promise<void>((r) => { window.setTimeout(r, ms) })
      const work = Promise.allSettled([refreshParts(), queryClient.refetchQueries({ type: 'active' })])
      Promise.all([Promise.race([work, wait(GIVE_UP_MS)]), wait(MIN_SPIN_MS)]).then(() => {
        busyRef.current = false
        setGap(0)
        setPhase('done')
      })
    }

    box.addEventListener('touchstart', onStart, { passive: true })
    box.addEventListener('touchmove', onMove, { passive: false })
    box.addEventListener('touchend', onEnd)
    box.addEventListener('touchcancel', cancel) // iOS took the gesture over
    return () => {
      box.removeEventListener('touchstart', onStart)
      box.removeEventListener('touchmove', onMove)
      box.removeEventListener('touchend', onEnd)
      box.removeEventListener('touchcancel', cancel)
    }
  }, [scrollRef, queryClient])

  return (
    <div ref={gapRef} className="ptr-gap print:hidden" data-phase={phase} aria-hidden={phase !== 'refreshing'}>
      <Image src="/logo-just-logo.svg" alt="" width={40} height={40} className="ptr-mark" />
    </div>
  )
}
