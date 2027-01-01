'use client'

// Building guide controls: which step this is, the parts it needs, back / next, any step by its number, play.

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Pause, PartyPopper, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import type { VexPart } from '@/lib/vex/parts'
import { tr } from '@/lib/i18n'
import { PartPicture } from '../parts/part-tile'
import type { BuilderEngine, BuilderState } from './engine'

const PLAY_MS = 2600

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

  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = strip.current
    const now = box?.querySelector<HTMLElement>('[aria-current]')
    if (box && now) box.scrollTo({ left: now.offsetLeft - (box.clientWidth - now.offsetWidth) / 2, behavior: 'smooth' })
  }, [guide.at])

  const go = (run: (e: BuilderEngine) => void) => () => {
    setPlaying(false)
    run(engine())
  }
  const play = () => {
    if (!playing && whole) engine().showStep(0)
    setPlaying(!playing)
  }

  return (
    <div className="guide-card" data-tone="violet">
      <div className="guide-head">
        <p className="guide-step" aria-live="polite">{whole ? <><PartyPopper /> {tr('ครบแล้ว')}</> : <>{tr('สเต็ป')} <span className="num">{guide.at + 1}</span></>}</p>
        <div className="guide-parts">
          {whole ? <p className="guide-note">{tr('ประกอบครบ {0} สเต็ป แตะชิ้นไหนก็ได้เพื่อดูสเต็ปของชิ้นนั้น', guide.total)}</p> : rows.map(({ part, count }) => (
            <Tooltip key={part.id} label={part.name}>
              <div className="guide-part"><PartPicture part={part} small /><span className="num guide-times">×{count}</span></div>
            </Tooltip>
          ))}
        </div>
      </div>
      <div ref={strip} className="guide-strip" aria-label={tr('เลือกสเต็ป')}>
        {Array.from({ length: guide.total }, (_, i) => (
          <button key={i} type="button" className="num guide-dot" data-done={i < guide.at} aria-current={i === guide.at ? 'step' : undefined} aria-label={tr('สเต็ป {0}', i + 1)} onClick={go((e) => e.showStep(i))}>{i + 1}</button>
        ))}
      </div>
      <div className="guide-keys">
        <Button variant="outline" disabled={guide.at < 1} onClick={go((e) => e.stepGuide(-1))}><ArrowLeft /> {tr('ย้อน')}</Button>
        <Tooltip label={playing ? tr('หยุด') : tr('เล่นต่อเนื่องเอง')}><Button variant="ghost" size="icon" aria-label={playing ? tr('หยุด') : tr('เล่นต่อเนื่องเอง')} onClick={play}>{playing ? <Pause /> : <Play />}</Button></Tooltip>
        <Button className="tone-solid guide-next" disabled={whole} onClick={go((e) => e.stepGuide(1))}>{guide.at === guide.total - 1 ? tr('ใส่ชุดสุดท้าย') : tr('สเต็ปต่อไป')} <ArrowRight /></Button>
      </div>
    </div>
  )
}
