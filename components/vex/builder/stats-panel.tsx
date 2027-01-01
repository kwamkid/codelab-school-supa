'use client'

// What the robot can do, worked out from its real parts (lib/vex/stats.ts): points 0-100, the real figures under each,
// and what to fix, with a press that selects the parts it is about.

import { useState } from 'react'
import { ChevronDown, Lightbulb, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { formatNumber } from '@/lib/format'
import { SETS, STAT_KEYS, type RobotStats, type StatKey, type StatsFacts, type WarningKind, type WheelKind } from '@/lib/vex/stats'
import { StatIcon } from './stat-icon'

const n = (v: number, digits = 0) => v.toLocaleString('th-TH', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const WHEEL: Record<WheelKind, string> = { tyre: 'ล้อยาง', smooth: 'ล้อลื่น', omni: 'ล้อ Omni', mecanum: 'ล้อ Mecanum' }
const gearText = (ratio: number) => (Math.abs(ratio - 1) < 0.005 ? 'ต่อตรง 1:1' : ratio > 1 ? `ทดช้าลง ${n(ratio, 1)}:1` : `ทดเร็วขึ้น 1:${n(1 / ratio, 1)}`)

/** The figure that gives 100 points */
const full = (f: StatsFacts, k: Exclude<StatKey, 'quality'>) => { const v = SETS[f.set].scale[k][1]; return n(v, v < 0.1 ? 2 : v < 1 ? 1 : 0) }

/** `from` = what the figure is worked out from, in words a child can follow */
const STAT: Record<StatKey, { label: string; tone: string; fact: (f: StatsFacts) => string; from: (f: StatsFacts) => string }> = {
  speed: { label: 'ความเร็ว', tone: 'blue', fact: (f) => `${n(f.speed, 2)} เมตรต่อวินาที · ${gearText(f.ratio)}`,
    from: (f) => `มอเตอร์ ${f.set === 'v5' ? 'V5' : 'IQ'} หมุน ${n(f.rpm)} รอบต่อนาที ผ่านเฟืองแล้วล้อหมุน ${n(f.rpm / f.ratio)} รอบ คูณกับเส้นรอบวงล้อ${f.wheels[0] ? ` ${f.wheels[0].mm} มม.` : ''} แล้วหักแรงฝืดของล้อ เต็ม 100 = ${full(f, 'speed')} เมตรต่อวินาที` },
  accel: { label: 'ออกตัว', tone: 'orange', fact: (f) => (f.speed ? `ถึงเกือบเต็มความเร็วใน ${n(f.accel, 2)} วินาที` : 'ยังวิ่งไม่ได้'),
    from: (f) => `แรงที่ล้อดันพื้นได้ หารด้วยน้ำหนักหุ่น ${formatNumber(f.mass)} กรัม ยิ่งเบายิ่งออกตัวไว เต็ม 100 = ${full(f, 'accel')} วินาที` },
  push: { label: 'แรงดัน', tone: 'red', fact: (f) => `ดันได้ ${n(f.push, 1)} นิวตัน (ราว ${formatNumber(Math.round((f.push / 9.81) * 1000))} กรัม) · ${f.pushLimit === 'grip' ? 'ถ้าดันแรงกว่านี้ล้อจะลื่น' : 'สุดแรงมอเตอร์'}`,
    from: (f) => `เลือกค่าที่น้อยกว่าระหว่าง แรงบิดมอเตอร์ ${f.driveMotors} ตัว (ตัวละ ${n(f.stall, 2)} นิวตันเมตร) ผ่านเฟืองลงล้อ กับแรงเกาะพื้น ซึ่งมาจากชนิดล้อและน้ำหนักที่กดล้อขับ เต็ม 100 = ${full(f, 'push')} นิวตัน` },
  side: { label: 'ต้านแรงด้านข้าง', tone: 'violet', fact: (f) => `โดนดันด้านข้างได้ ${n(f.side, 1)} นิวตันก่อนไถล`,
    from: (f) => `น้ำหนักที่กดแต่ละล้อ คูณความฝืดด้านข้างของล้อชนิดนั้น ล้อยางเกาะดี ล้อ Omni ไถลง่าย เต็ม 100 = ${full(f, 'side')} นิวตัน (ความฝืดเป็นค่าประมาณ)` },
  turn: { label: 'การเลี้ยว', tone: 'aqua', fact: (f) => (f.turn ? `หมุนตัว ${n(f.turn)} องศาต่อวินาที${f.turnSpare < 0.5 ? ' แต่ล้อไถพื้น เลี้ยวฝืด' : ''}` : 'หมุนตัวอยู่กับที่ไม่ไหว'),
    from: (f) => `ความเร็วล้อ หารด้วยระยะล้อถึงจุดหมุน แล้วดูว่าแรงมอเตอร์เหลือแค่ไหนหลังหักแรงที่ล้อไถพื้น ถ้าเหลือน้อยจะโดนหักคะแนน เต็ม 100 = ${full(f, 'turn')} องศาต่อวินาที` },
  balance: { label: 'ความมั่นคง', tone: 'green', fact: (f) => `เอียงหน้า-หลังได้ ${n(f.tipLong)}° ด้านข้าง ${n(f.tipSide)}° ก่อนล้ม`,
    from: (f) => `จุดศูนย์ถ่วงสูงจากพื้น ${n(f.high)} มม. เทียบกับระยะห่างของล้อ ยิ่งเตี้ยและล้อยิ่งกว้างยิ่งล้มยาก เต็ม 100 = เอียงได้ ${full(f, 'balance')} องศา` },
  endurance: { label: 'แบตเตอรี่', tone: 'yellow', fact: (f) => (f.minutes ? `วิ่งได้ราว ${n(f.minutes)} นาที · มอเตอร์ขับ ${f.driveMotors} ตัว` : 'ไม่มีมอเตอร์ขับล้อ'),
    from: (f) => `ไฟในแบตเตอรี่ หารด้วยไฟที่ Brain และมอเตอร์ขับ ${f.driveMotors} ตัวใช้ เต็ม 100 = ${full(f, 'endurance')} นาที (เป็นค่าประมาณ)` },
  quality: { label: 'คุณภาพการประกอบ', tone: 'magenta', fact: () => 'เต็ม 100 หักตามจุดที่ต้องแก้ด้านล่าง',
    from: () => 'ตรวจช่องว่างข้างล้อและเฟือง คานที่รับเพลา ตัวล็อกเพลา Brain แบตเตอรี่ และจุดศูนย์ถ่วง เจอจุดผิดหักจุดละ 4-40 คะแนน' },
}

/** `tip` = good to know, takes no points */
const WARNING: Record<WarningKind, { text: string; tip?: boolean }> = {
  noBrain: { text: 'ยังไม่มี Brain หุ่นจริงจะสั่งงานไม่ได้' },
  noBattery: { text: 'ยังไม่ได้ใส่แบตเตอรี่' },
  noDrive: { text: 'ยังไม่มีมอเตอร์ที่หมุนล้อได้ เช็คเพลาระหว่างมอเตอร์กับล้อ' },
  tips: { text: 'จุดศูนย์ถ่วงอยู่นอกล้อ หุ่นจะล้ม ย้ายของหนักเข้ากลาง หรือเพิ่มล้อ' },
  drags: { text: 'มีชิ้นส่วนลากพื้น ยกให้สูงขึ้นหรือใช้ล้อใหญ่ขึ้น' },
  light: { text: 'ล้อที่มีมอเตอร์แทบไม่ได้รับน้ำหนัก ล้อจะหมุนฟรี ย้ายของหนักมาใกล้ล้อนี้' },
  rub: { text: 'ล้อหรือเฟืองชิดโครงเกินไป จะเสียดสีกัน ใส่ Spacer คั่น' },
  wobble: { text: 'เพลายึดไว้ด้านเดียว ล้อจะส่าย เพิ่มคานรับอีกด้าน' },
  loose: { text: 'เพลาไม่มีตัวล็อก เลื่อนหลุดได้ ใส่ Shaft Collar' },
  stiff: { text: 'เลี้ยวฝืด ล้อยางคู่ที่ไม่มีมอเตอร์ไถพื้น ลองเปลี่ยนคู่นี้เป็นล้อ Omni หรือวางล้อให้ชิดกันขึ้น', tip: true },
  tooFast: { text: 'ทดเร็วเกินแรงมอเตอร์ ออกตัวช้าและดันของไม่ไหว ลดอัตราทดลง', tip: true },
  tooStrong: { text: 'แรงมอเตอร์เหลือ ใช้เฟืองทดให้เร็วขึ้นได้อีก', tip: true },
}

interface StatsPanelProps {
  stats: RobotStats | null
  onClose: () => void
  /** select the parts of a warning; none = look only */
  onShow?: (uids: number[]) => void
}

/** Floats next to the tools, over the model: build on and watch it change. Press a line to see what it comes from. */
export function StatsPanel({ stats, onClose, onShow }: StatsPanelProps) {
  const [open, setOpen] = useState<StatKey | null>(null)
  const f = stats?.facts
  return (
    <aside className="stats-pop" aria-label="ค่าสแตทหุ่น">
      <header className="stats-pop-head">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">ค่าสแตทหุ่น</h2>
          {f && <p className="robot-stat-fact">หนัก{f.massEst ? 'ราว' : ''} {formatNumber(f.mass)} กรัม · มอเตอร์ {f.motors} ตัว{f.wheels.map((w) => ` · ${WHEEL[w.kind]} ${w.mm} มม. ${w.count} ล้อ`).join('')}</p>}
        </div>
        <Button variant="ghost" size="icon" className="-mr-2 -mt-2 shrink-0" aria-label="ปิดค่าสแตท" onClick={onClose}><X className="size-5" /></Button>
      </header>
      {!stats || !f ? <p className="text-base text-muted-foreground">คำนวณโมเดลนี้ไม่ได้</p> : (
        <>
          <div>
            {STAT_KEYS.map((k) => (
              <button key={k} type="button" className="robot-stat press-flat" data-tone={STAT[k].tone} aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>
                <span className="robot-stat-icon"><StatIcon name={k} /></span>
                <span className="min-w-0 flex-1">
                  <span className="robot-stat-head"><span>{STAT[k].label}</span><span className="num">{stats.scores[k]}</span></span>
                  <Progress value={stats.scores[k]} className="robot-stat-bar" aria-label={STAT[k].label} />
                  <span className="robot-stat-fact">{STAT[k].fact(f)}</span>
                  {open === k && <span className="robot-stat-from"><b>คิดจาก</b> {STAT[k].from(f)}</span>}
                </span>
                <ChevronDown className="robot-stat-more" />
              </button>
            ))}
          </div>
          {stats.warnings.length > 0 && (
            <ul className="space-y-2">
              {[...stats.warnings].sort((a, b) => Number(!!WARNING[a.kind].tip) - Number(!!WARNING[b.kind].tip)).map((w) => {
                const { text, tip } = WARNING[w.kind]
                const show = onShow && w.parts.length > 0
                const inside = <>{tip ? <Lightbulb /> : <TriangleAlert />}<span className="min-w-0 flex-1">{text}{show && <span className="block font-semibold text-primary">ดูจุดนี้</span>}</span></>
                return <li key={w.kind}>{show ? <button type="button" className="robot-tip press-flat" data-bad={!tip} onClick={() => onShow(w.parts)}>{inside}</button> : <p className="robot-tip" data-bad={!tip}>{inside}</p>}</li>
              })}
            </ul>
          )}
        </>
      )}
    </aside>
  )
}
