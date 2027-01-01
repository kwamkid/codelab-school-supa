'use client'

// Small robot under the pictures of the VEX 3D page: turn it with a finger, press to put it together
// (owner 1 Jan 2027). Loads after the page; when it cannot (offline, no WebGL) the page simply goes without it.

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { liffFetch } from '@/lib/line/liff-fetch'
import { useLiff } from '@/components/liff/liff-provider'
import { DEMO_STEPS } from '@/lib/vex/demo-robot'
import type { DemoStage } from '@/lib/vex/demo-stage'
import { tr } from '@/lib/i18n/parent'

const LAST = DEMO_STEPS.length

export function RobotDemo() {
  const { profile } = useLiff()
  const lineUserId = profile?.userId
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<DemoStage | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'off'>('loading')
  /** steps in place; null = not played yet */
  const [at, setAt] = useState<number | null>(null)

  useEffect(() => {
    if (!lineUserId) return
    let alive = true
    let made: DemoStage | null = null
    ;(async () => {
      const [{ DemoStage }, { rememberFileUrls }, { urls, ttl }] = await Promise.all([
        import('@/lib/vex/demo-stage'),
        import('@/lib/vex/part-files'),
        liffFetch<{ urls: Record<string, string>; ttl: number }>('/api/liff/vex-builder', { lineUserId, action: 'demo' }),
      ])
      if (!alive || !box.current) return
      rememberFileUrls(urls, ttl)
      made = new DemoStage(box.current)
      await made.load()
      if (!alive) return
      stage.current = made
      setState('ready')
    })().catch((e) => {
      console.error('[robot-demo]', e)
      made?.dispose()
      made = null
      if (alive) setState('off')
    })
    return () => {
      alive = false
      stage.current = null
      made?.dispose()
    }
  }, [lineUserId])

  const next = () => {
    const to = at === null || at === LAST ? 0 : at + 1
    setAt(to)
    stage.current?.show(to)
  }

  if (state === 'off') return null
  const building = at !== null && at < LAST
  // its own sideways drag: must not change the picture above
  const own = (e: React.TouchEvent) => e.stopPropagation()
  return (
    <section className="robot-demo" onTouchStart={own} onTouchEnd={own}>
      <p className="robot-demo-text" aria-live="polite">
        {building ? tr('ขั้นที่ {0} จาก {1}: {2}', at + 1, LAST, DEMO_STEPS[at]) : at === LAST ? tr('เสร็จแล้ว ล้อหมุนได้ด้วย') : tr('ลากซ้ายขวา หมุนดูได้เลย')}
      </p>
      <div className="robot-demo-stage">
        <div ref={box} className="robot-demo-canvas" role="img" aria-label={tr('หุ่นยนต์ VEX IQ แบบ 3 มิติ')} />
        {state === 'loading' && <Skeleton className="absolute inset-0 rounded-2xl" />}
      </div>
      <Button onClick={next} disabled={state !== 'ready'} variant={building || at === null ? 'default' : 'secondary'}>
        {building ? DEMO_STEPS[at] : at === LAST ? tr('เล่นอีกครั้ง') : tr('ลองประกอบ')}
      </Button>
    </section>
  )
}
