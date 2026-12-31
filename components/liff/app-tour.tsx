'use client'

// An app shown on ONE phone: the phone stays on screen while the parent scrolls down, and each step slides the
// next screen + its caption in from the right (owner 1 Jan 2027). A sideways swipe goes to the next one too.
// Only numbers are written here (--tour-x, --device-scale); the look is `.app-tour*` + `.device-phone` in globals.css.

import { useEffect, useRef, useState } from 'react'
import type { AppShot } from '@/lib/liff-apps'

const PHONE_H = 844 + 52 // .device-phone: screen + bezel
const MAX_SCALE = 0.72
const HOLD = 0.2 // part of a step, at each end, where the screen rests

export function AppTour({ name, shots }: { name: string; shots: AppShot[] }) {
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const phoneRoom = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const [at, setAt] = useState(0)
  const last = shots.length - 1

  const position = () => {
    const step = root.current?.querySelector<HTMLElement>('.app-tour-step')?.offsetHeight || 1
    const scrolled = -(root.current?.getBoundingClientRect().top ?? 0)
    return { step, scrolled, x: Math.min(last, Math.max(0, scrolled / step)) }
  }
  const positionRef = useRef(position)
  positionRef.current = position

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const draw = () => {
      frame = 0
      const { x } = positionRef.current()
      const whole = Math.floor(x)
      const t = Math.min(1, Math.max(0, (x - whole - HOLD) / (1 - 2 * HOLD)))
      stage.current?.style.setProperty('--tour-x', String(calm.matches ? Math.round(x) : whole + t * t * (3 - 2 * t)))
      setAt(Math.round(x))
    }
    const fit = () => {
      const room = phoneRoom.current?.clientHeight ?? 0
      stage.current?.style.setProperty('--device-scale', String(Math.min(MAX_SCALE, Math.max(0.3, room / PHONE_H))))
      draw()
    }
    const onScroll = () => { frame ||= requestAnimationFrame(draw) }
    const size = new ResizeObserver(fit)
    if (phoneRoom.current) size.observe(phoneRoom.current)
    fit()
    document.addEventListener('scroll', onScroll, { capture: true, passive: true }) // capture: <body> is the scroller
    return () => {
      size.disconnect()
      cancelAnimationFrame(frame)
      document.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [])

  const endSwipe = (e: React.TouchEvent) => {
    const from = swipe.current
    swipe.current = null
    if (!from) return
    const dx = e.changedTouches[0].clientX - from.x
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(e.changedTouches[0].clientY - from.y)) return
    const { step, scrolled, x } = position()
    const next = Math.min(last, Math.max(0, Math.round(x) + (dx < 0 ? 1 : -1)))
    document.body.scrollBy({ top: next * step - scrolled, behavior: 'smooth' })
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
        <div ref={phoneRoom} className="flex min-h-0 w-full flex-1 justify-center">
          <div className="device-phone-slot">
            <div className="device-phone">
              <div className="device-phone-screen overflow-hidden">
                <div className="app-tour-track h-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {shots.map((s) => <img key={s.image} src={s.image} alt={`หน้าจอ ${name}: ${s.title}`} width={780} height={1688} />)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {shots.slice(1).map((s) => <div key={s.image} className="app-tour-step" aria-hidden />)}
    </div>
  )
}
