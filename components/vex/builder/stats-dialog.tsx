'use client'

// What the robot can do, worked out from its real parts (lib/vex/stats.ts): points 0-100, the real figures under each,
// and what to fix, with a press that selects the parts it is about.

import { ChevronRight, Lightbulb, TriangleAlert } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { formatNumber } from '@/lib/format'
import { STAT_KEYS, type RobotStats, type StatKey, type StatsFacts, type WarningKind, type WheelKind } from '@/lib/vex/stats'

const n = (v: number, digits = 0) => v.toLocaleString('th-TH', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const WHEEL: Record<WheelKind, string> = { tyre: 'ล้อยาง', smooth: 'ล้อลื่น', omni: 'ล้อ Omni' }
const gearText = (ratio: number) => (Math.abs(ratio - 1) < 0.005 ? 'ต่อตรง 1:1' : ratio > 1 ? `ทดช้าลง ${n(ratio, 1)}:1` : `ทดเร็วขึ้น 1:${n(1 / ratio, 1)}`)

const STAT: Record<StatKey, { label: string; fact: (f: StatsFacts) => string }> = {
  speed: { label: 'ความเร็ว', fact: (f) => `${n(f.speed, 2)} เมตรต่อวินาที · ${gearText(f.ratio)}` },
  accel: { label: 'ออกตัว', fact: (f) => (f.speed ? `ถึงเกือบเต็มความเร็วใน ${n(f.accel, 2)} วินาที` : 'ยังวิ่งไม่ได้') },
  push: { label: 'แรงดัน', fact: (f) => `ดันได้ ${n(f.push, 1)} นิวตัน (ราว ${formatNumber(Math.round((f.push / 9.81) * 1000))} กรัม) · ${f.pushLimit === 'grip' ? 'ถ้าดันแรงกว่านี้ล้อจะลื่น' : 'สุดแรงมอเตอร์'}` },
  side: { label: 'ต้านแรงด้านข้าง', fact: (f) => `โดนดันด้านข้างได้ ${n(f.side, 1)} นิวตันก่อนไถล` },
  turn: { label: 'การเลี้ยว', fact: (f) => (f.turn ? `หมุนตัว ${n(f.turn)} องศาต่อวินาที${f.turnSpare < 0.5 ? ' แต่ล้อไถพื้น เลี้ยวฝืด' : ''}` : 'หมุนตัวอยู่กับที่ไม่ไหว') },
  balance: { label: 'ความมั่นคง', fact: (f) => `เอียงหน้า-หลังได้ ${n(f.tipLong)}° ด้านข้าง ${n(f.tipSide)}° ก่อนล้ม` },
  endurance: { label: 'แบตเตอรี่', fact: (f) => (f.minutes ? `วิ่งได้ราว ${n(f.minutes)} นาที · มอเตอร์ขับ ${f.driveMotors} ตัว` : 'ไม่มีมอเตอร์ขับล้อ') },
  quality: { label: 'คุณภาพการประกอบ', fact: () => 'เต็ม 100 หักตามจุดที่ต้องแก้ด้านล่าง' },
}

/** `tip` = good to know, takes no points */
const WARNING: Record<WarningKind, { text: string; tip?: boolean }> = {
  noBrain: { text: 'ยังไม่มี Brain หุ่นจริงจะสั่งงานไม่ได้' },
  noBattery: { text: 'ยังไม่ได้ใส่แบตเตอรี่ใน Brain' },
  noDrive: { text: 'ยังไม่มีมอเตอร์ที่หมุนล้อได้ เช็คเพลาระหว่างมอเตอร์กับล้อ' },
  tips: { text: 'จุดศูนย์ถ่วงอยู่นอกล้อ หุ่นจะล้ม ย้ายของหนักเข้ากลาง หรือเพิ่มล้อ' },
  drags: { text: 'มีชิ้นส่วนลากพื้น ยกให้สูงขึ้นหรือใช้ล้อใหญ่ขึ้น' },
  light: { text: 'ล้อที่มีมอเตอร์แทบไม่ได้รับน้ำหนัก ล้อจะหมุนฟรี ย้ายของหนักมาใกล้ล้อนี้' },
  rub: { text: 'ล้อหรือเฟืองชิดโครงเกินไป จะเสียดสีกัน ใส่ Spacer คั่น' },
  wobble: { text: 'เพลายึดไว้ด้านเดียว ล้อจะส่าย เพิ่มคานรับอีกด้าน' },
  loose: { text: 'เพลาไม่มีตัวล็อก เลื่อนหลุดได้ ใส่ Rubber Shaft Collar' },
  stiff: { text: 'เลี้ยวฝืด ล้อยางคู่ที่ไม่มีมอเตอร์ไถพื้น ลองเปลี่ยนคู่นี้เป็นล้อ Omni หรือวางล้อให้ชิดกันขึ้น', tip: true },
  tooFast: { text: 'ทดเร็วเกินแรงมอเตอร์ ออกตัวช้าและดันของไม่ไหว ลดอัตราทดลง', tip: true },
  tooStrong: { text: 'แรงมอเตอร์เหลือ ใช้เฟืองทดให้เร็วขึ้นได้อีก', tip: true },
}

export function StatsDialog({ open, stats, onClose, onShow }: { open: boolean; stats: RobotStats | null; onClose: () => void; onShow: (uids: number[]) => void }) {
  const f = stats?.facts
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>ค่าสแตทหุ่น</DialogTitle>
          <DialogDescription className="text-base">
            {f
              ? `หนัก${f.massEst ? 'ราว' : ''} ${formatNumber(f.mass)} กรัม · มอเตอร์ ${f.motors} ตัว${f.wheels.map((w) => ` · ${WHEEL[w.kind]} ${w.mm} มม. ${w.count} ล้อ`).join('')}`
              : 'คำนวณโมเดลนี้ไม่ได้'}
          </DialogDescription>
        </DialogHeader>
        {stats && f && (
          <>
            <div className="robot-stats">
              {STAT_KEYS.map((k) => (
                <div key={k} className="robot-stat">
                  <p className="robot-stat-head"><span>{STAT[k].label}</span><span className="num">{stats.scores[k]}</span></p>
                  <Progress value={stats.scores[k]} className="h-2.5" aria-label={STAT[k].label} />
                  <p className="robot-stat-fact">{STAT[k].fact(f)}</p>
                </div>
              ))}
            </div>
            {stats.warnings.length > 0 && (
              <ul className="space-y-2">
                {[...stats.warnings].sort((a, b) => Number(!!WARNING[a.kind].tip) - Number(!!WARNING[b.kind].tip)).map((w) => {
                  const { text, tip } = WARNING[w.kind]
                  const inside = <>{tip ? <Lightbulb /> : <TriangleAlert />}<span className="min-w-0 flex-1">{text}</span></>
                  return (
                    <li key={w.kind}>
                      {w.parts.length ? (
                        <button type="button" className="robot-tip press-flat" data-bad={!tip} onClick={() => onShow(w.parts)}>
                          {inside}<span className="shrink-0 font-semibold text-primary">ดูจุดนี้</span><ChevronRight />
                        </button>
                      ) : <p className="robot-tip" data-bad={!tip}>{inside}</p>}
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="text-base text-muted-foreground">คิดจากแรงมอเตอร์ เฟือง ล้อ และน้ำหนักของชิ้นส่วนจริง ค่าความฝืดของล้อและแบตเตอรี่ยังเป็นค่าประมาณ</p>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
