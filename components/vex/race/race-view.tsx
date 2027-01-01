'use client'

// The race over the builder: start page → race → result with what the robot was slow at and why. Drives the robot that is
// on the table (RaceRobot from the engine); lib/vex/race holds the track, the maths and the drawing.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bot, Coins, Flag, Lightbulb, LifeBuoy, Magnet, RotateCcw, Star, Timer, TriangleAlert, Wrench, X, Zap, CircleDot, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Loading } from '@/components/ui/loading'
import { Progress } from '@/components/ui/progress'
import { HoldButton } from '@/components/vex/builder/motion-bar'
import { tr } from '@/lib/i18n'
import { MAPS, type ItemKind } from '@/lib/vex/race/maps'
import type { RaceRobot } from '@/lib/vex/race/model'
import { Track, TOW_COSTS, type Part } from '@/lib/vex/race/sim'
import { drawMap, ITEM_TONE, RaceStage, type Call, type Hud, type Outcome } from '@/lib/vex/race/stage'

const ITEM: Record<ItemKind, { label: string; icon: LucideIcon }> = { turbo: { label: tr('เร่งแรง'), icon: Zap }, magnet: { label: tr('ดูดเหรียญ'), icon: Magnet }, grip: { label: tr('ล้อหนึบ'), icon: CircleDot } }
const CALL: Record<NonNullable<Call>, string> = { 3: '3', 2: '2', 1: '1', go: tr('ไป!'), last: tr('รอบสุดท้าย'), end: tr('เข้าเส้นชัย!'), fall: tr('หุ่นล้ม!') }
const PART: Record<Part, { label: string; why: string; tip: string }> = {
  flat: { label: tr('ทางตรง'), why: tr('แรงที่ใช้ไป'), tip: tr('ทางตรงตัดสินด้วยความเร็วสูงสุด อยากเร็วขึ้นลองทดเฟืองให้ล้อหมุนเร็วกว่ามอเตอร์') },
  bend: { label: tr('ทางโค้ง'), why: tr('แรงที่ใช้ไป'), tip: '' },
  up: { label: tr('เนินชัน'), why: tr('เนินชันกินแรง'), tip: tr('แรงมอเตอร์ไม่พอดันน้ำหนักขึ้นเนิน ลองทดเฟืองให้แรงขึ้น เพิ่มมอเตอร์ขับ หรือทำหุ่นให้เบาลง') },
  rough: { label: tr('ทางขรุขระ'), why: tr('ทางขรุขระกินแรง'), tip: tr('ล้อเสียแรงไปกับก้อนหิน ล้อใหญ่และล้อยางผ่านได้ดีกว่า') },
  sand: { label: tr('ทราย'), why: tr('ทรายกินแรง'), tip: tr('ล้อจมทรายแล้วกินแรง ล้อใหญ่ผ่านได้ดีกว่า หรือทดเฟืองให้แรงขึ้น') },
}
const SLOW = 75
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`

const KEY: Record<string, Hold> = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'back', KeyS: 'back', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }
type Hold = 'gas' | 'back' | 'left' | 'right'

/** Best time on this device, per map and per child. */
const bestKey = (map: string, who: string) => `vex-race-best:${map}:${who}`
function readBest(map: string, who: string): number | null {
  try { return Number(localStorage.getItem(bestKey(map, who))) || null } catch { return null }
}
function keepBest(map: string, who: string, time: number) {
  try { localStorage.setItem(bestKey(map, who), String(time)) } catch { /* storage blocked: no best time then */ }
}

interface Props {
  /** null = this model cannot drive, undefined = still being prepared */
  robot: RaceRobot | null | undefined
  name: string
  /** whose best time: student id, or 'staff' */
  who: string
  onClose: () => void
}

export default function RaceView({ robot, name, who, onClose }: Props) {
  const map = MAPS[0]
  const track = useMemo(() => new Track(map), [map])
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<RaceStage | null>(null)
  const [screen, setScreen] = useState<'home' | 'race' | 'result'>('home')
  const [hud, setHud] = useState<Hud | null>(null)
  const [call, setCall] = useState<Call>(null)
  const [result, setResult] = useState<(Outcome & { record: boolean }) | null>(null)
  const [best, setBest] = useState(() => readBest(map.id, who))
  const alone = useRef(true)

  useEffect(() => {
    if (!robot || !box.current) return
    const s = new RaceStage(box.current, track, robot, {
      hud: setHud, call: setCall,
      end: (o) => {
        const before = readBest(map.id, who), record = !before || o.time < before
        if (record) { keepBest(map.id, who, o.time); setBest(o.time) }
        setResult({ ...o, record })
        setScreen('result')
      },
    })
    stage.current = s
    return () => { stage.current = null; s.dispose() }
  }, [robot, track, map, who])

  const begin = (solo: boolean) => {
    alone.current = solo
    setScreen('race')
    stage.current?.begin(solo)
  }
  const home = useCallback(() => { stage.current?.idle(); setScreen('home') }, [])

  // ── what is held down: keys and fingers alike ──
  const held = useRef(new Set<Hold>())
  const hold = useCallback((k: Hold, down: boolean) => {
    if (down) held.current.add(k)
    else held.current.delete(k)
    const on = (h: Hold) => +held.current.has(h)
    if (stage.current) stage.current.input = { gas: on('gas') - on('back') * 0.6, steer: on('left') - on('right') }
  }, [])
  useEffect(() => {
    if (screen !== 'race') return
    const press = (e: KeyboardEvent) => {
      if (e.code === 'Escape') return home()
      if (!KEY[e.code] || e.metaKey || e.ctrlKey || e.altKey) return
      e.preventDefault()
      hold(KEY[e.code], true)
    }
    const lift = (e: KeyboardEvent) => { if (KEY[e.code]) hold(KEY[e.code], false) }
    const drop = () => (['gas', 'back', 'left', 'right'] as const).forEach((k) => hold(k, false))
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', lift)
    window.addEventListener('blur', drop)
    return () => {
      drop()
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', lift)
      window.removeEventListener('blur', drop)
    }
  }, [screen, hold, home])

  const plan = useCallback((cv: HTMLCanvasElement | null) => { if (cv) drawMap(cv, track) }, [track])
  const mini = useCallback((cv: HTMLCanvasElement | null) => { if (stage.current) stage.current.mini = cv }, [])
  const worst = result?.rates.filter((r) => r.part !== 'flat').sort((a, b) => a.rate - b.rate)[0]

  return (
    <div className="race" role="region" aria-label={tr('แข่งรถหุ่นยนต์')}>
      <div ref={box} className="race-view" />

      {robot === undefined && <div className="race-page"><div className="race-card"><Loading text={tr('กำลังพาหุ่นลงสนาม')} /></div></div>}

      {robot === null && (
        <div className="race-page">
          <div className="race-card">
            <h2 className="race-title">{tr('หุ่นตัวนี้ยังวิ่งไม่ได้')}</h2>
            <p>{tr('ยังไม่มีมอเตอร์ที่หมุนล้อได้ เช็คเพลาระหว่างมอเตอร์กับล้อ')}</p>
            <Button size="lg" onClick={onClose}><Wrench /> {tr('กลับไปต่อหุ่น')}</Button>
          </div>
        </div>
      )}

      {robot && screen === 'home' && (
        <div className="race-page">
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
              <Button size="lg" variant="outline" onClick={() => begin(true)}><Flag /> {tr('วิ่งคนเดียว')}</Button>
              <Button size="lg" onClick={() => begin(false)}><Bot /> {tr('แข่งกับคอมพิวเตอร์ 3 ตัว')}</Button>
            </div>
            <p className="race-keyhint">{tr('ขับด้วยปุ่มลูกศรหรือ W A S D')}</p>
          </div>
        </div>
      )}

      {screen === 'race' && hud && (
        <div className="race-hud">
          <div className="race-top">
            <Button variant="secondary" size="icon" className="race-leave" aria-label={tr('ออกจากสนาม')} onClick={home}><X /></Button>
            {hud.of > 1 && <span className="race-chip race-place num">{hud.place}<small>/{hud.of}</small></span>}
            <span className="race-chip num"><Flag />{hud.lap}/{hud.laps}</span>
            <span className="race-chip num"><Timer />{clock(hud.time)}</span>
            <span className="race-chip num"><Coins />{hud.coins}</span>
            <canvas ref={mini} width={300} height={236} className="race-mini" aria-hidden />
          </div>
          <div className="race-powers">
            {hud.powers.map(({ kind, left }) => { const { label, icon: Icon } = ITEM[kind]; return <span key={kind} className="race-power" data-tone={ITEM_TONE[kind].tone}><Icon />{label} <span className="num">{left}</span></span> })}
          </div>
          {call && <p className="race-call" data-small={call.length > 2} role="status">{CALL[call]}</p>}
          {hud.stuck && !hud.down && (
            <div className="race-stuck">
              <p>{hud.slips ? tr('ล้อหมุนฟรี เกาะพื้นไม่พอ') : tr('แรงไม่พอ หุ่นไปต่อไม่ไหว')}</p>
              <Button onClick={() => { stage.current?.tow() }}><LifeBuoy /> {tr('ลากข้ามไป (+{0} วินาที)', TOW_COSTS)}</Button>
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
      )}

      {screen === 'result' && result && (
        <div className="race-page">
          <div className="race-card">
            <div className="text-center">
              <h2 className="race-title">{result.of > 1 ? tr('เข้าเส้นชัยอันดับ {0}', result.place) : tr('เข้าเส้นชัยแล้ว')}</h2>
              <div className="race-stars" role="img" aria-label={tr('ได้ {0} ดาวจาก 3', result.stars)}>{[1, 2, 3].map((k) => <Star key={k} data-on={k <= result.stars} />)}</div>
              <p className="num text-3xl font-bold">{clock(result.time)}</p>
              <p className="text-muted-foreground">{result.record ? tr('เวลาดีที่สุดในเครื่องนี้') : best && tr('เวลาดีที่สุดในเครื่องนี้ {0}', clock(best))}</p>
              <p className="text-muted-foreground">{tr('ดาวเวลา: ไม่เกิน {0} วินาที · ดาวเหรียญ: {1} เหรียญขึ้นไป (ได้ {2})', map.par, Math.ceil(result.allCoins * 0.7), result.coins)}</p>
            </div>

            {result.of > 1 && (
              <ol className="race-board">
                {result.board.map((r, k) => (
                  <li key={k} data-me={r.me}>
                    <span className="num">{k + 1}</span><span className="min-w-0 flex-1 truncate">{r.name ?? name}</span>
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
              <Button size="lg" onClick={() => begin(alone.current)}><RotateCcw /> {tr('แข่งอีกรอบ')}</Button>
            </div>
            <Button variant="ghost" onClick={home}>{tr('เลือกแบบแข่งใหม่')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
