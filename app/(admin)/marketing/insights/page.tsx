'use client'

// Customer Insight จากแชทผู้ปกครอง (super_admin, owner 27 Dec 2026)
// First tab = donut "ผู้ปกครองถามเรื่องอะไร" (topics) + a card per finding; then one tab per finding with its
// numbers, how to use it in posts, and PROOFS: windows of real chat messages (read live from chat_messages by
// RPC get_chat_insights, phones/e-mails masked in SQL) with a button that opens the room in /chat.
// Colours/icons per topic and finding: lib/marketing/content.ts.

import { useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CalendarDays, ExternalLink, Lightbulb, Megaphone, MessageCircle, MousePointerClick, AlertTriangle, Search } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/loading'
import { Section } from '@/components/ui/section'
import { Pill } from '@/components/ui/pill'
import { Button } from '@/components/ui/button'
import { InfoTip } from '@/components/ui/info-tip'
import { CalloutDonut } from '@/components/ui/callout-donut'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/ui/empty-state'
import { thaiDateLabel } from '@/lib/format'
import {
  CONCERNS, insightLook, topicLook,
  type Insight, type InsightNumber, type InsightProof, type Tone,
} from '@/lib/marketing/content'

export default function InsightsPage() {
  return (
    <RoleGate roles={['super_admin']}>
      <Insights />
    </RoleGate>
  )
}

/** Findings are stored as "a · b · c" → one bullet each */
const points = (text: string) => text.split(' · ').map((t) => t.trim()).filter(Boolean)

function Insights() {
  const { data, loading } = useAdminJson<{ insights: Insight[] }>('/api/admin/marketing/insights')
  const [tab, setTab] = useState('')
  const insights = data?.insights ?? []

  if (loading && !data) return <PageLoading />

  const open = (slug: string) => {
    setTab(slug)
    document.querySelector('main')?.scrollTo({ top: 0 })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Insight"
        icon={Lightbulb}
        iconColor="text-amber-500"
        description={insights[0] ? `ผู้ปกครองถามอะไรในแชท · วิเคราะห์เมื่อ ${thaiDateLabel(insights[0].asOf, { year: true })}` : undefined}
        action={
          <Button asChild variant="outline">
            <Link href="/marketing/calendar"><CalendarDays className="h-4 w-4" /> ปฏิทินคอนเทนต์</Link>
          </Button>
        }
      />

      {insights.length === 0 ? (
        <EmptyState icon={Lightbulb} title="ยังไม่มี insight" description="ยังไม่ได้วิเคราะห์แชท" />
      ) : (
        <Tabs value={tab || insights[0].slug} onValueChange={setTab}>
          <TabsList variant="line">
            {insights.map((ins) => {
              const { tone, icon: Icon } = insightLook(ins.slug)
              return (
                <TabsTrigger key={ins.slug} value={ins.slug}>
                  <span data-tone={tone} className="inline-flex items-center gap-2"><Icon className="tone-ink" /> {ins.title}</span>
                </TabsTrigger>
              )
            })}
          </TabsList>
          {insights.map((ins) => (
            <TabsContent key={ins.slug} value={ins.slug} variant="line">
              {ins.topics
                ? <Overview insight={ins} others={insights.filter((o) => o.slug !== ins.slug)} onOpen={open} />
                : <InsightView insight={ins} />}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  )
}

function Overview({ insight, others, onOpen }: { insight: Insight; others: Insight[]; onOpen: (slug: string) => void }) {
  const { base, items } = insight.topics!
  const [picked, setPicked] = useState(items[0]?.key)
  const panelRef = useRef<HTMLDivElement>(null)
  // below xl the panel sits under the donut, off screen → bring it in ('nearest' = no move when already visible)
  const pick = (key: string) => {
    setPicked(key)
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }
  // rounded down, same as the published analysis (codelab-content/pain-points.md)
  const pct = (rooms: number) => Math.floor((rooms / base) * 100)
  const topic = items.find((t) => t.key === picked) ?? items[0]
  const buttons = insight.numbers.filter((n) => n.kind === 'button')
  const maxPress = Math.max(1, ...buttons.map((b) => b.n ?? 0))

  return (
    <div className="space-y-8">
      <Headline insight={insight} />

      <Section
        title="ผู้ปกครองถามเรื่องอะไรบ้าง"
        description="กดที่ชิ้นหรือชื่อเรื่อง เพื่อดูคำถามจริง · 1 ห้องถามได้หลายเรื่อง เปอร์เซ็นต์รวมกันจึงเกิน 100"
        action={<InfoTip text={points(insight.finding).join('\n')} />}
      >
        <div className="grid items-center gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <CalloutDonut
            items={items.map((t) => ({
              key: t.key, label: t.label, value: t.rooms, tone: topicLook(t.key).tone,
              valueText: `${t.rooms} ห้อง · ${pct(t.rooms)}%`,
            }))}
            total={base.toLocaleString()}
            totalLabel="ห้องที่คุยต่อ"
            selected={topic?.key}
            onSelect={pick}
          />
          <div ref={panelRef} className="min-w-0 scroll-my-4">
            {topic && <TopicPanel topic={topic} percent={pct(topic.rooms)} base={base} onOpen={onOpen} />}
          </div>
        </div>
      </Section>

      <Numbers numbers={insight.numbers.filter((n) => !n.kind)} tones={['blue', 'violet', 'orange', 'green']} />

      <div className="grid gap-4 lg:grid-cols-2">
        {buttons.length > 0 && (
          <div data-tone="blue" className="tone-block">
            <div className="tone-block-title"><MousePointerClick className="h-5 w-5" /> ปุ่มคำถามในโฆษณาที่ถูกกดบ่อย</div>
            <div className="space-y-3">
              {buttons.map((b) => (
                <div key={b.label} className="space-y-1.5">
                  <div className="flex justify-between gap-3 text-base">
                    <span className="min-w-0">{b.label}</span>
                    <span className="num shrink-0 font-semibold">{b.value}</span>
                  </div>
                  <div className="tone-meter"><span style={{ width: `${((b.n ?? 0) / maxPress) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </div>
        )}
        <Advice insight={insight} />
      </div>

      <Section title="เจาะทีละเรื่อง" count={others.length} description="แต่ละเรื่องมีหลักฐานจากแชทจริง">
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {others.map((o) => {
            const { tone, icon: Icon } = insightLook(o.slug)
            return (
              <button key={o.slug} type="button" data-tone={tone} onClick={() => onOpen(o.slug)} className="press-flat tone-card">
                <span className="tone-icon"><Icon /></span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="tone-ink block text-lg font-semibold leading-snug">{o.title}</span>
                  <span className="line-clamp-2 text-base text-gray-700 dark:text-muted-foreground">{o.headline}</span>
                  <span className="flex flex-wrap items-center gap-x-3 text-base">
                    {o.numbers[0] && <span><b className="num">{o.numbers[0].value}</b> {o.numbers[0].label}</span>}
                    <span className="text-gray-600 dark:text-muted-foreground">หลักฐาน {o.proofs.length} ชิ้น</span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </Section>

      <Proofs insight={insight} />
    </div>
  )
}

function TopicPanel({ topic, percent, base, onOpen }: {
  topic: NonNullable<Insight['topics']>['items'][number]; percent: number; base: number; onOpen: (slug: string) => void
}) {
  const { tone, icon: Icon } = topicLook(topic.key)
  return (
    <div data-tone={tone} className="tone-block space-y-4" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="tone-icon"><Icon /></span>
        <h3 className="tone-ink min-w-0 text-xl font-semibold leading-snug">{topic.label}</h3>
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="num tone-ink text-4xl font-bold">{percent}%</span>
          <span className="text-base text-gray-700 dark:text-muted-foreground">{topic.rooms} จาก {base} ห้อง</span>
        </div>
        <div className="tone-meter"><span style={{ width: `${percent}%` }} /></div>
      </div>
      <div className="space-y-2">
        <div className="font-semibold">ตัวอย่างคำถาม</div>
        {topic.examples.map((q) => (
          <div key={q} className="proof-line proof-line-in"><div className="proof-bubble">{q}</div></div>
        ))}
      </div>
      {topic.insight && (
        <Button variant="outline" onClick={() => onOpen(topic.insight!)}>ดูหลักฐานเรื่องนี้ <ArrowRight className="h-4 w-4" /></Button>
      )}
    </div>
  )
}

function Headline({ insight }: { insight: Insight }) {
  const { tone, icon: Icon } = insightLook(insight.slug)
  const concern = insight.concern ? CONCERNS[insight.concern] : null
  return (
    <div data-tone={tone} className="tone-block flex items-start gap-4">
      <span className="tone-icon"><Icon /></span>
      <div className="min-w-0 space-y-2">
        {concern && <Pill tone={concern.tone}>{insight.concern} · {concern.label}</Pill>}
        <h2 className="text-xl font-semibold leading-relaxed text-gray-900 dark:text-foreground">{insight.headline}</h2>
      </div>
    </div>
  )
}

/** Share to draw as a meter: n of `of`, or the value itself when it is a plain percent */
function share(n: InsightNumber): number | null {
  if (n.n != null && n.of) return (n.n / n.of) * 100
  const m = /^(\d+)%$/.exec(n.value)
  return m ? Number(m[1]) : null
}

function Numbers({ numbers, tones }: { numbers: InsightNumber[]; tones: Tone[] }) {
  if (numbers.length === 0) return null
  return (
    <div className="stat-grid">
      {numbers.map((n, i) => {
        const s = share(n)
        return (
          <div key={n.label} data-tone={tones[i % tones.length]} className="stat-tile">
            <div className="stat-tile-value">{n.value}</div>
            <div className="stat-tile-label">{n.label}{n.of ? ` (จาก ${n.of} ห้อง)` : ''}</div>
            {s != null && <div className="tone-meter"><span style={{ width: `${s}%` }} /></div>}
          </div>
        )
      })}
    </div>
  )
}

function Advice({ insight }: { insight: Insight }) {
  return (
    <>
      {insight.contentUse && (
        <div data-tone="green" className="tone-block">
          <div className="tone-block-title"><Megaphone className="h-5 w-5" /> เอาไปใช้ยังไง</div>
          <ul className="tone-list">{points(insight.contentUse).map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      {insight.ownerNote && (
        <div data-tone="yellow" className="tone-block">
          <div className="tone-block-title"><AlertTriangle className="h-5 w-5" /> หมายเหตุ / รอยืนยัน</div>
          <p className="text-base leading-relaxed">{insight.ownerNote}</p>
        </div>
      )}
    </>
  )
}

function InsightView({ insight }: { insight: Insight }) {
  const { tone } = insightLook(insight.slug)
  return (
    <div className="space-y-8">
      <Headline insight={insight} />
      <Numbers numbers={insight.numbers} tones={[tone]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div data-tone={tone} className="tone-block">
          <div className="tone-block-title"><Search className="h-5 w-5" /> เจออะไรในแชท</div>
          <ul className="tone-list">{points(insight.finding).map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <Advice insight={insight} />
      </div>
      <Proofs insight={insight} />
    </div>
  )
}

function Proofs({ insight }: { insight: Insight }) {
  if (insight.proofs.length === 0) return null
  return (
    <Section title="หลักฐานจากแชทจริง" count={insight.proofs.length} icon={MessageCircle}
      description="ข้อความที่ขอบสีเหลือง = ประโยคที่ใช้เป็นหลักฐาน · เบอร์โทรถูกซ่อนไว้">
      <div className="grid gap-6 xl:grid-cols-2">
        {insight.proofs.map((p, i) => <ProofCard key={p.id} proof={p} index={i + 1} />)}
      </div>
    </Section>
  )
}

function ProofCard({ proof, index }: { proof: InsightProof; index: number }) {
  return (
    <div className="space-y-3 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold">หลักฐาน {index}</span>
            <Pill size="sm" tone={proof.platform === 'line' ? 'green' : 'blue'}>
              {proof.platform === 'line' ? 'LINE' : proof.platform === 'facebook' ? 'Facebook' : proof.platform}
            </Pill>
          </div>
          <p className="text-base text-gray-700 dark:text-muted-foreground">{proof.note}</p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/chat?c=${proof.conversationId}`} target="_blank">
            <ExternalLink className="h-4 w-4" /> เปิดห้องแชท
          </Link>
        </Button>
      </div>
      <div className="proof-thread">
        {proof.messages.map((m) => (
          <div key={m.id} className={`proof-line ${m.direction === 'inbound' ? 'proof-line-in' : 'proof-line-out'} ${m.anchor ? 'proof-line-anchor' : ''}`}>
            <div className="proof-bubble">{m.type === 'text' ? m.text : `[${m.type}]`}</div>
            <div className="proof-meta">
              {m.direction === 'inbound' ? 'ผู้ปกครอง' : 'แอดมิน / เพจ'} · {thaiDateLabel(m.at.slice(0, 10))} {m.at.slice(11, 16)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
