'use client'

// ปฏิทินคอนเทนต์ (super_admin, owner 27 Dec 2026) — FB + IG posts planned per day.
// Month grid on computer, list on phone. Click a post → its angle, concerns (K1–K8 from the
// chat insights), caption and the aoosocial draft link; status changes save optimistically.
// Data: content_plan_posts via /api/admin/marketing/calendar.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import listPlugin from '@fullcalendar/list'
import type { DatesSetArg, EventClickArg, EventContentArg } from '@fullcalendar/core'
import { BookOpenText, CalendarDays, ExternalLink, FolderOpen, Images, Lightbulb, MessageSquareText, MousePointerClick } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'
import { Pill } from '@/components/ui/pill'
import { Button } from '@/components/ui/button'
import { FormSelect } from '@/components/ui/form-select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { authFetch } from '@/lib/auth-fetch'
import { optimistic } from '@/lib/optimistic'
import { thaiDateLabel } from '@/lib/format'
import {
  CHANNEL_LABEL, CONCERNS, FORMAT_ICON, FORMAT_LABEL, FUNNEL, PLAN_STATUS,
  type Funnel, type PlanPost, type PlanStatus,
} from '@/lib/marketing/content'

export default function ContentCalendarPage() {
  return (
    <RoleGate roles={['super_admin']}>
      <ContentCalendar />
    </RoleGate>
  )
}

function useIsPhone() {
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const on = () => setPhone(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return phone
}

function ContentCalendar() {
  const phone = useIsPhone()
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const { data, loading } = useAdminJson<{ posts: PlanPost[] }>(
    range ? `/api/admin/marketing/calendar?from=${range.from}&to=${range.to}` : null,
  )
  const [statusOverride, setStatusOverride] = useState<Record<string, PlanStatus>>({})
  const [step, setStep] = useState<Funnel | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const posts = useMemo(
    () => (data?.posts ?? []).map((p) => (statusOverride[p.id] ? { ...p, status: statusOverride[p.id] } : p)),
    [data, statusOverride],
  )
  const open = posts.find((p) => p.id === openId) ?? null

  const events = posts.filter((p) => !step || p.funnel === step).map((p) => ({
    id: p.id,
    title: p.title,
    start: `${p.post_date}T${p.post_time}`,
    display: 'block',
    extendedProps: { post: p },
  }))

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const p of posts) {
      c[p.funnel] = (c[p.funnel] || 0) + 1
      c[p.status] = (c[p.status] || 0) + 1
    }
    return c
  }, [posts])

  const onDates = (arg: DatesSetArg) => {
    const from = arg.startStr.slice(0, 10)
    const end = new Date(arg.end.getTime() - 86400000)
    const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`
    setRange((r) => (r && r.from === from && r.to === to ? r : { from, to }))
  }

  const changeStatus = (post: PlanPost, status: PlanStatus) => {
    const prev = post.status
    optimistic({
      apply: () => setStatusOverride((s) => ({ ...s, [post.id]: status })),
      rollback: () => setStatusOverride((s) => ({ ...s, [post.id]: prev })),
      run: async () => {
        const res = await authFetch('/api/admin/marketing/calendar', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: post.id, status }),
        })
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '')
      },
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="ปฏิทินคอนเทนต์"
        icon={CalendarDays}
        iconColor="text-pink-500"
        description="โพสต์ Facebook + Instagram · กดที่โพสต์เพื่อดูรายละเอียด"
        action={
          <Button asChild variant="outline">
            <Link href="/marketing/insights"><Lightbulb className="h-4 w-4" /> Customer Insight</Link>
          </Button>
        }
      />

      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {(Object.keys(FUNNEL) as Funnel[]).map((k, i) => (
            <button key={k} type="button" data-tone={FUNNEL[k].tone} aria-pressed={step === k}
              onClick={() => setStep((s) => (s === k ? null : k))} className="press-flat tone-card items-center">
              <span className="min-w-0 flex-1">
                <span className="tone-ink block text-lg font-semibold">{i + 1}. {FUNNEL[k].label}</span>
                <span className="block text-base text-gray-700 dark:text-muted-foreground">{FUNNEL[k].hint}</span>
              </span>
              <span className="num tone-ink text-3xl font-bold">{counts[k] || 0}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base text-gray-600 dark:text-muted-foreground">สถานะงาน</span>
          {(Object.keys(PLAN_STATUS) as PlanStatus[]).filter((k) => counts[k]).map((k) => (
            <Pill key={k} tone={PLAN_STATUS[k].tone}>{PLAN_STATUS[k].label} {counts[k]}</Pill>
          ))}
        </div>
      </div>

      <Section className="relative content-cal">
        <LoadingOverlay show={loading && !!data} />
        <FullCalendar
          key={phone ? 'list' : 'grid'}
          plugins={[dayGridPlugin, listPlugin]}
          initialView={phone ? 'listMonth' : 'dayGridMonth'}
          headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
          locale="th"
          buttonText={{ today: "วันนี้", list: "รายการ" }}
          noEventsText="ยังไม่มีโพสต์ในเดือนนี้"
          height="auto"
          dayMaxEvents={false}
          displayEventTime={false}
          events={events}
          eventContent={(arg: EventContentArg) => <CalendarPost post={arg.event.extendedProps.post as PlanPost} />}
          datesSet={onDates}
          eventClick={(arg: EventClickArg) => setOpenId(arg.event.id)}
        />
      </Section>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpenId(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {open && <PostDetail post={open} onStatus={(s) => changeStatus(open, s)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function CalendarPost({ post }: { post: PlanPost }) {
  const Icon = FORMAT_ICON[post.format] ?? Images
  const st = PLAN_STATUS[post.status]
  return (
    <div data-tone={FUNNEL[post.funnel].tone} className="cal-post">
      <div className="cal-post-meta"><Icon className="h-4 w-4 shrink-0" /> {FUNNEL[post.funnel].label}</div>
      <div className="cal-post-title">{post.title}</div>
      <Pill size="xs" tone={st.tone}>{st.label}</Pill>
    </div>
  )
}

function PostDetail({ post, onStatus }: { post: PlanPost; onStatus: (s: PlanStatus) => void }) {
  const f = FUNNEL[post.funnel]
  return (
    <div className="space-y-5">
      <DialogHeader>
        <DialogTitle className="pr-8 text-xl leading-snug">{post.title}</DialogTitle>
      </DialogHeader>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base text-gray-600">{thaiDateLabel(post.post_date, { year: true })} · {post.post_time.slice(0, 5)} น.</span>
        <Pill tone={f.pill}>{f.label}</Pill>
        <Pill>{FORMAT_LABEL[post.format] ?? post.format}</Pill>
        {post.channels.map((c) => <Pill key={c} tone="indigo">{CHANNEL_LABEL[c] ?? c}</Pill>)}
      </div>

      <div className="space-y-1">
        <div className="font-semibold">สถานะ</div>
        <FormSelect
          value={post.status}
          onValueChange={(v) => onStatus(v as PlanStatus)}
          options={Object.entries(PLAN_STATUS).map(([value, s]) => ({ value, label: s.label }))}
        />
      </div>

      {post.concerns.length > 0 && (
        <div className="space-y-1">
          <div className="font-semibold">ตอบความกังวลของผู้ปกครอง</div>
          <div className="flex flex-wrap gap-2">
            {post.concerns.map((k) => (
              <Pill key={k} tone={CONCERNS[k]?.tone ?? 'gray'}>{k} · {CONCERNS[k]?.label ?? ''}</Pill>
            ))}
          </div>
        </div>
      )}

      {post.angle && (
        <div data-tone={f.tone} className="tone-block">
          <div className="tone-block-title"><BookOpenText className="h-5 w-5" /> แนวเล่าเรื่อง</div>
          <p className="text-base leading-relaxed">{post.angle}</p>
        </div>
      )}

      {post.cta && (
        <div data-tone="green" className="tone-block">
          <div className="tone-block-title"><MousePointerClick className="h-5 w-5" /> อยากให้คนทำต่อ</div>
          <p className="text-base">{post.cta}</p>
        </div>
      )}

      {post.caption && (
        <div data-tone="slate" className="tone-block">
          <div className="tone-block-title"><MessageSquareText className="h-5 w-5" /> แคปชัน</div>
          <div className="whitespace-pre-wrap text-base leading-relaxed">{post.caption}</div>
        </div>
      )}

      {post.photo_folder && (
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-semibold"><FolderOpen className="h-5 w-5 text-amber-500" /> โฟลเดอร์รูป (Dropbox)</div>
          <p className="break-words text-base text-gray-700 dark:text-muted-foreground">{post.photo_folder}</p>
        </div>
      )}

      {post.aoosocial_review_url && (
        <Button asChild>
          <a href={post.aoosocial_review_url} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> เปิด draft ใน aoosocial
          </a>
        </Button>
      )}
    </div>
  )
}
