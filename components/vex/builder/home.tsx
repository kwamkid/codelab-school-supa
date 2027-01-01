'use client'

// Start page of the builder: pick a set (GO · IQ · V5), go on with unsaved work, or open a saved model.

import { useState } from 'react'
import { Blocks, ClipboardCheck, FileInput, FolderOpen, LayoutTemplate, Plus, Share2, SquarePlus, Undo2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionLoading } from '@/components/ui/loading'
import { Pill } from '@/components/ui/pill'
import { RowAction } from '@/components/ui/row-actions'
import { Section } from '@/components/ui/section'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { formatNumber, thaiDateTimeLabel } from '@/lib/format'
import { isStudentBuilder, vexApi } from '@/lib/vex/builder-api'
import { PART_SYSTEMS, PART_SYSTEM_LOGO, type BuildLists, type BuildRow, type PartSystem, type TemplateState } from '@/lib/vex/parts'
import { NameDialog } from './dialogs'

const SETS: [PartSystem, string][] = [
  ['go', 'ใช้ชิ้นส่วน GO และ IQ'],
  ['iq', 'ใช้ชิ้นส่วน IQ และ GO'],
  ['v5', 'ใช้ชิ้นส่วน V5 เท่านั้น'],
]

/** Work that is not saved yet (kept in this browser). With an id it is a newer version of a saved model and shows on that model's card. */
export interface Unfinished {
  key: 'now' | 'kept'
  id: string | null
  name: string
  system: PartSystem
  count: number
  thumb: string | null
  at: number | null
  open: () => void
}

const SHARED: Record<TemplateState, { label: string; tone: 'blue' | 'amber' | 'red' }> = {
  live: { label: 'อยู่ในส่วนกลาง', tone: 'blue' },
  pending: { label: 'รอครูอนุมัติ', tone: 'amber' },
  rejected: { label: 'ยังไม่ผ่าน', tone: 'red' },
}

/** Shared by the start page and the title of the work page. */
export async function renameBuild(id: string, name: string): Promise<boolean> {
  const res = await authFetch(vexApi(`/builds/${id}`), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
  if (res.ok) toast.success('เปลี่ยนชื่อแล้ว')
  else toast.error((await res.json().catch(() => ({}))).error || 'เปลี่ยนชื่อไม่สำเร็จ')
  return res.ok
}

interface ModelCardProps {
  name: string
  system: PartSystem | null
  thumb: string | null
  onOpen: () => void
  children: React.ReactNode
  /** last line of the card */
  time: string
  actions?: React.ReactNode
}

function ModelCard({ name, system, thumb, onOpen, children, time, actions }: ModelCardProps) {
  return (
    <div className="build-card">
      <button type="button" className="press-flat build-card-open" onClick={onOpen}>
        <span className="build-pic">{thumb ? <img src={thumb} alt="" /> : <Blocks className="size-10" />}</span>
        {system && <img className="build-logo" src={PART_SYSTEM_LOGO[system]} alt={PART_SYSTEMS[system]} />}
        <span className="build-name">{name}</span>
        <span className="build-meta">{children}</span>
        <span className="build-time">{time}</span>
      </button>
      {actions && <div className="build-card-action">{actions}</div>}
    </div>
  )
}

interface BuilderHomeProps {
  /** over the page: who is signed in (students) */
  top?: React.ReactNode
  unfinished: Unfinished[]
  onStart: (s: PartSystem) => void
  onImport: () => void
  /** `work` = go on working in a template itself */
  onOpen: (id: string, work?: boolean) => void
  onCopy: (id: string) => void
  onRenamed: (id: string, name: string) => void
  onDiscard: (key: Unfinished['key']) => void
  onDeleted: (id: string) => void
}

/** Tabs of the start page. The one used last comes back after working on a model. */
type HomeTab = 'new' | 'templates' | 'mine' | 'pending' | 'others'
let lastTab: HomeTab = 'new'
/** A new model or a copy was made: back on the start page it is found under งานของฉัน. */
export const homeOpensMine = () => { lastTab = 'mine' }

const editedLabel = (at: number | null) => (at ? `แก้ล่าสุด ${thaiDateTimeLabel(new Date(at).toISOString())}` : 'เก็บไว้ในเครื่องนี้')

export function BuilderHome({ top, unfinished, onStart, onImport, onOpen, onCopy, onRenamed, onDiscard, onDeleted }: BuilderHomeProps) {
  const { data, loading, reload } = useAdminJson<BuildLists>(vexApi('/builds'))
  const [picked, setPicked] = useState<HomeTab>(lastTab)
  const [naming, setNaming] = useState<BuildRow | null>(null)
  const [saving, setSaving] = useState(false)
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  /** Mine → the centre. Students: a teacher looks at it first. */
  const share = async (b: BuildRow) => {
    const again = b.shared?.live || b.shared?.waiting
    const ok = await confirm({
      title: again ? `อัปเดต “${b.name}” ในส่วนกลาง?` : `เผยแพร่ “${b.name}” เข้าส่วนกลาง?`,
      description: `ใช้แบบที่บันทึกล่าสุด คนอื่นดูและคัดลอกไปใช้ได้ แต่แก้ของเราไม่ได้${student ? ' ครูจะตรวจก่อน และจะเห็นแค่ชื่อเล่นของเรา' : ''}`,
      confirmText: student ? 'ส่งให้ครูตรวจ' : again ? 'อัปเดต' : 'เผยแพร่',
    })
    if (!ok || busy) return
    setBusy(true)
    const res = await authFetch(vexApi(`/builds/${b.id}/share`), { method: 'POST' }).catch(() => null)
    setBusy(false)
    if (!res?.ok) return void toast.error((await res?.json().catch(() => null))?.error || 'เผยแพร่ไม่สำเร็จ')
    toast.success(student ? 'ส่งให้ครูตรวจแล้ว' : 'อยู่ในแม่แบบส่วนกลางแล้ว')
    reload()
  }
  /** Out of the centre: copies other people made stay theirs. */
  const withdraw = async (ids: (string | null | undefined)[]) => {
    for (const id of ids) {
      const res = id ? await authFetch(vexApi(`/builds/${id}`), { method: 'DELETE' }) : null
      if (res && !res.ok) return void toast.error((await res.json().catch(() => ({}))).error || 'เอาออกไม่สำเร็จ')
    }
    toast.success('เอาออกจากส่วนกลางแล้ว')
    window.dispatchEvent(new Event('vex-models-changed'))
    reload()
  }
  const remove = async (b: BuildRow) => {
    const res = await authFetch(vexApi(`/builds/${b.id}`), { method: 'DELETE' })
    if (!res.ok) {
      toast.error((await res.json().catch(() => ({}))).error || 'ลบไม่สำเร็จ')
      return
    }
    toast.success('ลบโมเดลแล้ว')
    onDeleted(b.id)
    reload()
  }
  const rename = async (name: string) => {
    if (!naming || saving) return
    setSaving(true)
    const ok = await renameBuild(naming.id, name)
    setSaving(false)
    if (!ok) return
    onRenamed(naming.id, name)
    setNaming(null)
    reload()
  }
  const student = isStudentBuilder()
  const builds = data?.builds
  // changes to a saved model sit on its own card; only models never saved get one here
  const loose = unfinished.filter((u) => !u.id || (builds && ![...builds, ...(data?.others ?? [])].some((b) => b.id === u.id)))
  /** A model somebody works on: mine, or (admins) a colleague's. */
  const own = (b: BuildRow) => {
    const newer = unfinished.find((u) => u.id === b.id)
    const { shared } = b
    return (
      <ModelCard
        key={b.id}
        name={b.name}
        system={b.system}
        thumb={newer?.thumb ?? b.thumb}
        onOpen={() => onOpen(b.id)}
        time={`บันทึกล่าสุด ${thaiDateTimeLabel(b.updated_at)}`}
        actions={(b.canEdit || newer) && (
          <>
            {newer && <RowAction icon={Undo2} label="ทิ้งที่แก้ค้าง" tone="warning" onClick={() => onDiscard(newer.key)} confirm={{ title: 'ทิ้งที่แก้ค้างไว้?', description: 'โมเดลจะกลับไปเป็นแบบที่บันทึกล่าสุด', destructive: true, confirmText: 'ทิ้ง' }} />}
            {b.mine && (!shared || shared.stale || shared.state === 'rejected') && <RowAction icon={Share2} label={shared ? (student ? 'ส่งแบบใหม่ให้ครูตรวจ' : 'อัปเดตแม่แบบ') : student ? 'ส่งเข้าส่วนกลาง' : 'เผยแพร่เข้าส่วนกลาง'} tone="primary" onClick={() => share(b)} />}
            {b.mine && shared && <RowAction kind="cancel" label="เอาออกจากส่วนกลาง" onClick={() => withdraw([shared.waiting, shared.live])} confirm={{ title: `เอา “${b.name}” ออกจากส่วนกลาง?`, description: 'งานของเรายังอยู่ ของที่คนอื่นคัดลอกไปแล้วก็ยังอยู่', confirmText: 'เอาออก' }} />}
            {b.canEdit && <RowAction kind="edit" label="เปลี่ยนชื่อ" onClick={() => setNaming(b)} />}
            {b.canEdit && <RowAction kind="delete" onClick={() => remove(b)} confirm={{ title: `ลบโมเดล “${b.name}”?`, description: `ลบแล้วกู้คืนไม่ได้${shared?.live ? ' แม่แบบในส่วนกลางยังอยู่' : ''}`, destructive: true, confirmText: 'ลบ' }} />}
          </>
        )}
      >
        {formatNumber(newer?.count ?? b.part_count)} ชิ้น {!b.mine && `· ${b.created_by_name ?? 'ทีมงาน'} `}
        {newer && <Pill tone="amber" size="sm">แก้ค้างไว้</Pill>}{' '}
        {shared && <Pill tone={SHARED[shared.state].tone} size="sm">{SHARED[shared.state].label}</Pill>}
        {shared?.state === 'rejected' && <span className="block text-red-700">ครูบอกว่า: {shared.reason}</span>}
        {b.copied_from && <span className="block truncate">คัดลอกจาก {b.copied_from}</span>}
      </ModelCard>
    )
  }
  const { templates = [], pending = [], others = [] } = data ?? {}
  const tabs: { key: HomeTab; label: string; /** phone */ short?: string; icon: typeof Plus; tone: string; count?: number }[] = [
    { key: 'new', label: 'ต่อใหม่', icon: SquarePlus, tone: 'orange' },
    { key: 'templates', label: 'เริ่มจากแม่แบบ', short: 'แม่แบบ', icon: LayoutTemplate, tone: 'violet', count: templates.length },
    { key: 'mine', label: 'งานของฉัน', icon: FolderOpen, tone: 'blue', count: (builds?.length ?? 0) + loose.length },
    ...(pending.length ? [{ key: 'pending' as const, label: 'รอตรวจ', icon: ClipboardCheck, tone: 'red', count: pending.length }] : []),
    ...(others.length ? [{ key: 'others' as const, label: 'งานของทีมงาน', icon: Users, tone: 'green', count: others.length }] : []),
  ]
  // the last one waiting was approved: that tab is gone
  const tab = tabs.some((t) => t.key === picked) || !data ? picked : 'new'
  return (
    <div className="builder-home">
      {top}
      <div className="builder-home-in">
        <Tabs value={tab} onValueChange={(t) => setPicked((lastTab = t as HomeTab))}>
          <TabsList variant="line">
            {tabs.map((t) => (
              <TabsTrigger key={t.key} value={t.key} data-tone={t.tone} className="home-tab">
                <t.icon /> <span className={t.short && 'max-sm:hidden'}>{t.label}</span>{t.short && <span className="sm:hidden">{t.short}</span>}{!!t.count && <span className="home-tab-count">{formatNumber(t.count)}</span>}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent variant="line" value="new">
        <Section title="เลือกชุด VEX ที่จะต่อ" action={!student && <Button variant="outline" onClick={onImport}><FileInput /> นำเข้าไฟล์ 3D</Button>}>
          <div className="set-grid">
            {SETS.map(([s, note]) => (
              <button key={s} type="button" className="press-flat set-card" aria-label={`ต่อโมเดลใหม่ด้วย ${PART_SYSTEMS[s]}`} onClick={() => onStart(s)}>
                <span className="set-logo"><img src={PART_SYSTEM_LOGO[s]} alt={PART_SYSTEMS[s]} /></span>
                <span className="set-note">{note}</span>
              </button>
            ))}
          </div>
        </Section>
          </TabsContent>
          <TabsContent variant="line" value="templates">
            {loading && !data ? <SectionLoading /> : !templates.length ? (
              <EmptyState icon={LayoutTemplate} title="ยังไม่มีแม่แบบ" description="เผยแพร่งานของฉันเข้าส่วนกลางได้จากแท็บงานของฉัน" />
            ) : (
          <Section description="กดดูและลองขยับได้ อยากแก้ให้กด “ใช้ชิ้นงานนี้” จะได้เป็นงานของฉัน">
            <div className="build-grid">
              {templates.map((b) => (
                <ModelCard
                  key={b.id} name={b.name} system={b.system} thumb={b.thumb} onOpen={() => onOpen(b.id)} time={`อัปเดต ${thaiDateTimeLabel(b.updated_at)}`}
                  actions={(
                    <>
                      <RowAction icon={Plus} label="ใช้ชิ้นงานนี้" tone="primary" onClick={() => onCopy(b.id)} />
                      {b.canEdit && <RowAction kind="edit" label="แก้แม่แบบ" onClick={() => onOpen(b.id, true)} />}
                      {(b.canEdit || b.mine) && <RowAction kind="delete" label="เอาออกจากส่วนกลาง" onClick={() => withdraw([b.id])} confirm={{ title: `เอา “${b.name}” ออกจากส่วนกลาง?`, description: 'ลบแม่แบบนี้แล้วกู้คืนไม่ได้ ของที่คนอื่นคัดลอกไปแล้วยังอยู่', destructive: true, confirmText: 'เอาออก' }} />}
                    </>
                  )}
                >
                  {formatNumber(b.part_count)} ชิ้น · {b.created_by_name ?? 'ทีมงาน'}
                </ModelCard>
              ))}
            </div>
          </Section>
            )}
          </TabsContent>
          <TabsContent variant="line" value="mine" className="space-y-8">
        {loose.length > 0 && (
          <Section title="ทำต่อ" description="เก็บให้เองในเครื่องนี้ กดบันทึกเมื่ออยากเก็บถาวร">
            <div className="build-grid">
              {loose.map((u) => (
                <ModelCard
                  key={u.key}
                  name={u.name || 'โมเดลใหม่'}
                  system={u.system}
                  thumb={u.thumb}
                  onOpen={u.open}
                  time={editedLabel(u.at)}
                  actions={<RowAction kind="delete" label="ทิ้ง" onClick={() => onDiscard(u.key)} confirm={{ title: 'ทิ้งโมเดลที่ยังไม่บันทึก?', description: 'ทิ้งแล้วกู้คืนไม่ได้', destructive: true, confirmText: 'ทิ้ง' }} />}
                >
                  {formatNumber(u.count)} ชิ้น <Pill tone="amber" size="sm">ยังไม่บันทึก</Pill>
                </ModelCard>
              ))}
            </div>
          </Section>
        )}
        <Section title={loose.length ? "บันทึกแล้ว" : undefined}>
          {loading && !data ? <SectionLoading /> : !builds?.length ? (
            <EmptyState icon={FolderOpen} title="ยังไม่มีงานของฉัน" description="ต่อโมเดลใหม่ หรือเริ่มจากแม่แบบ" />
          ) : <div className="build-grid">{builds.map(own)}</div>}
        </Section>
          </TabsContent>
          <TabsContent variant="line" value="pending">
          <Section description="เปิดดู ลองขยับ แล้วกดอนุมัติหรือส่งกลับ">
            <div className="build-grid">
              {pending.map((b) => (
                <ModelCard key={b.id} name={b.name} system={b.system} thumb={b.thumb} onOpen={() => onOpen(b.id)} time={`ส่งเมื่อ ${thaiDateTimeLabel(b.updated_at)}`}>
                  {formatNumber(b.part_count)} ชิ้น · {b.created_by_name} <Pill tone="amber" size="sm">รออนุมัติ</Pill>
                </ModelCard>
              ))}
            </div>
          </Section>
          </TabsContent>
          <TabsContent variant="line" value="others">
            <Section description="เห็นเฉพาะแอดมิน"><div className="build-grid">{others.map(own)}</div></Section>
          </TabsContent>
        </Tabs>
      </div>
      <NameDialog open={!!naming} rename initial={naming?.name ?? ''} saving={saving} onClose={() => setNaming(null)} onSave={rename} />
    </div>
  )
}
