'use client'

// An app shown on ONE phone (or computer): the frame stays on screen while the parent scrolls down, and each step slides the
// next screen + its caption in (owner 1 Jan 2027). Arrows and a sideways swipe do the same. A slide always runs
// to the end by itself: the scroll only picks WHICH screen, so it never rests half-way between two.
// Only numbers are written here (--tour-x, --device-scale); the look is `.app-tour*` in globals.css + DeviceFrame.

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DEVICE_SIZE, DeviceFrame, type DeviceKind } from '@/components/ui/device-frame'
import type { AppShot } from '@/lib/liff-apps'
import { tr } from '@/lib/i18n/parent'

const MAX_SCALE = 0.72
const SHOT_SIZE: Record<DeviceKind, { width: number; height: number }> = {
  phone: { width: 780, height: 1696 },
  computer: { width: 1536, height: 960 },
}

/** Free height under the frame that `below` needs; less than that = it follows after the pictures */
const BELOW_MIN = 250

export function AppTour({ name, shots, device = 'phone', below }: {
  name: string
  shots: AppShot[]
  device?: DeviceKind
  /** something to try, in the empty space under a computer */
  below?: React.ReactNode
}) {
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const [at, setAt] = useState(0)
  const last = shots.length - 1
  const [belowAt, setBelowAt] = useState<'stage' | 'after' | null>(null)

  // screen asked for by arrow / swipe: the scroll position catches up without choosing another one on the way
  const asked = useRef<number | null>(null)

  const position = () => {
    const step = root.current?.querySelector<HTMLElement>('.app-tour-step')?.offsetHeight || 1
    const scrolled = -(root.current?.getBoundingClientRect().top ?? 0)
    return { step, scrolled, index: Math.min(last, Math.max(0, Math.round(scrolled / step))) }
  }
  const show = (i: number) => {
    stage.current?.style.setProperty('--tour-x', String(i))
    setAt(i)
  }
  const follow = () => {
    const { index } = position()
    if (asked.current !== null && asked.current !== index) return
    asked.current = null
    show(index)
  }
  const go = (i: number) => {
    if (i < 0 || i > last) return
    const { step, scrolled } = position()
    asked.current = i
    show(i)
    // phone already pinned → the jump is invisible; else bring it into place
    document.body.scrollBy({ top: i * step - scrolled, behavior: scrolled >= 0 ? 'instant' : 'smooth' })
  }
  const followRef = useRef(follow)
  followRef.current = follow

  useEffect(() => {
    let frame = 0
    let width = 0
    const fit = () => {
      const { w, h } = DEVICE_SIZE[device]
      const fits = Math.min((room.current?.clientHeight ?? 0) / h, (room.current?.clientWidth ?? 0) / w)
      const scale = Math.min(MAX_SCALE, Math.max(0.2, fits))
      stage.current?.style.setProperty('--device-scale', String(scale))
      // decided once per width: the height changes while scrolling (browser bar)
      if (width === window.innerWidth) return
      width = window.innerWidth
      setBelowAt((room.current?.clientHeight ?? 0) - h * scale >= BELOW_MIN ? 'stage' : 'after')
    }
    const onScroll = () => { frame ||= requestAnimationFrame(() => { frame = 0; followRef.current() }) }
    const onHand = () => { asked.current = null } // the parent scrolls again: follow them
    const size = new ResizeObserver(fit)
    if (room.current) size.observe(room.current)
    fit()
    document.addEventListener('scroll', onScroll, { capture: true, passive: true }) // capture: <body> is the scroller
    document.addEventListener('wheel', onHand, { passive: true })
    document.addEventListener('touchmove', onHand, { passive: true })
    return () => {
      size.disconnect()
      cancelAnimationFrame(frame)
      document.removeEventListener('scroll', onScroll, { capture: true })
      document.removeEventListener('wheel', onHand)
      document.removeEventListener('touchmove', onHand)
    }
  }, [device])

  const endSwipe = (e: React.TouchEvent) => {
    const from = swipe.current
    swipe.current = null
    if (!from) return
    const dx = e.changedTouches[0].clientX - from.x
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(e.changedTouches[0].clientY - from.y)) return
    go(at + (dx < 0 ? 1 : -1))
  }

  return (
    <div ref={root} className="app-tour">
      <div
        ref={stage}
        className="app-tour-stage"
        onTouchStart={(e) => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
        onTouchEnd={endSwipe}
      >
        <div className="w-full shrink-0 overflow-hidden">
          <div className="app-tour-track">
            {shots.map((s) => (
              <div key={s.image} className="app-tour-text">
                <h2>{s.title}</h2>
                <p className="text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="app-tour-dots" aria-hidden>
          {shots.map((s, i) => <span key={s.image} data-on={i === at} />)}
        </div>
        <div ref={room} className="mx-3 flex min-h-0 flex-1 flex-col gap-4 self-stretch">
          <div className="app-tour-device" data-device={device}>
            <DeviceFrame kind={device}>
              <div className="app-tour-track h-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {shots.map((s) => <img key={s.image} src={s.image} alt={tr('หน้าจอ {0}: {1}', name, s.title)} {...SHOT_SIZE[device]} />)}
              </div>
            </DeviceFrame>
            {at > 0 && <button type="button" className="app-tour-arrow left-1" onClick={() => go(at - 1)} aria-label={tr('ภาพก่อนหน้า')}><ChevronLeft /></button>}
            {at < last && <button type="button" className="app-tour-arrow right-1" onClick={() => go(at + 1)} aria-label={tr('ภาพถัดไป')}><ChevronRight /></button>}
          </div>
          {belowAt === 'stage' && below}
        </div>
      </div>
      {shots.slice(1).map((s) => <div key={s.image} className="app-tour-step" aria-hidden />)}
      {belowAt === 'after' && below && <div className="app-tour-after">{below}</div>}
    </div>
  )
}
