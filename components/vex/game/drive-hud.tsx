'use client'

// Shown while driving: place, lap, time, coins, small map, how much of its force is used and why, and the touch buttons.

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Coins, Flag, LifeBuoy, Timer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { HoldButton } from '@/components/vex/builder/motion-bar'
import { tr } from '@/lib/i18n'
import { ITEMS } from '@/lib/vex/game/picks'
import { TOW_COSTS } from '@/lib/vex/game/run'
import type { Call, Hud } from '@/lib/vex/game/stage'
import type { Hold } from './use-hand-driver'
import { CALL, clock, ITEM, PART, SLOW } from './words'

interface Props {
  hud: Hud
  call: Call
  /** the stage draws the small map in it */
  mini: (cv: HTMLCanvasElement | null) => void
  hold: (k: Hold, down: boolean) => void
  onHelp: () => void
  onLeave: () => void
}
export function DriveHud({ hud, call, mini, hold, onHelp, onLeave }: Props) {
  return (
    <div className="race-hud">
      <div className="race-top">
        <Button variant="secondary" size="icon" className="race-leave" aria-label={tr('ออกจากสนาม')} onClick={onLeave}><X /></Button>
        {hud.of > 1 && <span className="race-chip race-place num">{hud.place}<small>/{hud.of}</small></span>}
        <span className="race-chip num"><Flag />{hud.lap}/{hud.laps}</span>
        <span className="race-chip num"><Timer />{clock(hud.time)}</span>
        <span className="race-chip num"><Coins />{hud.coins}</span>
        <canvas ref={mini} width={300} height={236} className="race-mini" aria-hidden />
      </div>
      <div className="race-powers">
        {hud.powers.map(({ kind, left }) => { const { label, icon: Icon } = ITEM[kind]; return <span key={kind} className="race-power" data-tone={ITEMS[kind].tone}><Icon />{label} <span className="num">{left}</span></span> })}
      </div>
      {call && <p className="race-call" data-small={call.length > 2} role="status">{CALL[call]}</p>}
      {hud.stuck && !hud.down && (
        <div className="race-stuck">
          <p>{hud.slips ? tr('ล้อหมุนฟรี เกาะพื้นไม่พอ') : tr('แรงไม่พอ หุ่นไปต่อไม่ไหว')}</p>
          <Button onClick={onHelp}><LifeBuoy /> {tr('ลากข้ามไป (+{0} วินาที)', TOW_COSTS)}</Button>
        </div>
      )}
      <div className="race-force" data-tone={hud.load > SLOW / 100 ? 'red' : hud.load > 0.45 ? 'yellow' : 'green'}>
        <p>{hud.load > 0.5 ? (hud.slips ? tr('ล้อเกือบลื่น') : PART[hud.part].why) : tr('แรงที่ใช้ไป')}<span className="num">{tr('{0} ม./วิ', hud.speed.toFixed(2))}</span></p>
        <Progress value={Math.round(hud.load * 100)} className="race-bar" aria-label={tr('แรงที่ใช้ไป')} />
      </div>
      <div className="race-pad race-pad-left">
        <HoldButton look="race-key" label={tr('เลี้ยวซ้าย')} onHold={(d) => hold('left', d)}><ArrowLeft /></HoldButton>
        <HoldButton look="race-key" label={tr('เลี้ยวขวา')} onHold={(d) => hold('right', d)}><ArrowRight /></HoldButton>
      </div>
      <div className="race-pad race-pad-right">
        <HoldButton look="race-key" label={tr('ถอย')} onHold={(d) => hold('back', d)}><ArrowDown /></HoldButton>
        <HoldButton look="race-key race-key-go" label={tr('เร่ง')} onHold={(d) => hold('gas', d)}><ArrowUp /></HoldButton>
      </div>
    </div>
  )
}
