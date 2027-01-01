'use client'

// แท็บ "VEX" ในแอปผู้ปกครอง (บ้านที่ลูกอยู่ทีมแข่ง) — แข่งครั้งถัดไป / ซ้อมครั้งถัดไป / จองวันซ้อม
// แล้วต่อด้วย 4 เมนูย่อย ซ้อม · แข่งขัน · ฝึก coding · Notebook (`?tab=` เปิดเมนูนั้นเลย)
// โผล่เฉพาะบ้านที่มีลูกอยู่ทีม (bottom nav ซ่อนแท็บนี้ให้เองถ้าไม่มี)
//
// ปฏิทินซ้อมใช้ `components/vex/practice-calendar.tsx` ตัวเดียวกับ /team
// (จิ้มเลือกหลายวันบนปฏิทิน → จองซ้อมทีเดียว) — หน้านี้แค่ต่อ API ให้
//
// เลย์เอาต์ตั้งใจไม่ใช้ Card: บนมือถือ card กิน margin นอก + padding ในอีกชั้น
// เลยเหลือที่ให้เนื้อหาน้อย. ใช้แถวเต็มความกว้างพื้นขาว คั่นด้วยเส้นบาง ๆ แทน

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLiff } from '@/components/liff/liff-provider'
import { liffFetch } from '@/lib/line/liff-fetch'
import { Button } from '@/components/ui/button'
import { StudentChips } from '@/components/ui/student-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { LiffPageHeader } from '@/components/liff/page-header'
import { LiffMore, LiffSection } from '@/components/liff/parts'
import { TeamNext } from '@/components/liff/team-next'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { useTeamData } from '@/hooks/useTeamData'
import { eventLastDay, upcomingEvents, type TeamEvent } from '@/lib/vex/team-view'
import { bangkokToday, thaiDateRangeLabel, daysAwayLabel } from '@/lib/format'
import { Pill } from '@/components/ui/pill'
import { PracticeCalendar, type Practice } from '@/components/vex/practice-calendar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { LEVEL_LABELS } from '@/lib/vex/types'
import { toast } from 'sonner'
import { openEventInCalendar, openPracticeInCalendar } from '@/lib/calendar-link'
import { said, tr } from '@/lib/i18n/parent'
import {
  BookOpen,
  FileCheck2,
  ExternalLink,
  Check,
  X,
  CalendarPlus,
  Copy,
  ClipboardCopy,
  CalendarDays,
  Trophy,
  Gamepad2,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react'

type TeamTab = 'practice' | 'events' | 'coding' | 'notebook'

const TEAM_TABS: { value: TeamTab; label: string; icon: LucideIcon }[] = [
  { value: 'practice', label: tr('ซ้อม'), icon: CalendarDays },
  { value: 'events', label: tr('แข่งขัน'), icon: Trophy },
  { value: 'coding', label: tr('ฝึก coding'), icon: Gamepad2 },
  { value: 'notebook', label: 'Notebook', icon: BookOpen },
]
const isTab = (v: string | null): v is TeamTab => TEAM_TABS.some((t) => t.value === v)

// ทุกทีมเข้าเว็บเดียวกัน ต่างกันที่รหัสทีม + Virtual Skills Key
const VEX_VR_URL = 'https://vr.vex.com'

/**
 * แถวรหัสที่กดคัดลอกได้ — แตะทั้งแถวได้เลย (นิ้วโป้งจิ้มง่ายกว่าปุ่มเล็ก ๆ)
 * ใช้กับหมายเลขทีม / Virtual Skills Key ที่ต้องเอาไปกรอกใน vr.vex.com
 */
function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success(tr('คัดลอก{0}แล้ว', label))
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error(tr('คัดลอกไม่สำเร็จ'))
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="soft-row press-flat justify-between"
    >
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2 min-w-0">
        <span className="num truncate text-lg font-bold">{value}</span>
        {copied ? (
          <Check className="h-5 w-5 text-green-600 shrink-0" />
        ) : (
          <Copy className="h-5 w-5 text-gray-400 shrink-0" />
        )}
      </span>
    </button>
  )
}

export default function TeamPage() {
  const router = useRouter()
  const { liff, profile } = useLiff()
  const { data, setData, loading, reload } = useTeamData()
  const members = useMemo(() => data?.members ?? [], [data])
  const parentId = data?.parentId ?? null
  const [selectedKidId, setSelectedKidId] = useState<string>('')
  const [tab, setTab] = useState<TeamTab>('practice')
  const tabsRef = useRef<HTMLDivElement>(null)
  usePageRefresh()

  // ?tab= from the home page (read after mount: the page is prerendered without a query)
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab')
    if (isTab(wanted)) setTab(wanted)
  }, [])

  const openTab = (next: TeamTab) => {
    setTab(next)
    requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  useEffect(() => {
    if (!selectedKidId && members.length > 0) setSelectedKidId(members[0].kidId)
  }, [members, selectedKidId])

  const member = useMemo(
    () => members.find((m) => m.kidId === selectedKidId) || members[0],
    [members, selectedKidId]
  )

  const call = useCallback(
    async (body: any) => {
      const res = await liffFetch('/api/liff/team', { lineUserId: profile?.userId, ...body })
      if (!res?.success) throw new Error(said(res?.error) || tr('ทำรายการไม่สำเร็จ'))
      return res
    },
    [profile?.userId]
  )

  const submitPractice = useCallback(
    async (body: {
      kid_id: string
      practice_date: string
      start_time?: string
      end_time?: string
      note?: string
    }) => {
      const res = await call({
        action: 'practice.create',
        kidIds: [body.kid_id],
        dates: [body.practice_date],
        startTime: body.start_time,
        endTime: body.end_time,
        note: body.note,
      })
      reload() // keeps ซ้อมครั้งถัดไป in step
      return (res.practices || [])[0] as Practice
    },
    [call, reload]
  )

  const editPractice = useCallback(
    async (
      id: string,
      body: { start_time?: string; end_time?: string; note?: string | null; practice_date?: string }
    ) => {
      const res = await call({
        action: 'practice.update',
        practiceId: id,
        date: body.practice_date,
        startTime: body.start_time,
        endTime: body.end_time,
        note: body.note,
      })
      reload()
      return res.practice as Practice
    },
    [call, reload]
  )

  const deletePractice = useCallback(
    async (id: string) => {
      await call({ action: 'practice.delete', practiceId: id })
      reload()
    },
    [call, reload]
  )

  // เลือกวิธีเปิดปฏิทินตามเครื่อง + เด้งออกเบราว์เซอร์ภายนอก → lib/calendar-link
  const addToCalendar = (e: TeamEvent) =>
    openEventInCalendar(liff, {
      id: e.id,
      name: e.name,
      dateStart: e.dateStart,
      dateEnd: e.dateEnd,
      place: e.place,
      details: member
        ? tr('ทีม {0}{1}', member.team.teamNumber, member.team.name ? ` — ${member.team.name}` : '')
        : undefined,
    })

  // วันซ้อมที่อนุมัติแล้ว — กดจากกล่องรายละเอียดในปฏิทิน
  const addPracticeToCalendar = (p: Practice, kidName: string) =>
    openPracticeInCalendar(liff, {
      id: p.id,
      date: p.practice_date,
      startTime: p.start_time,
      endTime: p.end_time,
      title: tr('ซ้อม VEX ทีม {0}{1}', member?.team.teamNumber || '', kidName ? ` — ${kidName}` : '').trim(),
      note: p.note,
    })

  // ผู้ปกครองไม่ได้เล่นเอง — ที่ต้องการคือ "ก๊อปข้อมูลไปส่งต่อ" ให้ลูก/ครู
  // เลยให้ปุ่มคัดลอกทั้งชุด (เว็บ + รหัสทีม + คีย์) เป็นข้อความพร้อมวางในแชท
  const copyVrAll = async () => {
    if (!member) return
    const lines = [
      tr('ฝึกเขียนโค้ด VEX VR'),
      tr('เว็บ: {0}', VEX_VR_URL),
      tr('รหัสทีม: {0}', member.team.teamNumber),
      member.team.vrSkillsKey ? `Virtual Skills Key: ${member.team.vrSkillsKey}` : null,
    ].filter(Boolean)
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      toast.success(tr('คัดลอกข้อมูลทั้งหมดแล้ว'), { description: tr('วางในแชทส่งต่อได้เลย') })
    } catch {
      toast.error(tr('คัดลอกไม่สำเร็จ'))
    }
  }

  const setRsvp = async (eventId: string, status: 'go' | 'no') => {
    if (!member) return
    // optimistic — แตะแล้วเปลี่ยนทันที ค่อย sync
    setData((prev) => prev && ({
      ...prev,
      members: prev.members.map((m) =>
        m.kidId === member.kidId
          ? { ...m, events: m.events.map((e) => (e.id === eventId ? { ...e, rsvp: status } : e)) }
          : m
      ),
    }))
    try {
      await call({ action: 'rsvp', eventId, kidId: member.kidId, status })
    } catch (e: any) {
      toast.error(said(e?.message) || tr('บันทึกไม่สำเร็จ'))
      reload()
    }
  }

  // สลับแท็บมาแล้วยังไม่มีข้อมูล → วาดโครงหน้าไว้ก่อน (ไม่ใช่จอโหลดเปล่า ๆ)
  if (loading && members.length === 0) {
    return (
      <>
        <LiffPageHeader title={tr('ทีมแข่ง VEX')} onBack={() => router.push('/liff')} />
        <div className="liff-body">
          <Skeleton className="h-8 w-40" />
          <div className="soft-card space-y-3 py-4"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </>
    )
  }

  if (!member) {
    return (
      <>
        <LiffPageHeader title={tr('ทีมแข่ง VEX')} onBack={() => router.push('/liff')} />
        <div className="liff-body"><p className="soft-card soft-card-note">{tr('ยังไม่มีข้อมูลทีม')}</p></div>
      </>
    )
  }

  const t = member.team
  const today = bangkokToday()
  const upcoming = upcomingEvents(member, today)
  const past = member.events.filter((e) => eventLastDay(e) < today).sort((a, b) => b.dateStart.localeCompare(a.dateStart))
  const askCoach = tr('ติดต่อครูผู้ดูแลทีม{0}', t.coachName ? tr(' (ครู{0})', t.coachName) : '')

  const eventInfo = (e: TeamEvent) => (
    <>
      <p className="font-semibold">{e.name}</p>
      <p className="text-muted-foreground">
        {thaiDateRangeLabel(e.dateStart.slice(0, 10), eventLastDay(e))}{e.place ? ` · ${e.place}` : ''}
      </p>
    </>
  )

  return (
    <>
      <LiffPageHeader title={tr('ทีมแข่ง VEX')} onBack={() => router.push('/liff')} />
      <div className="liff-body">
        {/* เลือกลูก — ชิปสีประจำตัวเด็ก (ตัวเดียวกับหน้าตารางเรียน) */}
        {members.length > 1 && (
          <StudentChips options={members.map((m) => ({ id: m.kidId, name: m.nickname }))} value={member.kidId} onChange={setSelectedKidId} />
        )}

        <div className="px-0.5">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-2xl font-bold">{t.teamNumber}</span>
            {t.name && <span className="text-lg font-semibold">{t.name}</span>}
          </p>
          <p className="text-muted-foreground">
            {LEVEL_LABELS[t.level as keyof typeof LEVEL_LABELS] || t.level}{t.coachName && tr(' · ครู{0}', t.coachName)}
          </p>
          {t.teammates.length > 0 && <p className="text-muted-foreground">{tr('สมาชิก {0}', t.teammates.map((k) => k.nickname).join(', '))}</p>}
        </div>

        <TeamNext member={member} onMatch={() => openTab('events')} onPractice={() => openTab('practice')} />
        {tab !== 'practice' && <Button size="lg" className="w-full" onClick={() => openTab('practice')}><CalendarPlus />{tr('จองวันซ้อม')}</Button>}

        <div ref={tabsRef} className="scroll-mt-2 pt-1">
          <Tabs value={tab} onValueChange={(v) => setTab(v as TeamTab)}>
            <TabsList className="vex-tabs">
              {TEAM_TABS.map((tb) => {
                const Icon = tb.icon
                const waiting = tb.value === 'events' ? upcoming.filter((e) => e.rsvp === 'pend').length : 0
                return (
                  <TabsTrigger key={tb.value} value={tb.value} className="vex-tab">
                    <Icon />
                    <span>{tb.label}{waiting > 0 ? ` (${waiting})` : ''}</span>
                  </TabsTrigger>
                )
              })}
            </TabsList>
          </Tabs>
        </div>

        {/* ปฏิทินซ้อม — คอมโพเนนต์เดียวกับ /team (จิ้มวันบนปฏิทินเพื่อจองซ้อม) */}
        {tab === 'practice' && (
          <>
            <p className="px-0.5 text-muted-foreground">{tr('แตะวันในปฏิทินเพื่อจองวันซ้อม เลือกได้หลายวัน')}</p>
            <PracticeCalendar
              stacked
              key={t.id}
              kids={t.teammates}
              initialPractices={member.practices}
              viewerParentId={parentId}
              onSubmit={submitPractice}
              onEdit={editPractice}
              onDelete={deletePractice}
              onAddToCalendar={addPracticeToCalendar}
            />
          </>
        )}

        {tab === 'events' && (
          <>
            {upcoming.length === 0 && <p className="soft-card soft-card-note">{tr('ยังไม่มีรายการแข่งขันที่กำลังจะถึง')}</p>}
            {upcoming.map((e) => (
              <div key={e.id} className="soft-card space-y-3 py-3.5">
                <div>
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <Pill tone="blue">{daysAwayLabel(e.dateStart.slice(0, 10), today)}</Pill>
                    {e.rsvp === 'pend' && <Pill tone="amber">{tr('ยังไม่ได้ตอบรับ')}</Pill>}
                  </div>
                  {eventInfo(e)}
                </div>
                <div className="flex gap-2">
                  <Button variant={e.rsvp === 'go' ? 'default' : 'secondary'} aria-pressed={e.rsvp === 'go'} onClick={() => setRsvp(e.id, 'go')} className="flex-1"><Check />{tr('ไป')}</Button>
                  <Button variant={e.rsvp === 'no' ? 'default' : 'secondary'} aria-pressed={e.rsvp === 'no'} onClick={() => setRsvp(e.id, 'no')} className="flex-1"><X />{tr('ไม่ไป')}</Button>
                </div>
                {/* ตอบว่าไปแล้ว → กันลืม ด้วยการบันทึกลงปฏิทินมือถือ */}
                {e.rsvp === 'go' && <Button variant="ghost" onClick={() => addToCalendar(e)} className="w-full"><CalendarPlus />{tr('บันทึกลงปฏิทิน')}</Button>}
              </div>
            ))}
            {past.length > 0 && (
              <details className="soft-card group">
                <summary className="soft-row cursor-pointer select-none">
                  <span className="flex-1 font-semibold">{tr('แข่งไปแล้ว {0} รายการ', past.length)}</span>
                  <ChevronRight className="soft-row-chevron transition-transform group-open:rotate-90" />
                </summary>
                {past.map((e) => (
                  <div key={e.id} className="border-t border-border py-3">
                    {eventInfo(e)}
                    {e.rsvp !== 'pend' && <p className="text-muted-foreground">{e.rsvp === 'go' ? tr('ไปแข่ง') : tr('ไม่ได้ไป')}</p>}
                  </div>
                ))}
              </details>
            )}
          </>
        )}

        {/* VEX VR */}
        {tab === 'coding' && (
          <LiffSection title={tr('เข้า VEX VR')} action={<LiffMore onClick={copyVrAll}><ClipboardCopy className="size-5" />{tr('คัดลอกทั้งหมด')}</LiffMore>}>
            <p className="px-0.5 text-muted-foreground">{tr('เข้าเว็บแล้วล็อกอินด้วย 2 รหัสนี้ แตะแถวไหนก็คัดลอกแถวนั้น')}</p>
            <div className="soft-card">
              <CopyRow label={tr('เว็บ')} value={VEX_VR_URL} />
              <CopyRow label={tr('รหัสทีม')} value={t.teamNumber} />
              {t.vrSkillsKey
                ? <CopyRow label="Virtual Skills Key" value={t.vrSkillsKey} />
                : <p className="soft-row">{tr('ยังไม่มี Virtual Skills Key {0}', askCoach)}</p>}
            </div>
          </LiffSection>
        )}

        {tab === 'notebook' && (
          <LiffSection title="Engineering Notebook">
            <div className="soft-card">
              {t.notebookUrl && (
                <a href={t.notebookUrl} target="_blank" rel="noreferrer" className="soft-row">
                  <BookOpen className="size-5" /><span className="flex-1 font-semibold">{tr('เล่มที่กำลังทำ')}</span><ExternalLink className="soft-row-chevron" />
                </a>
              )}
              {t.notebookSubmitUrl && (
                <a href={t.notebookSubmitUrl} target="_blank" rel="noreferrer" className="soft-row">
                  <FileCheck2 className="size-5" /><span className="flex-1 font-semibold">{tr('ฉบับส่ง (PDF)')}</span><ExternalLink className="soft-row-chevron" />
                </a>
              )}
              {!t.notebookUrl && !t.notebookSubmitUrl && <p className="soft-card-note">{tr('ยังไม่มีลิงก์เล่ม {0}', askCoach)}</p>}
            </div>
          </LiffSection>
        )}
      </div>
    </>
  )
}
