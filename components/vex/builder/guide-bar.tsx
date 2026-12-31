'use client'

// Take-apart guide controls: which parts this step is about, one step off / on, play, jump to either end.

import { useEffect, useMemo, useState } from 'react'
import { ChevronFirst, ChevronLast, Pause, Play, StepBack, StepForward, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import type { VexPart } from '@/lib/vex/parts'
import { PartPicture } from '../parts/part-tile'
import type { BuilderEngine, BuilderState } from './engine'

const PLAY_MS = 1700

export function GuideBar({ guide, catalog, engine }: { guide: NonNullable<BuilderState['guide']>; catalog: Map<string, VexPart>; engine: () => BuilderEngine }) {
  const [playing, setPlaying] = useState(false)
  const whole = guide.at === guide.total
  const rows = useMemo(() => {
    const n = new Map<string, number>()
    guide.parts.forEach((id) => n.set(id, (n.get(id) ?? 0) + 1))
    return Array.from(n, ([id, count]) => ({ part: catalog.get(id), count })).filter((r): r is { part: VexPart; count: number } => !!r.part)
  }, [guide.parts, catalog])

  useEffect(() => {
    if (!playing) return
    if (whole) return setPlaying(false)
    const t = setTimeout(() => engine().stepGuide(1), PLAY_MS)
    return () => clearTimeout(t)
  }, [playing, whole, guide.at, engine])

  const go = (run: (e: BuilderEngine) => void) => () => {
    setPlaying(false)
    run(engine())
  }
  const play = () => {
    if (!playing && whole) engine().showStep(1)
    setPlaying(!playing)
  }

  return (
    <div className="guide-card">
      <div className="guide-parts" aria-live="polite">
        {whole ? (
          <p className="guide-note">โมเดลครบทุกชิ้น กด “ถอด” ทีละขั้น หรือแตะชิ้นที่อยากถอด</p>
        ) : rows.map(({ part, count }) => (
          <div key={part.id} className="guide-part">
            <PartPicture part={part} small />
            <span className="min-w-0"><span className="block text-base font-semibold leading-snug">{part.name}</span><span className="block text-base text-muted-foreground">{count} ชิ้น</span></span>
          </div>
        ))}
      </div>
      <div className="guide-row">
        <progress className="guide-progress" max={guide.total} value={guide.at} aria-label="ประกอบแล้ว" />
        <span className="num guide-count">{guide.at}/{guide.total}</span>
      </div>
      <div className="guide-keys">
        <Tooltip label="ถอดจนเหลือชิ้นแรก"><Button variant="ghost" size="icon" aria-label="ถอดจนเหลือชิ้นแรก" onClick={go((e) => e.showStep(1))}><ChevronFirst /></Button></Tooltip>
        <Button variant="outline" disabled={guide.at <= 1} onClick={go((e) => e.stepGuide(-1))}><StepBack /> ถอด</Button>
        <Button disabled={whole} onClick={go((e) => e.stepGuide(1))}>ใส่ <StepForward /></Button>
        <Tooltip label="ประกอบครบ"><Button variant="ghost" size="icon" aria-label="ประกอบครบ" onClick={go((e) => e.showStep(guide.total))}><ChevronLast /></Button></Tooltip>
        <Tooltip label={playing ? 'หยุด' : 'เล่นการประกอบเอง'}><Button variant="ghost" size="icon" aria-label={playing ? 'หยุด' : 'เล่นการประกอบเอง'} onClick={play}>{playing ? <Pause /> : <Play />}</Button></Tooltip>
      </div>
      <div className="guide-close"><Tooltip label="ปิด (Esc)"><Button variant="ghost" size="icon" aria-label="ปิดขั้นตอน" onClick={go((e) => e.stopGuide())}><X /></Button></Tooltip></div>
    </div>
  )
}
