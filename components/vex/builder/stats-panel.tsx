'use client'

// What the robot can do, worked out from its real parts (lib/vex/stats.ts): points 0-100, the real figures under each,
// and what to fix, with a press that selects the parts it is about.

import { useState } from 'react'
import { ChevronDown, Lightbulb, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { formatNumber } from '@/lib/format'
import { SETS, STAT_KEYS, type RobotStats, type StatKey, type StatsFacts, type WarningKind, type WheelKind } from '@/lib/vex/stats'
import { tr } from '@/lib/i18n'
import { StatIcon } from './stat-icon'

const n = (v: number, digits = 0) => v.toLocaleString('th-TH', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const WHEEL: Record<WheelKind, string> = { tyre: tr('ล้อยาง'), smooth: tr('ล้อลื่น'), omni: tr('ล้อ Omni'), mecanum: tr('ล้อ Mecanum') }
const gearText = (ratio: number) => (Math.abs(ratio - 1) < 0.005 ? tr('ต่อตรง 1:1') : ratio > 1 ? tr('ทดช้าลง {0}:1', n(ratio, 1)) : tr('ทดเร็วขึ้น 1:{0}', n(1 / ratio, 1)))

/** The figure that gives 100 points */
const full = (f: StatsFacts, k: Exclude<StatKey, 'quality'>) => { const v = SETS[f.set].scale[k][1]; return n(v, v < 0.1 ? 2 : v < 1 ? 1 : 0) }

/** `from` = what the figure is worked out from, in words a child can follow */
const STAT: Record<StatKey, { label: string; tone: string; fact: (f: StatsFacts) => string; from: (f: StatsFacts) => string }> = {
  speed: { label: tr('ความเร็ว'), tone: 'blue', fact: (f) => tr('{0} เมตรต่อวินาที · {1}', n(f.speed, 2), gearText(f.ratio)),
    from: (f) => tr('มอเตอร์ {0} หมุน {1} รอบต่อนาที ผ่านเฟืองแล้วล้อหมุน {2} รอบ คูณกับเส้นรอบวงล้อ{3} แล้วหักแรงฝืดของล้อ เต็ม 100 = {4} เมตรต่อวินาที', f.set === 'v5' ? 'V5' : 'IQ', n(f.rpm), n(f.rpm / f.ratio), f.wheels[0] ? tr(' {0} มม.', f.wheels[0].mm) : '', full(f, 'speed')) },
  accel: { label: tr('ออกตัว'), tone: 'orange', fact: (f) => (f.speed ? tr('ถึงเกือบเต็มความเร็วใน {0} วินาที', n(f.accel, 2)) : tr('ยังวิ่งไม่ได้')),
    from: (f) => tr('แรงที่ล้อดันพื้นได้ หารด้วยน้ำหนักหุ่น {0} กรัม ยิ่งเบายิ่งออกตัวไว เต็ม 100 = {1} วินาที', formatNumber(f.mass), full(f, 'accel')) },
  push: { label: tr('แรงดัน'), tone: 'red', fact: (f) => tr('ดันได้ {0} นิวตัน (ราว {1} กรัม) · {2}', n(f.push, 1), formatNumber(Math.round((f.push / 9.81) * 1000)), f.pushLimit === 'grip' ? tr('ถ้าดันแรงกว่านี้ล้อจะลื่น') : tr('สุดแรงมอเตอร์')),
    from: (f) => tr('เลือกค่าที่น้อยกว่าระหว่าง แรงบิดมอเตอร์ {0} ตัว (ตัวละ {1} นิวตันเมตร) ผ่านเฟืองลงล้อ กับแรงเกาะพื้น ซึ่งมาจากชนิดล้อและน้ำหนักที่กดล้อขับ เต็ม 100 = {2} นิวตัน', f.driveMotors, n(f.stall, 2), full(f, 'push')) },
  side: { label: tr('ต้านแรงด้านข้าง'), tone: 'violet', fact: (f) => tr('โดนดันด้านข้างได้ {0} นิวตันก่อนไถล', n(f.side, 1)),
    from: (f) => tr('น้ำหนักที่กดแต่ละล้อ คูณความฝืดด้านข้างของล้อชนิดนั้น ล้อยางเกาะดี ล้อ Omni ไถลง่าย เต็ม 100 = {0} นิวตัน (ความฝืดเป็นค่าประมาณ)', full(f, 'side')) },
  turn: { label: tr('การเลี้ยว'), tone: 'aqua', fact: (f) => (f.turn ? tr('หมุนตัว {0} องศาต่อวินาที{1}', n(f.turn), f.turnSpare < 0.5 ? tr(' แต่ล้อไถพื้น เลี้ยวฝืด') : '') : tr('หมุนตัวอยู่กับที่ไม่ไหว')),
    from: (f) => tr('ความเร็วล้อ หารด้วยระยะล้อถึงจุดหมุน แล้วดูว่าแรงมอเตอร์เหลือแค่ไหนหลังหักแรงที่ล้อไถพื้น ถ้าเหลือน้อยจะโดนหักคะแนน เต็ม 100 = {0} องศาต่อวินาที', full(f, 'turn')) },
  balance: { label: tr('ความมั่นคง'), tone: 'green', fact: (f) => tr('เอียงหน้า-หลังได้ {0}° ด้านข้าง {1}° ก่อนล้ม', n(f.tipLong), n(f.tipSide)),
    from: (f) => tr('จุดศูนย์ถ่วงสูงจากพื้น {0} มม. เทียบกับระยะห่างของล้อ ยิ่งเตี้ยและล้อยิ่งกว้างยิ่งล้มยาก เต็ม 100 = เอียงได้ {1} องศา', n(f.high), full(f, 'balance')) },
  endurance: { label: tr('แบตเตอรี่'), tone: 'yellow', fact: (f) => (f.minutes ? tr('วิ่งได้ราว {0} นาที · มอเตอร์ขับ {1} ตัว', n(f.minutes), f.driveMotors) : tr('ไม่มีมอเตอร์ขับล้อ')),
    from: (f) => tr('ไฟในแบตเตอรี่ หารด้วยไฟที่ Brain และมอเตอร์ขับ {0} ตัวใช้ เต็ม 100 = {1} นาที (เป็นค่าประมาณ)', f.driveMotors, full(f, 'endurance')) },
  quality: { label: tr('คุณภาพการประกอบ'), tone: 'magenta', fact: () => tr('เต็ม 100 หักตามจุดที่ต้องแก้ด้านล่าง'),
    from: () => tr('ตรวจช่องว่างข้างล้อและเฟือง คานที่รับเพลา ตัวล็อกเพลา Brain แบตเตอรี่ และจุดศูนย์ถ่วง เจอจุดผิดหักจุดละ 4-40 คะแนน') },
}

/** `tip` = good to know, takes no points */
const WARNING: Record<WarningKind, { text: string; tip?: boolean }> = {
  noBrain: { text: tr('ยังไม่มี Brain หุ่นจริงจะสั่งงานไม่ได้') },
  noBattery: { text: tr('ยังไม่ได้ใส่แบตเตอรี่') },
  noDrive: { text: tr('ยังไม่มีมอเตอร์ที่หมุนล้อได้ เช็คเพลาระหว่างมอเตอร์กับล้อ') },
  tips: { text: tr('จุดศูนย์ถ่วงอยู่นอกล้อ หุ่นจะล้ม ย้ายของหนักเข้ากลาง หรือเพิ่มล้อ') },
  drags: { text: tr('มีชิ้นส่วนลากพื้น ยกให้สูงขึ้นหรือใช้ล้อใหญ่ขึ้น') },
  light: { text: tr('ล้อที่มีมอเตอร์แทบไม่ได้รับน้ำหนัก ล้อจะหมุนฟรี ย้ายของหนักมาใกล้ล้อนี้') },
  rub: { text: tr('ล้อหรือเฟืองชิดโครงเกินไป จะเสียดสีกัน ใส่ Spacer คั่น') },
  wobble: { text: tr('เพลายึดไว้ด้านเดียว ล้อจะส่าย เพิ่มคานรับอีกด้าน') },
  loose: { text: tr('เพลาไม่มีตัวล็อก เลื่อนหลุดได้ ใส่ Shaft Collar') },
  stiff: { text: tr('เลี้ยวฝืด ล้อยางคู่ที่ไม่มีมอเตอร์ไถพื้น ลองเปลี่ยนคู่นี้เป็นล้อ Omni หรือวางล้อให้ชิดกันขึ้น'), tip: true },
  tooFast: { text: tr('ทดเร็วเกินแรงมอเตอร์ ออกตัวช้าและดันของไม่ไหว ลดอัตราทดลง'), tip: true },
  tooStrong: { text: tr('แรงมอเตอร์เหลือ ใช้เฟืองทดให้เร็วขึ้นได้อีก'), tip: true },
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
    <aside className="stats-pop" aria-label={tr('ค่าสแตทหุ่น')}>
      <header className="stats-pop-head">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{tr('ค่าสแตทหุ่น')}</h2>
          {f && <p className="robot-stat-fact">{f.massEst ? tr('หนักราว {0} กรัม · มอเตอร์ {1} ตัว', formatNumber(f.mass), f.motors) : tr('หนัก {0} กรัม · มอเตอร์ {1} ตัว', formatNumber(f.mass), f.motors)}{f.wheels.map((w) => tr(' · {0} {1} มม. {2} ล้อ', WHEEL[w.kind], w.mm, w.count)).join('')}</p>}
        </div>
        <Button variant="ghost" size="icon" className="-mr-2 -mt-2 shrink-0" aria-label={tr('ปิดค่าสแตท')} onClick={onClose}><X className="size-5" /></Button>
      </header>
      {!stats || !f ? <p className="text-base text-muted-foreground">{tr('คำนวณโมเดลนี้ไม่ได้')}</p> : (
        <>
          <div>
            {STAT_KEYS.map((k) => (
              <button key={k} type="button" className="robot-stat press-flat" data-tone={STAT[k].tone} aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>
                <span className="robot-stat-icon"><StatIcon name={k} /></span>
                <span className="min-w-0 flex-1">
                  <span className="robot-stat-head"><span>{STAT[k].label}</span><span className="num">{stats.scores[k]}</span></span>
                  <Progress value={stats.scores[k]} className="robot-stat-bar" aria-label={STAT[k].label} />
                  <span className="robot-stat-fact">{STAT[k].fact(f)}</span>
                  {open === k && <span className="robot-stat-from"><b>{tr('คิดจาก')}</b> {STAT[k].from(f)}</span>}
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
                const inside = <>{tip ? <Lightbulb /> : <TriangleAlert />}<span className="min-w-0 flex-1">{text}{show && <span className="block font-semibold text-primary">{tr('ดูจุดนี้')}</span>}</span></>
                return <li key={w.kind}>{show ? <button type="button" className="robot-tip press-flat" data-bad={!tip} onClick={() => onShow(w.parts)}>{inside}</button> : <p className="robot-tip" data-bad={!tip}>{inside}</p>}</li>
              })}
            </ul>
          )}
        </>
      )}
    </aside>
  )
}
