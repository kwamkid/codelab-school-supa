'use client'

// An app shown on ONE phone (or computer): the next screen + its caption slide in sideways.
// Phone = fills the screen and is the LAST thing on the page: scroll down to it, then one swipe (or wheel burst) up or
// down = ONE screen, however hard it is (owner 1 Jan 2027: tied to the scroll distance, one flick ran through them all).
// From the first screen a swipe down scrolls the page again. Computer = short, more page under it: scrolls away like
// the rest. Arrows and a sideways swipe work on both.
// Only numbers are written here (--tour-x, --device-scale); the look is `.app-tour*` in globals.css + DeviceFrame.

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DEVICE_SIZE, DeviceFrame, type DeviceKind } from '@/components/ui/device-frame'
import type { AppShot } from '@/lib/liff-apps'
import { tr } from '@/lib/i18n/parent'

const MAX_SCALE = 0.72
/** finger travel that changes the screen */
const SWIPE_PX = 30
/** wheel silent this long = the next turn is a new one (a trackpad keeps sending while it glides) */
const WHEEL_GAP_MS = 180
const SHOT_SIZE: Record<DeviceKind, { width: number; height: number }> = {
  phone: { width: 780, height: 1696 },
  computer: { width: 1536, height: 960 },
}

export function AppTour({ name, shots, device = 'phone', end }: {
  name: string
  shots: AppShot[]
  device?: DeviceKind
  /** what to do next (the open button): rises under the phone on the last screen, which makes room for it */
  end?: React.ReactNode
}) {
  const stage = useRef<HTMLDivElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const [at, setAt] = useState(0)
  const last = shots.length - 1
  const full = device === 'phone'

  const go = (i: number) => {
    if (i < 0 || i > last) return
    stage.current?.style.setProperty('--tour-x', String(i))
    setAt(i)
    if (full) document.body.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }) // whole phone in view
  }
  /** An up (1) / down (-1) move that belongs to the tour: takes it, or leaves it to the page. */
  const turn = (by: 1 | -1) => at + by >= 0 && at + by <= last && (() => go(at + by))
  const turnRef = useRef(turn)
  turnRef.current = turn

  useEffect(() => {
    const el = stage.current
    const box = room.current
    if (!el || !box) return
    const fit = () => {
      const { w, h } = DEVICE_SIZE[device]
      const wide = box.clientWidth / w
      const fits = full ? Math.min(box.clientHeight / h, wide) : wide
      el.style.setProperty('--device-scale', String(Math.min(MAX_SCALE, Math.max(0.2, fits))))
    }
    const size = new ResizeObserver(fit)
    size.observe(box)
    fit()
    if (!full) return () => size.disconnect()

    // <body> is the scroller; only at its end, with the whole phone in view, do moves turn the screens
    const inPlace = () => document.body.scrollHeight - document.body.clientHeight - document.body.scrollTop <= 8
    let from: { x: number; y: number } | null = null
    let move: (() => void) | null = null
    let chosen = false
    const onStart = (e: TouchEvent) => {
      from = e.touches.length === 1 && inPlace() ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
      move = null
      chosen = false
    }
    const onMove = (e: TouchEvent) => {
      if (!from) return
      const dx = e.touches[0].clientX - from.x
      const dy = e.touches[0].clientY - from.y
      if (!chosen) {
        if (!dx && !dy) return
        chosen = true
        move = Math.abs(dy) > Math.abs(dx) ? turnRef.current(dy < 0 ? 1 : -1) || null : null
        if (!move) from = null // sideways, or nothing further that way: the page's own
      }
      if (!from) return
      if (e.cancelable) e.preventDefault()
      if (move && Math.abs(dy) >= SWIPE_PX) {
        swipe.current = null
        move()
        move = null // one per touch; the rest of it is swallowed
      }
    }
    let wheelAt = -Infinity
    let wheelMine = false
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      const fresh = e.timeStamp - wheelAt > WHEEL_GAP_MS
      wheelAt = e.timeStamp
      if (fresh) {
        const go = inPlace() && turnRef.current(e.deltaY > 0 ? 1 : -1)
        wheelMine = !!go
        if (go) go()
      }
      if (wheelMine) e.preventDefault()
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      size.disconnect()
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('wheel', onWheel)
    }
  }, [device, full])

  const endSwipe = (e: React.TouchEvent) => {
    const start = swipe.current
    swipe.current = null
    if (!start) return
    const dx = e.changedTouches[0].clientX - start.x
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(e.changedTouches[0].clientY - start.y)) return
    go(at + (dx < 0 ? 1 : -1))
  }

  return (
    <div className="app-tour" data-full={full}>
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
        <div ref={room} className="mx-3 min-h-0 flex-1 self-stretch">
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
        </div>
        {end && <div className="app-tour-end" data-on={at === last} inert={at !== last}><div>{end}</div></div>}
      </div>
    </div>
  )
}
