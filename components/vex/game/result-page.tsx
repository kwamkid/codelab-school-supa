'use client'

// After the race: place, stars, and the lesson: on which ground the robot was slow, and what to build differently.

import { Lightbulb, RotateCcw, Star, TriangleAlert, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { tr } from '@/lib/i18n'
import type { Outcome } from '@/lib/vex/game/stage'
import { clock, PART, SLOW } from './words'

interface Props { result: Outcome & { record: boolean }; best: number | null; par: number; onAgain: () => void; onHome: () => void; onClose: () => void }
export function ResultPage({ result, best, par, onAgain, onHome, onClose }: Props) {
  const worst = result.rates.filter((r) => r.part !== 'flat').sort((a, b) => a.rate - b.rate)[0]
  return (
    <div className="race-card">
      <div className="text-center">
        <h2 className="race-title">{result.of > 1 ? tr('เข้าเส้นชัยอันดับ {0}', result.place) : tr('เข้าเส้นชัยแล้ว')}</h2>
        <div className="race-stars" role="img" aria-label={tr('ได้ {0} ดาวจาก 3', result.stars)}>{[1, 2, 3].map((k) => <Star key={k} data-on={k <= result.stars} />)}</div>
        <p className="num text-3xl font-bold">{clock(result.time)}</p>
        <p className="text-muted-foreground">{result.record ? tr('เวลาดีที่สุดในเครื่องนี้') : best && tr('เวลาดีที่สุดในเครื่องนี้ {0}', clock(best))}</p>
        <p className="text-muted-foreground">{tr('ดาวเวลา: ไม่เกิน {0} วินาที · ดาวเหรียญ: {1} เหรียญขึ้นไป (ได้ {2})', par, Math.ceil(result.allCoins * 0.7), result.coins)}</p>
      </div>

      {result.of > 1 && (
        <ol className="race-board">
          {result.board.map((r, k) => (
            <li key={k} data-me={r.me}>
              <span className="num">{k + 1}</span><span className="min-w-0 flex-1 truncate">{r.name}</span>
              <span className="num">{r.time ? clock(r.time) : tr('ยังไม่ถึง')}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="space-y-2">
        <h3 className="text-lg font-semibold">{tr('หุ่นใช้ความเร็วได้กี่ % ของที่ทำได้')}</h3>
        {result.rates.map(({ part, rate }) => (
          <div key={part} className="race-rate" data-tone={rate < 50 ? 'red' : rate < SLOW ? 'yellow' : 'green'}>
            <span>{PART[part].label}</span><Progress value={rate} className="race-bar" aria-label={PART[part].label} /><span className="num text-right">{rate}%</span>
          </div>
        ))}
      </div>
      <div className="race-lesson" data-tone="yellow">
        <Lightbulb />
        <p>{worst && worst.rate < SLOW ? <><b>{tr('ช้าที่สุดที่{0}', PART[worst.part].label)}</b> {result.slips ? tr('มอเตอร์มีแรงพอ แต่ล้อเกาะพื้นไม่อยู่ ลองใช้ล้อยาง หรือย้ายน้ำหนักไปกดล้อขับ') : PART[worst.part].tip}</> : <><b>{tr('ผ่านทุกพื้นได้ดี')}</b> {PART.flat.tip}</>}</p>
      </div>
      {result.falls > 0 && (
        <div className="race-lesson" data-tone="red">
          <TriangleAlert />
          <p><b>{tr('ล้มตอนชน {0} ครั้ง', result.falls)}</b> {tr('จุดศูนย์ถ่วงสูงหรือฐานแคบเกินไป ลองย้ายของหนักลงต่ำ หรือวางล้อให้ห่างกันขึ้น')}</p>
        </div>
      )}

      <div className="race-keys">
        <Button size="lg" variant="outline" onClick={onClose}><Wrench /> {tr('กลับไปแก้หุ่น')}</Button>
        <Button size="lg" onClick={onAgain}><RotateCcw /> {tr('แข่งอีกรอบ')}</Button>
      </div>
      <Button variant="ghost" onClick={onHome}>{tr('เลือกแบบแข่งใหม่')}</Button>
    </div>
  )
}
