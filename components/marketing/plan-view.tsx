'use client'

// แผนการตลาดรายวันสำคัญ (super_admin, owner 29 Dec 2026)
// Sub-menu = one item per special day, tabs = overview / one per track / promotion. Content: lib/marketing/plans.ts

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { AlertTriangle, CalendarDays, CalendarHeart, CheckCircle2, ClipboardList, Copy, Download, Gift, Hammer, HelpCircle, Megaphone, Package, Printer, ShieldCheck, ShoppingCart, Target, Timer, Trophy, Users, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'
import { Button } from '@/components/ui/button'
import { ModelSpinner } from '@/components/ui/model-spinner'
import { EmptyState } from '@/components/ui/empty-state'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { thaiDateLabel } from '@/lib/format'
import type { Tone } from '@/lib/marketing/content'
import { CatapultSteps } from '@/components/marketing/catapult-steps'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { optimistic } from '@/lib/optimistic'
import { MARKETING_PLANS, giftFileUrl, roundKey, slotText, type MarketingPlan, type PlanRounds, type PlanTrack } from '@/lib/marketing/plans'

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
  const { data } = useAdminJson<{ rounds: PlanRounds }>(`/api/admin/marketing/plans/${plan.slug}`)
  const [edited, setEdited] = useState<PlanRounds | null>(null)
  const [saving, setSaving] = useState(false)
  const rounds = edited ?? data?.rounds ?? plan.defaultRounds

  // One save at a time: the whole choice is one stored value
  const toggle = async (key: string, start: string) => {
    if (!data || saving) return
    const before = rounds
    const now = before[key] ?? []
    const next = { ...before, [key]: now.includes(start) ? now.filter((s) => s !== start) : [...now, start] }
    setSaving(true)
    await optimistic({
      apply: () => setEdited(next),
      rollback: () => setEdited(before),
      run: async () => {
        const res = await authFetch(`/api/admin/marketing/plans/${plan.slug}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rounds: next }),
        })
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '')
      },
      error: 'บันทึกรอบไม่สำเร็จ',
    })
    setSaving(false)
  }

  return (
    <Tabs defaultValue="overview" key={plan.slug}>
      <TabsList variant="line">
        <TabsTrigger value="overview">ภาพรวม</TabsTrigger>
        {plan.tracks.map((t) => (
          <TabsTrigger key={t.key} value={t.key}>
            <TrackLogo track={t} />
          </TabsTrigger>
        ))}
        <TabsTrigger value="scene">ฉากและของที่ซื้อ</TabsTrigger>
        <TabsTrigger value="gift">ของแจก</TabsTrigger>
        <TabsTrigger value="promo">โปรโมต</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" variant="line"><Overview plan={plan} rounds={rounds} onToggle={toggle} disabled={!data} /></TabsContent>
      {plan.tracks.map((t) => <TabsContent key={t.key} value={t.key} variant="line"><Track track={t} cards={plan.missionCards} when={slotText(plan, rounds, t.key)} /></TabsContent>)}
      <TabsContent value="scene" variant="line"><SceneTab scene={plan.scene} /></TabsContent>
      <TabsContent value="gift" variant="line"><GiftTab plan={plan} /></TabsContent>
      <TabsContent value="promo" variant="line"><Promo plan={plan} rounds={rounds} /></TabsContent>
    </Tabs>
  )
}

/** Official product logo on its white plate (logos have dark ink, so they need it in dark mode) */
function TrackLogo({ track }: { track: PlanTrack }) {
  return <span className="plan-logo"><Image src={track.logo} alt={track.name} width={120} height={24} unoptimized /></span>
}

/** Track × branch × time: tap to switch a round on or off */
function RoundPicker({ plan, rounds, onToggle, disabled }: { plan: MarketingPlan; rounds: PlanRounds; onToggle: (key: string, start: string) => void; disabled: boolean }) {
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {plan.tracks.map((t) => (
        <div key={t.key} data-tone={t.tone} className="tone-block space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <TrackLogo track={t} />
            <span className="tone-ink text-lg font-semibold">{t.ages}</span>
          </div>
          {t.branches.map((b) => {
            const key = roundKey(t.key, b.key)
            const picked = rounds[key] ?? []
            const clash = picked.map((s) => t.clashes?.[`${b.key}@${s}`]).filter(Boolean)
            return (
              <div key={b.key} role="group" aria-label={`${t.name} ${b.name}`} className="space-y-2">
                <div className="font-semibold">{b.name}</div>
                <div className="flex flex-wrap gap-2">
                  {(plan.times[b.key] ?? []).map((x) => (
                    <button key={x.start} type="button" disabled={disabled} aria-pressed={picked.includes(x.start)} onClick={() => onToggle(key, x.start)} className="round-chip num">
                      {x.start}–{x.end}
                    </button>
                  ))}
                </div>
                {clash.map((c) => <p key={c} className="flex gap-2 text-base"><AlertTriangle className="mt-1 h-4 w-4 shrink-0" /> {c}</p>)}
              </div>
            )
          })}
          {t.branchNote && <p className="text-base text-gray-700 dark:text-muted-foreground">{t.branchNote}</p>}
        </div>
      ))}
    </div>
  )
}

/** Seats per branch from the chosen rounds, and rounds where two tracks run together */
function summary(plan: MarketingPlan, rounds: PlanRounds) {
  const branches = new Map<string, { name: string; seats: number }>()
  const running = new Map<string, string[]>()
  for (const t of plan.tracks) for (const b of t.branches) {
    const picked = rounds[roundKey(t.key, b.key)] ?? []
    const row = branches.get(b.key) ?? { name: b.name, seats: 0 }
    row.seats += picked.length * b.seats
    branches.set(b.key, row)
    for (const s of picked) running.set(`${b.name} ${s} น.`, [...(running.get(`${b.name} ${s} น.`) ?? []), t.name])
  }
  return {
    branches: [...branches.values()],
    together: [...running].filter(([, names]) => names.length > 1).map(([when, names]) => `${when} มี ${names.join(' กับ ')} พร้อมกัน ต้องใช้ครูและห้องเพิ่ม`),
  }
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

function Overview({ plan, rounds, onToggle, disabled }: { plan: MarketingPlan; rounds: PlanRounds; onToggle: (key: string, start: string) => void; disabled: boolean }) {
  const { branches, together } = summary(plan, rounds)
  const seats = [...branches, { name: 'รวมทุกสาขา', seats: branches.reduce((n, b) => n + b.seats, 0) }]
  const tones: Tone[] = ['violet', 'orange', 'green']
  return (
    <div className="space-y-8">
      <div data-tone="orange" className="tone-block space-y-2">
        <h2 className="text-2xl font-bold leading-snug">{plan.title}</h2>
        <p className="tone-ink text-lg font-semibold">เกมหลัก: {plan.game}</p>
        <p className="max-w-prose text-base leading-relaxed">{plan.idea}</p>
      </div>
      <Section title="เลือกรอบเวลา" description={`${plan.timesNote} · กดเปิดหรือปิดรอบได้ บันทึกให้ทันที`}>
        <RoundPicker plan={plan} rounds={rounds} onToggle={onToggle} disabled={disabled} />
        {together.length > 0 && <Block tone="yellow" title="รอบที่ซ้อนกัน" icon={AlertTriangle} items={together} />}
      </Section>
      <Section title="จำนวนที่รับ" description={plan.target}>
        <div className="grid gap-3 sm:grid-cols-3">
          {seats.map((s, i) => (
            <div key={s.name} data-tone={tones[i % tones.length]} className="stat-tile">
              <div className="stat-tile-value">{s.seats} ที่นั่ง</div>
              <div className="stat-tile-label">{s.name}</div>
            </div>
          ))}
        </div>
      </Section>
      <Section title="บรรยากาศที่อยากได้" description="ภาพจำลองให้ครูเห็นแนวทาง ไม่ใช่แบบต่อจริง">
        <Photos photos={plan.tracks.map((t) => t.photos[0])} />
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block tone="yellow" title="คิดแต้มแบบเดียวกันทุกธีม" icon={Trophy} items={plan.rules.map((r) => `${r.points}: ${r.label}`)} />
        <Block tone="violet" title={`ของแจก: ${plan.gift.name}`} icon={Gift} items={plan.gift.notes} />
      </div>
      <Block tone="green" title="ทำไปเพื่ออะไร" icon={CheckCircle2} items={plan.goals} />
      <Block tone="red" title="ต้องสรุปก่อนประกาศ" icon={HelpCircle} items={plan.decide} ordered />
    </div>
  )
}

function Photos({ photos }: { photos: PlanTrack['photos'] }) {
  return (
    <div className="plan-photos">
      {photos.map((p) => <Image key={p.src} src={p.src} alt={p.alt} width={1536} height={1024} sizes="(min-width: 1024px) 50vw, 100vw" />)}
    </div>
  )
}

function Track({ track: t, when, cards }: { track: PlanTrack; when: string; cards: string }) {
  const total = t.timing.reduce((sum, x) => sum + x.minutes, 0)
  return (
    <div className="space-y-8">
      <div data-tone={t.tone} className="tone-block space-y-2">
        <h2 className="text-2xl font-bold leading-snug">{t.tagline}</h2>
        <p className="tone-ink text-lg font-semibold">อายุ {t.ages} · {when}</p>
        <p className="text-base leading-relaxed">{t.easy}</p>
      </div>
      <Section
        title="โจทย์ของเด็ก"
        description="ครูอ่านให้ฟังก่อนเริ่ม แล้วตั้งใบโจทย์ไว้ข้างเครื่องตัวอย่าง"
        action={<Button asChild variant="outline"><a href={cards} target="_blank" rel="noreferrer"><Printer className="h-4 w-4" /> พิมพ์ใบโจทย์ A4</a></Button>}
      >
        <div data-tone={t.tone} className="tone-block space-y-4">
          <p className="text-xl font-bold leading-relaxed">{t.mission.task}</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <div className="tone-block-title"><CheckCircle2 className="h-5 w-5" />{t.launch.drive ? 'หุ่นต้องทำได้' : 'เครื่องต้องทำได้'}</div>
              <ul className="tone-list">{t.mission.must.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
            <div className="space-y-4">
              <div>
                <div className="tone-block-title"><Trophy className="h-5 w-5" /> ผ่านเมื่อ</div>
                <p className="text-base leading-relaxed">{t.mission.pass}</p>
              </div>
              <div>
                <div className="tone-block-title"><HelpCircle className="h-5 w-5" /> ติดตรงไหน</div>
                <p className="text-base leading-relaxed">{t.mission.stuck}</p>
              </div>
            </div>
          </div>
        </div>
      </Section>
      <Section title="โต๊ะตัวอย่าง" description="จัดแบบในรูป เด็กเดินมาดูได้ตลอดตอนต่อ รูปเป็นภาพจำลอง ไม่ใช่แบบต่อจริง">
        <div className="space-y-6">
          <Photos photos={[t.sample.photo]} />
          {t.sample.build && <CatapultSteps build={t.sample.build} drive={t.launch.drive} />}
          <ul data-tone={t.tone} className="tone-list">{t.sample.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      </Section>
      <Section title="บรรยากาศที่อยากได้" description="ภาพจำลองให้ครูเห็นแนวทาง ไม่ใช่แบบต่อจริง">
        <Photos photos={t.photos} />
      </Section>
      <Section title={t.launch.drive ? 'เติมลูก ขับไป แล้วกดยิง' : 'โหลดแล้วกดปุ่มยิง'} description={t.launch.handLatch ? 'ภาพหลักการมองจากด้านข้าง เป้าอยู่ทางขวา ครูต้องต่อต้นแบบก่อนถึงจะรู้ตำแหน่งรูจริง' : undefined}>
        <div className="space-y-6">
          {t.launch.handLatch && <CatapultSteps drive={t.launch.drive} />}
          <ul data-tone={t.tone} className="tone-list">{t.launch.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block tone={t.tone} title="จัดฉากป้อม" icon={Target} items={t.scene} />
        <Block tone="yellow" title="เส้นยิงบนพื้น ห้ามเข้าใกล้กว่าเส้น" icon={ShieldCheck} items={[...t.lines, 'ระหว่างยิง ห้ามใครอยู่ระหว่างเส้นกับป้อม']} />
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
        <Block tone="green" title="ห้องและครูที่เสนอ" icon={Users} items={[...t.branches.map((b) => `${b.name}: รอบละ ${b.seats} คน · ห้อง ${b.room} · ครู ${b.teachers}`), ...(t.branchNote ? [t.branchNote] : [])]} />
        <Block tone="yellow" title="ความปลอดภัย" icon={ShieldCheck} items={[t.safety]} />
      </div>
    </div>
  )
}

/** Fidget cut through the middle: hub bulges, body hugs it, the gap lets it turn (gap drawn wider than real) */
function SpinnerCut() {
  return (
    <svg viewBox="0 0 640 250" role="img" aria-label="ภาพผ่ากลางฟิดเจ็ต แกนกลางป่องอยู่ในร่องของตัวมอนสเตอร์ มีช่องว่างคั่นรอบวง" className="cut-view">
      <text x="320" y="28">นิ้วโป้งจับตรงนี้</text>
      <path d="M320 38v26m-8-9 8 9 8-9M320 218v-26m-8 9 8-9 8 9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <g fill="var(--tone-green)">
        <path d="M34 72H172L146 128L176 184H34Q20 184 20 170V86Q20 72 34 72Z" />
        <path d="M606 72H468L494 128L464 184H606Q620 184 620 170V86Q620 72 606 72Z" />
      </g>
      <path d="M190 72H450L476 128L446 184H194L164 128Z" fill="var(--tone-orange)" />
      <text x="84" y="137" className="on-part">ตัวหมุน</text>
      <text x="556" y="137" className="on-part">ตัวหมุน</text>
      <text x="320" y="137" className="on-part">แกนอยู่นิ่ง</text>
      <text x="320" y="244">นิ้วชี้จับตรงนี้</text>
    </svg>
  )
}

/** Backdrop + box fronts for the print shop, and the shopping list */
function SceneTab({ scene }: { scene: MarketingPlan['scene'] }) {
  return (
    <div className="space-y-8">
      <Block tone="yellow" title="ทำตามลำดับนี้" icon={ClipboardList} items={scene.steps} ordered />
      <Section title="แบบและขนาดที่ต้องพิมพ์" description="PDF ขนาดจริงทั้ง 2 ไฟล์">
        <div className="grid gap-6 lg:grid-cols-2">
          {scene.prints.map((p) => (
            <div key={p.file} className="space-y-3">
              <Image src={p.image} alt={p.alt} width={p.width} height={p.height} sizes="(min-width: 1024px) 50vw, 100vw" className="h-auto w-full rounded-2xl" />
              <h3 className="text-lg font-semibold">{p.title}</h3>
              <ul data-tone="violet" className="tone-list">{p.spec.map((s) => <li key={s}>{s}</li>)}</ul>
              <Button asChild variant="outline"><a href={p.file} download><Download className="h-4 w-4" /> โหลด PDF ขนาดจริง</a></Button>
            </div>
          ))}
        </div>
      </Section>
      <Section title="รายการซื้อ" description="ราคาหน้าเว็บวันที่ 30 ธ.ค. 69 เช็คอีกครั้งก่อนสั่ง">
        <div className="grid gap-4 lg:grid-cols-2">
          {scene.shopping.map((s) => (
            <div key={s.name} data-tone="orange" className="tone-block space-y-2">
              <div className="tone-block-title"><ShoppingCart className="h-5 w-5" /> {s.name}</div>
              <p className="text-base font-semibold">{s.quantity}</p>
              <p className="text-base leading-relaxed">{s.spec}</p>
              <p className="text-base leading-relaxed">ราคา: {s.price}</p>
              {s.shop && <Button asChild variant="outline"><a href={s.shop.url} target="_blank" rel="noreferrer"><ShoppingCart className="h-4 w-4" /> ดูที่ {s.shop.label}</a></Button>}
            </div>
          ))}
        </div>
      </Section>
      <Block tone="green" title="ประกอบฉากหน้างาน" icon={Hammer} items={scene.setup} ordered />
    </div>
  )
}

/** Giveaway: turn the 3D models, see them in use, download the print files */
function GiftTab({ plan }: { plan: MarketingPlan }) {
  const g = plan.gift
  const links = (list: { file: string; label: string }[]) => (
    <div className="flex flex-wrap gap-2">
      {list.map((f) => (
        <Button key={f.file} asChild variant="outline">
          <a href={giftFileUrl(plan.slug, f.file)}><Download className="h-4 w-4" /> {f.label}</a>
        </Button>
      ))}
    </div>
  )
  return (
    <div className="space-y-8">
      <Section title={g.name} description="แตะตัวไหน ตัวนั้นหมุน ลากเพื่อดูรอบตัว">
        <div data-tone="orange"><ModelSpinner models={g.models} label={`โมเดล 3 มิติของ${g.name}`} /></div>
      </Section>
      <Section title="ข้างในหมุนได้ยังไง" description="ภาพผ่ากลางตัว ช่องว่างวาดให้กว้างกว่าจริงเพื่อให้เห็นชัด">
        <div className="grid items-center gap-6 lg:grid-cols-2">
          <SpinnerCut />
          <ul data-tone="green" className="tone-list">{g.inside.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      </Section>
      <Section title="ดาวน์โหลดไฟล์พิมพ์" description="เปิดใน Bambu Studio ตั้งค่าเครื่อง P2S ไว้ให้แล้ว ใครมีลิงก์ไฟล์ก็โหลดได้">
        <div className="grid gap-4 lg:grid-cols-2">
          <div data-tone="green" className="tone-block lg:col-span-2">
            <div className="tone-block-title"><Printer className="h-5 w-5" /> พิมพ์จริง: ฐานละแบบ พร้อมกัน 10 ตัว</div>
            {links(g.plates)}
          </div>
          <div data-tone="blue" className="tone-block">
            <div className="tone-block-title"><Printer className="h-5 w-5" /> พิมพ์ลองก่อน 1 ตัว</div>
            {links(g.test)}
          </div>
          <div data-tone="violet" className="tone-block">
            <div className="tone-block-title"><Package className="h-5 w-5" /> ไฟล์ทั้งชุดและตัวกระดาษ</div>
            {links(g.files)}
          </div>
        </div>
      </Section>
      <Section title="ตัวกระดาษที่ใช้เป็นเป้าในเกม" description="ติดบนแก้วเฉพาะตัวกระดาษ ส่วนตัวพิมพ์ 3D เก็บไว้แจกตอนจบ (ภาพจำลองทำด้วย AI)">
        <div className="plan-photos">
          {g.mockups.map((m) => (
            <figure key={m.src}>
              <Image src={m.src} alt={m.alt} width={1400} height={1045} sizes="(min-width: 1024px) 50vw, 100vw" />
              <figcaption><strong>{m.title}</strong> {m.detail}</figcaption>
            </figure>
          ))}
        </div>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block tone="violet" title="แจกยังไง" icon={Gift} items={g.notes} />
        <Block tone="green" title="เล่นยังไง" icon={CheckCircle2} items={g.howTo} />
        <Block tone="blue" title="ข้อมูลการพิมพ์" icon={Printer} items={g.print} />
        <Block tone="yellow" title="ต้องตรวจก่อนแจก" icon={ShieldCheck} items={g.check} />
      </div>
    </div>
  )
}

function Promo({ plan, rounds }: { plan: MarketingPlan; rounds: PlanRounds }) {
  const post = plan.draftPost((key) => slotText(plan, rounds, key))
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(post)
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
        description="เวลาในโพสต์เปลี่ยนตามรอบที่เลือกในแท็บภาพรวม"
        action={<Button variant="outline" onClick={copy}><Copy className="h-4 w-4" /> คัดลอก</Button>}
      >
        <div data-tone="slate" className="tone-block whitespace-pre-wrap text-base leading-relaxed">{post}</div>
      </Section>
    </div>
  )
}
