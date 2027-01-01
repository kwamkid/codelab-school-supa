'use client'

// Motion mode controls: hold a button and the motors move the model. Shows the gears and chains the power goes through.

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Keyboard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import type { Stage } from '@/lib/vex/motion'
import { assignKey, canUseKey, controlSlots, keyName, loadKeys, resolveKeys, saveKeys } from '@/lib/vex/motion-keys'
import { locale, tr } from '@/lib/i18n'
import type { BuilderEngine, BuilderState } from './engine'

type Motion = NonNullable<BuilderState['motion']>
type Way = 1 | -1

const KIND = {
  lift: { label: tr('แขนยก'), en: 'Lift', on: [tr('ขึ้น'), 'Up'], off: [tr('ลง'), 'Down'] },
  claw: { label: tr('กริปเปอร์'), en: 'Claw', on: [tr('อ้า'), 'Open'], off: [tr('หนีบ'), 'Close'] },
  piston: { label: tr('กระบอกลม'), en: 'Cylinder', on: [tr('ยืด'), 'Extend'], off: [tr('หด'), 'Retract'] },
  spin: { label: tr('มอเตอร์'), en: 'Motor', on: [tr('หมุนไป'), 'Forward'], off: [tr('หมุนกลับ'), 'Reverse'] },
} as const
const STAGE = { gear: tr('เฟือง'), chain: tr('โซ่'), belt: tr('สายพาน') } as const
const ARROWS: Record<string, [number, number]> = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1] }

const round = (n: number, digits = 1) => Number(n.toFixed(n >= 20 ? 0 : digits)).toLocaleString('th-TH')
const stageText = (s: Stage) => `${STAGE[s.kind]} ${s.from}${s.kind === 'belt' ? tr(' มม.') : 'T'}→${s.to}${s.kind === 'belt' ? tr(' มม.') : 'T'}`
/** "โซ่ 6T→24T · โซ่ 6T→24T = ทด 16:1" */
function trainText(train: Stage[], ratio: number) {
  if (!train.length) return tr('ต่อตรงกับมอเตอร์')
  return `${train.map(stageText).join(' · ')} = ${Math.abs(ratio - 1) < 0.005 ? '1:1' : ratio > 1 ? tr('ทด {0}:1', round(ratio)) : tr('เร่ง 1:{0}', round(1 / ratio))}`
}

/** Runs while it is held down: finger, mouse or Space / Enter. */
export function HoldButton({ label, hint, disabled, lit, look = 'motion-key', onHold, children }: { look?: string; label: string; hint?: string; disabled?: boolean; lit?: boolean; onHold: (down: boolean) => void; children: ReactNode }) {
  const down = useRef(false)
  const set = (now: boolean) => {
    if (down.current === now) return
    down.current = now
    onHold(now)
  }
  const last = useRef(set)
  last.current = set
  useEffect(() => () => last.current(false), [])
  return (
    <Tooltip label={hint ?? ''} box="inline-flex">
      <Button
        variant="outline" className={look} aria-label={label} data-end={disabled} data-lit={lit}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(true) }}
        onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onLostPointerCapture={() => set(false)}
        onKeyDown={(e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); set(true) } }}
        onKeyUp={() => set(false)} onBlur={() => set(false)} onContextMenu={(e) => e.preventDefault()}
      >
        {children}
      </Button>
    </Tooltip>
  )
}

/** Big round stick: push it where the robot should go. The arrow keys move it too. */
function Stick({ keys, onSteer }: { keys: { ahead: number; left: number }; onSteer: (ahead: number, left: number) => void }) {
  const ring = useRef<HTMLDivElement>(null)
  const finger = useRef<number | null>(null)
  const show = (x: number, y: number) => {
    ring.current?.style.setProperty('--stick-x', String(x))
    ring.current?.style.setProperty('--stick-y', String(y))
  }
  useEffect(() => {
    if (finger.current === null) show(-keys.left, -keys.ahead)
  }, [keys])
  const push = (e: ReactPointerEvent) => {
    if (finger.current !== e.pointerId) return
    const r = ring.current!.getBoundingClientRect()
    let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.32)
    let y = (e.clientY - r.top - r.height / 2) / (r.height * 0.32)
    const far = Math.hypot(x, y)
    if (far > 1) { x /= far; y /= far }
    show(x, y)
    // straight is straight: a little off to the side does not count
    const still = (v: number) => (Math.abs(v) < 0.18 ? 0 : v)
    onSteer(-still(y), -still(x))
  }
  const drop = (e: ReactPointerEvent) => {
    if (finger.current !== e.pointerId) return
    finger.current = null
    show(0, 0)
    onSteer(0, 0)
  }
  return (
    <div
      ref={ring} className="stick" role="group" aria-label={tr('จอยขับรถ Drive')}
      onPointerDown={(e) => { if (finger.current !== null) return; finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); push(e) }}
      onPointerMove={push} onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop} onContextMenu={(e) => e.preventDefault()}
    >
      <ChevronUp /><ChevronRight /><ChevronDown /><ChevronLeft />
      <span className="stick-knob" />
    </div>
  )
}

export function MotionBar({ motion, engine }: { motion: Motion; engine: () => BuilderEngine }) {
  const { controls, drive, air } = motion
  const airless = air.filter((a) => a.missing.length)
  const leaks = Array.from(new Set(air.flatMap((a) => a.leaks)))
  const pressed = useRef(new Set<string>())
  const names = controls.map((c, i) => {
    const same = controls.filter((x) => x.kind === c.kind)
    return same.length > 1 ? `${KIND[c.kind].label} ${same.indexOf(controls[i]) + 1}` : KIND[c.kind].label
  })
  const count = controls.length
  const [keys, setKeys] = useState({ ahead: 0, left: 0 })
  const [lit, setLit] = useState<string[]>([])

  // Own keys: which control answers to which key
  const kinds = controls.map((c) => c.kind).join()
  const slots = useMemo(() => controlSlots(kinds ? kinds.split(',') : []), [kinds])
  const [chosen, setChosen] = useState(loadKeys)
  const map = useMemo(() => resolveKeys(slots, chosen), [slots, chosen])
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState<{ at: number; side: 0 | 1; bad?: boolean } | null>(null)
  const choose = (next: typeof chosen | null) => {
    saveKeys(next)
    setChosen(next ?? {})
    setAsking(null)
  }
  const answer = useRef<(e: KeyboardEvent) => void>(() => {})
  answer.current = (e) => {
    if (!asking || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (e.code === 'Escape') return setAsking(null)
    if (!canUseKey(e.code)) return setAsking({ ...asking, bad: true })
    choose({ ...chosen, ...assignKey(slots, map, asking.at, asking.side, e.code) })
  }
  // Before every other key listener of the page, so the new key does not also do something
  useEffect(() => {
    const on = (e: KeyboardEvent) => answer.current(e)
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [])

  // Keyboard: arrows drive, the chosen keys run the controls
  useEffect(() => {
    const steer = () => {
      let ahead = 0
      let left = 0
      pressed.current.forEach((k) => { if (ARROWS[k]) { ahead += ARROWS[k][0]; left += ARROWS[k][1] } })
      engine().steer(ahead, left)
      setKeys({ ahead, left })
    }
    const press = (code: string, down: boolean) => {
      const at = map.findIndex((pair) => pair?.includes(code))
      if (!ARROWS[code] && at < 0) return false
      if (down === pressed.current.has(code)) return true
      if (down) pressed.current.add(code)
      else pressed.current.delete(code)
      if (ARROWS[code]) steer()
      else engine().holdControl(at, down ? (map[at]![0] === code ? 1 : -1) : 0)
      setLit(Array.from(pressed.current))
      return true
    }
    const onDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, [role="dialog"]')) return
      if (press(e.code, true)) e.preventDefault()
    }
    const onUp = (e: KeyboardEvent) => press(e.code, false)
    const drop = () => Array.from(pressed.current).forEach((k) => press(k, false))
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', drop)
    return () => {
      drop()
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', drop)
    }
  }, [engine, map])

  return (
    <div className="motion-stage">
      {drive && (
        <div className="motion-drive">
          <Stick keys={keys} onSteer={(ahead, left) => engine().steer(ahead, left)} />
          <p className="motion-chip"><span className="font-semibold">{tr('ขับรถ Drive')}</span><span className="max-sm:hidden"> {tr('· ปุ่มลูกศร ↑ ↓ ← →')}</span></p>
        </div>
      )}
      <div className="guide-card motion-card">
        {count > 0 && (
          <div className="motion-title">
            <p>{asking ? (asking.bad ? tr('ใช้ได้เฉพาะตัวอักษรกับตัวเลข (ยกเว้น H)') : tr('กดคีย์ที่ต้องการบนคีย์บอร์ด')) : editing ? tr('เลือกปุ่มที่จะเปลี่ยนคีย์') : tr('กดค้าง Hold')}</p>
            {editing && Object.keys(chosen).length > 0 && <Button variant="ghost" size="sm" className="motion-keyset" onClick={() => choose(null)}>{tr('ค่าเดิม')}</Button>}
            <Button variant={editing ? 'default' : 'ghost'} size="sm" className="motion-keyset" onClick={() => { setEditing(!editing); setAsking(null) }}><Keyboard /> {editing ? tr('เสร็จ') : tr('ตั้งคีย์ Keys')}</Button>
          </div>
        )}
        {!count && !drive && !air.length && <p className="guide-note">{tr('ยังไม่มีอะไรให้ขยับ ต่อเพลาเข้ากับมอเตอร์ก่อน แล้วใส่ล้อ เฟือง หรือแขนบนเพลานั้น')}</p>}
        <div className="motion-rows">
          {airless.map((a, i) => <p key={i} className="guide-note"><span className="font-semibold">{tr('{0} ยังไม่ขยับ', a.name)}</span>: {a.missing.join(' · ')}</p>)}
          {leaks.map((text) => <p key={text} className="guide-note">{text}</p>)}
          {controls.map((c, i) => {
            const run = (way: Way) => (down: boolean) => engine().holdControl(i, down ? way : 0)
            const { on, off, en } = KIND[c.kind]
            return (
              <div key={i} className="motion-row">
                <div className="min-w-0 flex-1">
                  <p className="motion-name">{names[i]} {locale !== 'en' && <span className="font-normal">{en}</span>}{c.stuck !== 0 && <span className="motion-end">{tr('สุดระยะ')}</span>}</p>
                  <p className="motion-train">{c.kind === 'piston' ? tr('ก้านสูบออก {0} มม.{1} · หยุดกลางทางไม่ได้', c.stroke, c.group > 1 ? tr(' · {0} กระบอก', c.group) : '') : trainText(c.train, c.ratio)}{c.rpm > 0 && tr(' · {0} รอบ/นาที', round(c.rpm))}{c.motors > 1 && tr(' · มอเตอร์ {0} ตัว', c.motors)}</p>
                </div>
                <div className="motion-keys">
                  {([[1, on, 0], [-1, off, 1]] as const).map(([way, [th, english], side]) => {
                    const code = map[i]?.[side]
                    const cap = code ? <kbd className="motion-cap">{keyName(code)}</kbd> : null
                    if (editing) {
                      const mine = asking?.at === i && asking.side === side
                      return (
                        <Button key={`${way}-key`} variant="outline" className="motion-key" data-lit={mine} aria-label={tr('เปลี่ยนคีย์ {0} {1}', names[i], th)} onClick={() => setAsking(mine ? null : { at: i, side })}>
                          <span>{th}</span>{mine ? <span className="motion-en">{tr('กดคีย์...')}</span> : cap ?? <span className="motion-en">{tr('ยังไม่มีคีย์')}</span>}
                        </Button>
                      )
                    }
                    return <HoldButton key={way} label={`${names[i]} ${th}`} hint={code && tr('คีย์ {0}', keyName(code))} lit={!!code && lit.includes(code)} disabled={c.stuck === way} onHold={run(way)}><span>{th}{cap}</span>{locale !== 'en' && <span className="motion-en">{english}</span>}</HoldButton>
                  })}
                </div>
              </div>
            )
          })}
          {drive && <p className="motion-train px-1">{tr('ล้อ Wheels ·')} {trainText(drive.train, drive.ratio)}{drive.speed > 0 && tr(' · เร็วสุด {0} ม./วินาที', round(drive.speed, 2))}{drive.motors > 1 && tr(' · มอเตอร์ {0} ตัว', drive.motors)}</p>}
        </div>
      </div>
    </div>
  )
}
