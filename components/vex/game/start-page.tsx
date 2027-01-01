'use client'

// Before the start: the map from above, and alone or against the computer.

import { useCallback } from 'react'
import { Bot, Flag, Timer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { tr } from '@/lib/i18n'
import { drawMap } from '@/lib/vex/game/stage'
import type { Track } from '@/lib/vex/game/track'
import { clock } from './words'

export function StartPage({ track, name, best, onAlone, onRivals, onClose }: { track: Track; name: string; best: number | null; onAlone: () => void; onRivals: () => void; onClose: () => void }) {
  const { map } = track
  const plan = useCallback((cv: HTMLCanvasElement | null) => { if (cv) drawMap(cv, track) }, [track])
  return (
    <div className="race-card">
      <div className="race-head">
        <div className="min-w-0">
          <h2 className="race-title">{tr('แข่งรถหุ่นยนต์')}</h2>
          <p className="truncate text-muted-foreground">{tr('หุ่นของคุณ: {0}', name)}</p>
        </div>
        <Button variant="ghost" size="icon" aria-label={tr('กลับไปต่อหุ่น')} onClick={onClose}><X /></Button>
      </div>
      <canvas ref={plan} width={880} height={400} className="race-plan" aria-hidden />
      <div>
        <p className="text-lg font-semibold">{map.name}</p>
        <p className="text-muted-foreground">{map.text} · {tr('{0} รอบ', map.laps)}</p>
        {best && <p className="race-best"><Timer className="size-5" /> {tr('เวลาดีที่สุดในเครื่องนี้ {0}', clock(best))}</p>}
      </div>
      <div className="race-keys">
        <Button size="lg" variant="outline" onClick={onAlone}><Flag /> {tr('วิ่งคนเดียว')}</Button>
        <Button size="lg" onClick={onRivals}><Bot /> {tr('แข่งกับคอมพิวเตอร์ 3 ตัว')}</Button>
      </div>
      <p className="race-keyhint">{tr('ขับด้วยปุ่มลูกศรหรือ W A S D')}</p>
    </div>
  )
}
