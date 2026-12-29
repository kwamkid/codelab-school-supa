'use client'

// แผนการตลาดรายวันสำคัญ (super_admin, owner 29 Dec 2026)
// Sub-menu = one item per special day, tabs = overview / one per track / promotion. Content: lib/marketing/plans.ts

import Link from 'next/link'
import { CalendarDays, CalendarHeart, CheckCircle2, ClipboardList, Copy, Hammer, HelpCircle, Megaphone, Package, ShieldCheck, Target, Timer, Trophy, Users, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { thaiDateLabel } from '@/lib/format'
import type { Tone } from '@/lib/marketing/content'
import { MARKETING_PLANS, type MarketingPlan, type PlanTrack } from '@/lib/marketing/plans'

export function PlanView({ slug }: { slug: string }) {
  const plan = MARKETING_PLANS.find((p) => p.slug === slug)

  return (
    <div className="space-y-6">
      <PageHeader
        title="แผนการตลาด"
        icon={CalendarHeart}
        iconColor="text-orange-500"
        description="แผนกิจกรรมและโปรโมตตามวันสำคัญ"
        action={
          <Button asChild variant="outline">
            <Link href="/marketing/calendar"><CalendarDays className="h-4 w-4" /> ปฏิทินคอนเทนต์</Link>
          </Button>
        }
      />
      <div className="plan-layout">
        <nav aria-label="แผนรายวัน" className="plan-menu">
          {MARKETING_PLANS.map((p) => (
            <Link key={p.slug} href={`/marketing/plans/${p.slug}`} aria-current={p.slug === slug ? 'page' : undefined} data-tone="orange" className="plan-menu-item">
              <span className="font-semibold">{p.menu}</span>
              <span>{thaiDateLabel(p.date, { year: true })}</span>
            </Link>
          ))}
        </nav>
        <div className="min-w-0">
          {plan ? <PlanTabs plan={plan} /> : <EmptyState icon={CalendarHeart} title="ไม่พบแผนนี้" description="เลือกแผนจากเมนูด้านข้าง" />}
        </div>
      </div>
    </div>
  )
}

function PlanTabs({ plan }: { plan: MarketingPlan }) {
  return (
    <Tabs defaultValue="overview" key={plan.slug}>
      <TabsList variant="line">
        <TabsTrigger value="overview">ภาพรวม</TabsTrigger>
        {plan.tracks.map((t) => (
          <TabsTrigger key={t.key} value={t.key}>
            <span data-tone={t.tone} className="inline-flex items-center gap-2"><Target className="tone-ink" /> {t.name}</span>
          </TabsTrigger>
        ))}
        <TabsTrigger value="promo">โปรโมต</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" variant="line"><Overview plan={plan} /></TabsContent>
      {plan.tracks.map((t) => <TabsContent key={t.key} value={t.key} variant="line"><Track track={t} /></TabsContent>)}
      <TabsContent value="promo" variant="line"><Promo plan={plan} /></TabsContent>
    </Tabs>
  )
}

function Block({ tone, title, icon: Icon, items, ordered }: { tone: Tone; title: string; icon: typeof Target; items: string[]; ordered?: boolean }) {
  return (
    <div data-tone={tone} className="tone-block">
      <div className="tone-block-title"><Icon className="h-5 w-5" /> {title}</div>
      {ordered
        ? <ol className="list-decimal space-y-2 pl-6 text-base leading-relaxed">{items.map((i) => <li key={i}>{i}</li>)}</ol>
        : <ul className="tone-list">{items.map((i) => <li key={i}>{i}</li>)}</ul>}
    </div>
  )
}

function Overview({ plan }: { plan: MarketingPlan }) {
  return (
    <div className="space-y-8">
      <div data-tone="orange" className="tone-block space-y-2">
        <h2 className="text-2xl font-bold leading-snug">{plan.title}</h2>
        <p className="tone-ink text-lg font-semibold">เกมหลัก: {plan.game}</p>
        <p className="max-w-prose text-base leading-relaxed">{plan.idea}</p>
      </div>
      <Section title="ตารางเวลา" description="แต่ละธีมต่อกัน ไม่ชนกัน บ้านที่มีลูกหลายวัยมาได้ในวันเดียว">
        <div className="grid gap-3 lg:grid-cols-3">
          {plan.tracks.map((t) => (
            <div key={t.key} data-tone={t.tone} className="tone-block space-y-1">
              <div className="tone-ink text-lg font-semibold">{t.name} · {t.ages}</div>
              {t.slots.map((s) => <div key={s} className="num text-2xl font-bold">{s} น.</div>)}
              <p className="text-base">{t.tagline}</p>
              <p className="text-base text-gray-700 dark:text-muted-foreground">
                {t.branches.filter((b) => b.teachers).map((b) => b.name).join(' และ ')}
              </p>
            </div>
          ))}
        </div>
      </Section>
      <Section title="จำนวนที่รับ" description={plan.target}>
        <div className="grid gap-3 sm:grid-cols-3">
          {plan.seats.map((s) => (
            <div key={s.label} data-tone={s.tone} className="stat-tile">
              <div className="stat-tile-value">{s.value}</div>
              <div className="stat-tile-label">{s.label}</div>
            </div>
          ))}
        </div>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block tone="yellow" title="คิดแต้มแบบเดียวกันทุกธีม" icon={Trophy} items={plan.rules.map((r) => `${r.points}: ${r.label}`)} />
        <Block tone="green" title="ทำไปเพื่ออะไร" icon={CheckCircle2} items={plan.goals} />
      </div>
      <Block tone="red" title="ต้องสรุปก่อนประกาศ" icon={HelpCircle} items={plan.decide} ordered />
    </div>
  )
}

function Track({ track: t }: { track: PlanTrack }) {
  const total = t.timing.reduce((sum, x) => sum + x.minutes, 0)
  return (
    <div className="space-y-8">
      <div data-tone={t.tone} className="tone-block space-y-2">
        <h2 className="text-2xl font-bold leading-snug">{t.tagline}</h2>
        <p className="tone-ink text-lg font-semibold">อายุ {t.ages} · {t.slots.map((s) => `${s} น.`).join(' หรือ ')}</p>
        <p className="text-base leading-relaxed">{t.easy}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block tone={t.tone} title="เด็กทำอะไรบ้าง" icon={Hammer} items={t.kidsBuild} ordered />
        <Block tone="slate" title="ครูเตรียมไว้ก่อน" icon={Wrench} items={t.teacherPrep} />
      </div>
      <Section title="เล่น 3 ด่าน">
        <div className="grid gap-3 lg:grid-cols-3">
          {t.rounds.map((r) => (
            <div key={r.title} data-tone={t.tone} className="tone-block space-y-1">
              <div className="tone-ink text-lg font-semibold">{r.title}</div>
              <p className="text-base leading-relaxed">{r.detail}</p>
            </div>
          ))}
        </div>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block tone="violet" title={`แบ่งเวลา รวม ${total} นาที`} icon={Timer} items={t.timing.map((x) => `${x.minutes} นาที: ${x.label}`)} />
        <Block tone="orange" title="ของที่ต้องใช้" icon={Package} items={t.kit} />
        <Block tone="green" title="ห้องและครูที่เสนอ" icon={Users} items={t.branches.map((b) => `${b.name}: ${b.seats} · ${b.teachers ? `ห้อง ${b.room} · ครู ${b.teachers}` : b.room}`)} />
        <Block tone="yellow" title="ความปลอดภัย" icon={ShieldCheck} items={[t.safety]} />
      </div>
    </div>
  )
}

function Promo({ plan }: { plan: MarketingPlan }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plan.draftPost)
      toast.success('คัดลอกร่างโพสต์แล้ว')
    } catch {
      toast.error('คัดลอกไม่สำเร็จ')
    }
  }
  return (
    <div className="space-y-8">
      <Section title="ทำอะไรวันไหน">
        <ol className="space-y-2">
          {plan.promo.map((p) => (
            <li key={p.when} data-tone="orange" className="tone-block grid gap-x-6 gap-y-1 text-base md:grid-cols-[14rem_minmax(0,1fr)_12rem]">
              <span className="tone-ink font-semibold">{p.when}</span>
              <span>{p.what}</span>
              <span className="text-gray-700 dark:text-muted-foreground">{p.channel}</span>
            </li>
          ))}
        </ol>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block tone="blue" title="รับจองยังไง" icon={ClipboardList} items={plan.booking} />
        <Block tone="green" title="หลังจบงาน" icon={Megaphone} items={plan.after} />
      </div>
      <Section
        title="ร่างโพสต์ชวน"
        description="ยังไม่ได้ใส่เรื่องฟรีหรือค่าเข้าร่วม รอสรุปก่อน"
        action={<Button variant="outline" onClick={copy}><Copy className="h-4 w-4" /> คัดลอก</Button>}
      >
        <div data-tone="slate" className="tone-block whitespace-pre-wrap text-base leading-relaxed">{plan.draftPost}</div>
      </Section>
    </div>
  )
}
