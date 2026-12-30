'use client'

// components/reports/phone/teacher-monthly-phone.tsx — teacher list of /reports/teacher-monthly on phones:
// one card per teacher; the "ยังไม่เช็ค N คาบ" pills open the list of sessions in a sheet (desktop = hover).

import { useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Pill } from '@/components/ui/pill'
import { dayLabel, grade, pct, type SessionRef, type TeacherRow } from '@/lib/teacher-kpi'
import { ReportMeter, type ReportTone } from './report-blocks'

interface SessionSheet { title: string; list: SessionRef[] }

export function TeacherMonthlyPhone({ rows }: { rows: TeacherRow[] }) {
  const [sheet, setSheet] = useState<SessionSheet | null>(null)

  const listBtn = (r: TeacherRow, tone: ReportTone, text: string, list: SessionRef[]) => list.length > 0 && (
    <button type="button" className="tone-btn m-pressable" data-tone={tone} onClick={() => setSheet({ title: `${r.nickname} · ${text}`, list })}>{text}</button>
  )
  const rate = (value: number, total: number) => (
    <><span className="num">{value}/{total}</span>{total > 0 && <span className="num font-normal text-muted-foreground"> {pct(value, total)}%</span>}</>
  )

  return (
    <div className="space-y-3">
      {rows.map((r) => {
        const g = grade(r)
        return (
          <article key={r.id} className="soft-card py-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold leading-snug">{r.nickname}</h2>
                {r.name && r.name !== r.nickname && <p className="truncate text-sm text-muted-foreground">{r.name}</p>}
              </div>
              {g && <Pill tone={g.tone}>{g.label}</Pill>}
            </div>
            <p className="mb-1 mt-2 flex flex-wrap gap-x-3 text-muted-foreground">
              <span>สอน <b className="num text-foreground">{r.sessions}</b> คาบ</span>
              <span>ชดเชย <span className="num">{r.makeupTotal}</span></span>
              <span>ทดลอง <span className="num">{r.trialTotal}</span></span>
              {r.photoSessions > 0 && <span className="inline-flex items-center gap-1"><ImageIcon className="size-4" />แนบรูป <span className="num">{r.photoSessions}</span></span>}
            </p>
            <ReportMeter label="เช็คชื่อแล้ว" value={rate(r.checked, r.sessions)} percent={pct(r.checked, r.sessions)} tone="blue" />
            <ReportMeter label="ครูเช็คเอง" value={rate(r.selfChecked, r.sessions)} percent={pct(r.selfChecked, r.sessions)} tone="violet" />
            <ReportMeter label="ส่ง Feedback" value={rate(r.fbSessions, r.sessions)} percent={pct(r.fbSessions, r.sessions)} tone="green" />
            <ReportMeter label="นักเรียนที่ได้ Feedback" value={rate(r.fbStudents, r.attended)} percent={pct(r.fbStudents, r.attended)} tone="magenta" />
            {(r.uncheckedList.length > 0 || r.noFbList.length > 0 || r.otherCheckedList.length > 0) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {listBtn(r, 'red', `ยังไม่เช็ค ${r.uncheckedList.length} คาบ`, r.uncheckedList)}
                {listBtn(r, 'yellow', `ไม่ส่ง Feedback ${r.noFbList.length} คาบ`, r.noFbList)}
                {listBtn(r, 'slate', `คนอื่นเช็คให้ ${r.otherChecked + r.unknownChecked} คาบ`, r.otherCheckedList)}
              </div>
            )}
          </article>
        )
      })}

      <Dialog open={!!sheet} onOpenChange={(o) => !o && setSheet(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{sheet?.title}</DialogTitle></DialogHeader>
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto text-base">
            {sheet?.list.map((s, i) => (
              <li key={`${s.date}-${s.label}-${i}`} className="py-2.5">
                <p className="break-words font-medium">{s.label}</p>
                <p className="text-sm text-muted-foreground">{dayLabel(s.date)} · ครั้งที่ <span className="num">{s.no}</span>{s.by && ` · เช็คโดย ${s.by}`}</p>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  )
}
