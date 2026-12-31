'use client'

// Motion mode controls: hold a button and the motors move the model. Shows the gears and chains the power goes through.

import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import type { Stage } from '@/lib/vex/motion'
import type { BuilderEngine, BuilderState } from './engine'

type Motion = NonNullable<BuilderState['motion']>
type Way = 1 | -1

const KIND = {
  lift: { label: 'แขนยก', on: 'ขึ้น', off: 'ลง' },
  claw: { label: 'กริปเปอร์', on: 'อ้า', off: 'หนีบ' },
  piston: { label: 'กระบอกลม', on: 'ยืด', off: 'หด' },
  spin: { label: 'มอเตอร์', on: 'หมุนไป', off: 'หมุนกลับ' },
} as const
const STAGE = { gear: 'เฟือง', chain: 'โซ่', belt: 'สายพาน' } as const
/** Keys of the first four controls: on, off */
const KEYS = [['KeyQ', 'KeyA'], ['KeyW', 'KeyS'], ['KeyE', 'KeyD'], ['KeyR', 'KeyF']]
const ARROWS: Record<string, [number, number]> = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1] }

const round = (n: number, digits = 1) => Number(n.toFixed(n >= 20 ? 0 : digits)).toLocaleString('th-TH')
const stageText = (s: Stage) => `${STAGE[s.kind]} ${s.from}${s.kind === 'belt' ? ' มม.' : 'T'}→${s.to}${s.kind === 'belt' ? ' มม.' : 'T'}`
/** "โซ่ 6T→24T · โซ่ 6T→24T = ทด 16:1" */
function trainText(train: Stage[], ratio: number) {
  if (!train.length) return 'ต่อตรงกับมอเตอร์'
  return `${train.map(stageText).join(' · ')} = ${ratio >= 1 ? `ทด ${round(ratio)}:1` : `เร่ง 1:${round(1 / ratio)}`}`
}

/** Runs while it is held down: finger, mouse or Space / Enter. */
function HoldButton({ label, hint, disabled, onHold, children }: { label: string; hint?: string; disabled?: boolean; onHold: (down: boolean) => void; children: ReactNode }) {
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
        variant="outline" className="motion-key" aria-label={label} data-end={disabled}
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

  // Keyboard: arrows drive, Q/A W/S E/D R/F run the controls
  useEffect(() => {
    const steer = () => {
      let ahead = 0
      let left = 0
      pressed.current.forEach((k) => { if (ARROWS[k]) { ahead += ARROWS[k][0]; left += ARROWS[k][1] } })
      engine().steer(ahead, left)
    }
    const press = (code: string, down: boolean) => {
      const at = KEYS.findIndex((pair) => pair.includes(code))
      if (!ARROWS[code] && (at < 0 || at >= count)) return false
      if (down === pressed.current.has(code)) return true
      if (down) pressed.current.add(code)
      else pressed.current.delete(code)
      if (ARROWS[code]) steer()
      else engine().holdControl(at, down ? (KEYS[at][0] === code ? 1 : -1) : 0)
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
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', drop)
    }
  }, [engine, count])

  const pad = (label: string, icon: ReactNode, ahead: number, left: number) => (
    <HoldButton label={label} onHold={(d) => engine().steer(d ? ahead : 0, d ? left : 0)}>{icon}</HoldButton>
  )

  return (
    <div className="guide-card motion-card">
      <p className="motion-title">กดค้างเพื่อขยับ</p>
      {!count && !drive && !air.length && <p className="guide-note">ยังไม่มีอะไรให้ขยับ ต่อเพลาเข้ากับมอเตอร์ก่อน แล้วใส่ล้อ เฟือง หรือแขนบนเพลานั้น</p>}
      {airless.map((a, i) => <p key={i} className="guide-note"><span className="font-semibold">{a.name} ยังไม่ขยับ</span>: {a.missing.join(' · ')}</p>)}
      {leaks.map((text) => <p key={text} className="guide-note">{text}</p>)}
      <div className="motion-rows">
        {controls.map((c, i) => {
          const run = (way: Way) => (down: boolean) => engine().holdControl(i, down ? way : 0)
          const key = (n: 0 | 1) => (KEYS[i] ? `คีย์ ${KEYS[i][n].slice(3)}` : undefined)
          return (
            <div key={i} className="motion-row">
              <div className="min-w-0 flex-1">
                <p className="motion-name">{names[i]}{c.stuck !== 0 && <span className="motion-end">สุดระยะ</span>}</p>
                <p className="motion-train">{c.kind === 'piston' ? `ก้านสูบออก ${c.stroke} มม.${c.group > 1 ? ` · ${c.group} กระบอก` : ''} · วาล์วมีแค่ยืดสุดหรือหดสุด หยุดกลางทางไม่ได้` : trainText(c.train, c.ratio)}{c.rpm > 0 && ` · ${round(c.rpm)} รอบ/นาที`}{c.motors > 1 && ` · มอเตอร์ ${c.motors} ตัว`}</p>
              </div>
              <HoldButton label={`${names[i]} ${KIND[c.kind].on}`} hint={key(0)} disabled={c.stuck === 1} onHold={run(1)}>{KIND[c.kind].on}</HoldButton>
              <HoldButton label={`${names[i]} ${KIND[c.kind].off}`} hint={key(1)} disabled={c.stuck === -1} onHold={run(-1)}>{KIND[c.kind].off}</HoldButton>
            </div>
          )
        })}
        {drive && (
          <div className="motion-row">
            <div className="min-w-0 flex-1">
              <p className="motion-name">ขับรถ</p>
              <p className="motion-train">{trainText(drive.train, drive.ratio)}{drive.speed > 0 && ` · วิ่งเร็วสุด ${round(drive.speed, 2)} ม./วินาที`}{drive.motors > 1 && ` · มอเตอร์ ${drive.motors} ตัว`}</p>
            </div>
            <div className="motion-pad">
              {pad('เดินหน้า', <ArrowUp />, 1, 0)}
              {pad('เลี้ยวซ้าย', <ArrowLeft />, 0, 1)}
              {pad('ถอยหลัง', <ArrowDown />, -1, 0)}
              {pad('เลี้ยวขวา', <ArrowRight />, 0, -1)}
            </div>
          </div>
        )}
      </div>
      <div className="guide-close">
        <Tooltip label="กลับท่าเริ่มต้น"><Button variant="ghost" size="icon" aria-label="กลับท่าเริ่มต้น" onClick={() => engine().resetMotion()}><RotateCcw /></Button></Tooltip>
        <Tooltip label="ปิด (Esc)"><Button variant="ghost" size="icon" aria-label="ปิดโหมดขยับ" onClick={() => engine().stopMotion()}><X /></Button></Tooltip>
      </div>
    </div>
  )
}
