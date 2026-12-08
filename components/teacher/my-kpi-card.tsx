'use client'

// Teacher home: "ผลงานของฉัน" (or a chosen teacher, executive view) — the signed-in teacher's own monthly KPI
// (same numbers + grade as /reports/teacher-monthly, via lib/teacher-kpi.ts)
// plus a plain list of what to fix. Clicking a session date jumps the page to
// that day so the teacher can check it right away.

import { useEffect, useState } from 'react'
import { authFetch } from '@/lib/auth-fetch'
import { Card, CardContent } from '@/components/ui/card'
import { KpiCard } from '@/components/ui/kpi-card'
import { Pill } from '@/components/ui/pill'
import { MonthPicker } from '@/components/ui/calendar'
import { cn } from '@/lib/utils'
import { type TeacherRow, type Advice, dayLabel, pct, grade, teacherAdvice } from '@/lib/teacher-kpi'
import { CalendarCheck, UserCheck, MessageSquare, Users, AlertCircle, AlertTriangle, CheckCircle2, Loader2, Trophy } from 'lucide-react'

export interface MyKpi {
  month: string
  partial: boolean
  cutoff: string
  row: TeacherRow | null
}

const TONE = {
  bad: { icon: AlertCircle, box: 'bg-red-50 border-red-200', text: 'text-red-700', chip: 'bg-white border-red-200 text-red-700 hover:bg-red-100' },
  warn: { icon: AlertTriangle, box: 'bg-amber-50 border-amber-200', text: 'text-amber-800', chip: 'bg-white border-amber-200 text-amber-800 hover:bg-amber-100' },
  good: { icon: CheckCircle2, box: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', chip: '' },
} as const

function AdviceItem({ a, onPickDate }: { a: Advice; onPickDate?: (date: string) => void }) {
  const t = TONE[a.tone]
  const Icon = t.icon
  const shown = a.sessions?.slice(0, 10) || []
  return (
    <div className={cn('rounded-lg border p-3', t.box)}>
      <div className={cn('flex items-start gap-2', t.text)}>
        <Icon className="h-5 w-5 shrink-0 mt-0.5" />
        <span>{a.text}</span>
      </div>
      {shown.length > 0 && (
        <div className="mt-2 ml-7 flex flex-wrap gap-1.5">
          {shown.map((s, i) => (
            <button
              key={`${s.date}-${i}`}
              type="button"
              onClick={() => onPickDate?.(s.date)}
              className={cn('rounded-full border px-2.5 py-0.5 text-sm', t.chip)}
            >
              {dayLabel(s.date)} · {s.label} ครั้งที่ {s.no}
              {s.by ? ` (${s.by})` : ''}
            </button>
          ))}
          {a.sessions!.length > shown.length && (
            <span className={cn('text-sm self-center', t.text)}>และอีก {a.sessions!.length - shown.length} คาบ</span>
          )}
        </div>
      )}
    </div>
  )
}

/** Loads the KPI once; the page passes the result to both cards below. */
export function useTeacherKpi(teacherId: string | undefined, month: string) {
  const [data, setData] = useState<MyKpi | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    if (!teacherId) { setData(null); setLoading(false); return }
    setLoading(true)
    ;(async () => {
      try {
        const res = await authFetch(`/api/teacher/my-kpi?month=${month}${teacherId ? `&teacherId=${teacherId}` : ''}`)
        const json = await res.json()
        if (active && res.ok) setData(json)
      } catch (e) {
        console.error('[my-kpi] load error:', e)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [month, teacherId])

  return { data, loading }
}

/** Top of the teacher page: month picker + grade + 4 KPI tiles. */
export function TeacherKpiSummary({ data, loading, month, onMonthChange, teacherLabel }: {
  data: MyKpi | null
  loading: boolean
  month: string
  onMonthChange: (m: string) => void
  /** executive view: whose numbers these are (omit = "ของฉัน") */
  teacherLabel?: string
}) {
  const r = data?.row
  const g = r ? grade(r) : null

  return (
    <Card className="py-0">
      <CardContent className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Trophy className="h-5 w-5 text-orange-500" />
              {teacherLabel ? `ผลงานของครู${teacherLabel}` : 'ผลงานของฉัน'}
              {g && <Pill tone={g.tone}>{g.label}</Pill>}
            </h2>
            <p className="text-gray-500 mt-0.5">
              นับคาบที่สอนจริงถึงวันนี้{data?.partial ? ' (เดือนนี้ยังไม่จบ)' : ''} · ผลประเมินดูจากสัดส่วนคาบที่ส่ง Feedback
            </p>
          </div>
          <MonthPicker value={month} onChange={onMonthChange} />
        </div>

        {loading && !data ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : !r ? (
          <p className="text-gray-500 py-6 text-center">เดือนนี้ยังไม่มีคาบสอน</p>
        ) : (
          <div className={cn('grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4', loading && 'opacity-60')}>
            <KpiCard icon={CalendarCheck} gradient="indigo" label="คาบที่สอน" value={r.sessions}
              sub={<>ชดเชย {r.makeupTotal} · ทดลอง {r.trialTotal}</>} />
            <KpiCard icon={UserCheck} gradient="violet" label="เช็คชื่อเอง" value={<>{pct(r.selfChecked, r.sessions)}%</>}
              sub={<>{r.selfChecked}/{r.sessions} คาบ · ยังไม่เช็ค {r.sessions - r.checked}</>} />
            <KpiCard icon={MessageSquare} gradient="emerald" label="คาบที่ส่ง Feedback" value={<>{pct(r.fbSessions, r.sessions)}%</>}
              sub={<>{r.fbSessions}/{r.sessions} คาบ · มีรูป {r.photoSessions}</>} />
            <KpiCard icon={Users} gradient="rose" label="เด็กที่ได้ Feedback" value={<>{pct(r.fbStudents, r.attended)}%</>}
              sub={<>{r.fbStudents}/{r.attended} คนที่มาเรียน</>} />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** Bottom of the teacher page: what to fix this month (nothing when no data). */
export function TeacherKpiAdvice({ data, onPickDate }: {
  data: MyKpi | null
  onPickDate?: (date: string) => void
}) {
  const advice = data?.row ? teacherAdvice(data.row) : []
  if (!advice.length) return null
  return (
    <Card className="py-0">
      <CardContent className="p-4 sm:p-6 space-y-2">
        <h2 className="text-lg font-semibold">{advice[0].tone === 'good' ? 'สรุปเดือนนี้' : 'สิ่งที่ควรปรับ'}</h2>
        {advice.map((a, i) => <AdviceItem key={i} a={a} onPickDate={onPickDate} />)}
      </CardContent>
    </Card>
  )
}
