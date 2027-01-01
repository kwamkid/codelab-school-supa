'use client'

// Start page of the builder: pick a set (GO · IQ · V5), go on with unsaved work, or open a saved model.

import { useState } from 'react'
import { Blocks, ClipboardCheck, FileInput, FolderOpen, LayoutTemplate, Plus, SearchX, Share2, Undo2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionLoading } from '@/components/ui/loading'
import { Pill } from '@/components/ui/pill'
import { RowAction } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { Section } from '@/components/ui/section'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { LanguageSwitcher } from '@/components/ui/language-switcher'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { formatNumber, thaiDateTimeLabel } from '@/lib/format'
import { isStudentBuilder, vexApi } from '@/lib/vex/builder-api'
import { PART_SYSTEMS, PART_SYSTEM_LOGO, type BuildLists, type BuildRow, type PartSystem, type TemplateState } from '@/lib/vex/parts'
import { dateTimeIn, locale, said, tr } from '@/lib/i18n'
import { NameDialog } from './dialogs'

const SETS: [PartSystem, string][] = [
  ['go', tr('ใช้ชิ้นส่วน GO และ IQ')],
  ['iq', tr('ใช้ชิ้นส่วน IQ และ GO')],
  ['v5', tr('ใช้ชิ้นส่วน V5 เท่านั้น')],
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
  live: { label: tr('อยู่ในส่วนกลาง'), tone: 'blue' },
  pending: { label: tr('รอครูอนุมัติ'), tone: 'amber' },
  rejected: { label: tr('ยังไม่ผ่าน'), tone: 'red' },
}

/** Shared by the start page and the title of the work page. */
export async function renameBuild(id: string, name: string): Promise<boolean> {
  const res = await authFetch(vexApi(`/builds/${id}`), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
  if (res.ok) toast.success(tr('เปลี่ยนชื่อแล้ว'))
  else toast.error(said((await res.json().catch(() => ({}))).error) || tr('เปลี่ยนชื่อไม่สำเร็จ'))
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
  beforeLanguage: () => boolean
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
type HomeTab = 'mine' | 'templates' | 'pending' | 'others'
let lastTab: HomeTab = 'mine'
/** A new model or a copy was made: back on the start page it is found under งานของฉัน. */
export const homeOpensMine = () => { lastTab = 'mine' }

/** Thai keeps its own short form with the Buddhist year */
const when = (iso: string) => (locale === 'th' ? thaiDateTimeLabel(iso) : dateTimeIn(iso))
const editedLabel = (at: number | null) => (at ? tr('แก้ล่าสุด {0}', when(new Date(at).toISOString())) : tr('เก็บไว้ในเครื่องนี้'))

export function BuilderHome({ top, beforeLanguage, unfinished, onStart, onImport, onOpen, onCopy, onRenamed, onDiscard, onDeleted }: BuilderHomeProps) {
  const { data, loading, reload } = useAdminJson<BuildLists>(vexApi('/builds'))
  const [picked, setPicked] = useState<HomeTab>(lastTab)
  const [find, setFind] = useState('')
  const [onlySet, setOnlySet] = useState<PartSystem | null>(null)
  const [naming, setNaming] = useState<BuildRow | null>(null)
  const [saving, setSaving] = useState(false)
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  /** Mine → the centre. Students: a teacher looks at it first. */
  const share = async (b: BuildRow) => {
    const again = b.shared?.live || b.shared?.waiting
    const ok = await confirm({
      title: again ? tr('อัปเดต “{0}” ในส่วนกลาง?', b.name) : tr('เผยแพร่ “{0}” เข้าส่วนกลาง?', b.name),
      description: tr('ใช้แบบที่บันทึกล่าสุด คนอื่นดูและคัดลอกไปใช้ได้ แต่แก้ของเราไม่ได้{0}', student ? tr(' ครูจะตรวจก่อน และจะเห็นแค่ชื่อเล่นของเรา') : ''),
      confirmText: student ? tr('ส่งให้ครูตรวจ') : again ? tr('อัปเดต') : tr('เผยแพร่'),
    })
    if (!ok || busy) return
    setBusy(true)
    const res = await authFetch(vexApi(`/builds/${b.id}/share`), { method: 'POST' }).catch(() => null)
    setBusy(false)
    if (!res?.ok) return void toast.error(said((await res?.json().catch(() => null))?.error) || tr('เผยแพร่ไม่สำเร็จ'))
    toast.success(student ? tr('ส่งให้ครูตรวจแล้ว') : tr('อยู่ในแม่แบบส่วนกลางแล้ว'))
    reload()
  }
  /** Out of the centre: copies other people made stay theirs. */
  const withdraw = async (ids: (string | null | undefined)[]) => {
    for (const id of ids) {
      const res = id ? await authFetch(vexApi(`/builds/${id}`), { method: 'DELETE' }) : null
      if (res && !res.ok) return void toast.error(said((await res.json().catch(() => ({}))).error) || tr('เอาออกไม่สำเร็จ'))
    }
    toast.success(tr('เอาออกจากส่วนกลางแล้ว'))
    window.dispatchEvent(new Event('vex-models-changed'))
    reload()
  }
  const remove = async (b: BuildRow) => {
    const res = await authFetch(vexApi(`/builds/${b.id}`), { method: 'DELETE' })
    if (!res.ok) {
      toast.error(said((await res.json().catch(() => ({}))).error) || tr('ลบไม่สำเร็จ'))
      return
    }
    toast.success(tr('ลบโมเดลแล้ว'))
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
        time={tr('บันทึกล่าสุด {0}', when(b.updated_at))}
        actions={(b.canEdit || newer) && (
          <>
            {newer && <RowAction icon={Undo2} label={tr('ทิ้งที่แก้ค้าง')} tone="warning" onClick={() => onDiscard(newer.key)} confirm={{ title: tr('ทิ้งที่แก้ค้างไว้?'), description: tr('โมเดลจะกลับไปเป็นแบบที่บันทึกล่าสุด'), destructive: true, confirmText: tr('ทิ้ง') }} />}
            {b.mine && (!shared || shared.stale || shared.state === 'rejected') && <RowAction icon={Share2} label={shared ? (student ? tr('ส่งแบบใหม่ให้ครูตรวจ') : tr('อัปเดตแม่แบบ')) : student ? tr('ส่งเข้าส่วนกลาง') : tr('เผยแพร่เข้าส่วนกลาง')} tone="primary" onClick={() => share(b)} />}
            {b.mine && shared && <RowAction kind="cancel" label={tr('เอาออกจากส่วนกลาง')} onClick={() => withdraw([shared.waiting, shared.live])} confirm={{ title: tr('เอา “{0}” ออกจากส่วนกลาง?', b.name), description: tr('งานของเรายังอยู่ ของที่คนอื่นคัดลอกไปแล้วก็ยังอยู่'), confirmText: tr('เอาออก') }} />}
            {b.canEdit && <RowAction kind="edit" label={tr('เปลี่ยนชื่อ')} onClick={() => setNaming(b)} />}
            {b.canEdit && <RowAction kind="delete" onClick={() => remove(b)} confirm={{ title: tr('ลบโมเดล “{0}”?', b.name), description: tr('ลบแล้วกู้คืนไม่ได้{0}', shared?.live ? tr(' แม่แบบในส่วนกลางยังอยู่') : ''), destructive: true, confirmText: tr('ลบ') }} />}
          </>
        )}
      >
        {formatNumber(newer?.count ?? b.part_count)} {tr('ชิ้น')} {!b.mine && `· ${b.created_by_name ?? tr('ทีมงาน')} `}
        {newer && <Pill tone="amber" size="sm">{tr('แก้ค้างไว้')}</Pill>}{' '}
        {shared && <Pill tone={SHARED[shared.state].tone} size="sm">{SHARED[shared.state].label}</Pill>}
        {shared?.state === 'rejected' && <span className="block text-red-700">{tr('ครูบอกว่า:')} {shared.reason}</span>}
        {b.copied_from && <span className="block truncate">{tr('คัดลอกจาก')} {b.copied_from}</span>}
      </ModelCard>
    )
  }
  const { templates = [], pending = [], others = [] } = data ?? {}
  const tabs: { key: HomeTab; label: string; /** phone */ short?: string; icon: typeof Plus; tone: string; count?: number }[] = [
    { key: 'mine', label: tr('งานของฉัน'), icon: FolderOpen, tone: 'blue', count: (builds?.length ?? 0) + loose.length },
    { key: 'templates', label: tr('เริ่มจากแม่แบบ'), short: tr('แม่แบบ'), icon: LayoutTemplate, tone: 'violet', count: templates.length },
    ...(pending.length ? [{ key: 'pending' as const, label: tr('รอตรวจ'), icon: ClipboardCheck, tone: 'red', count: pending.length }] : []),
    ...(others.length ? [{ key: 'others' as const, label: tr('งานของทีมงาน'), icon: Users, tone: 'green', count: others.length }] : []),
  ]
  const word = find.trim().toLowerCase()
  const fits = (m: { name: string; system: PartSystem | null }) => (!onlySet || m.system === onlySet) && (!word || (m.name || tr('โมเดลใหม่')).toLowerCase().includes(word))
  const finder = (
    <div className="find-bar">
      <SearchInput className="min-w-0 flex-1 basis-64" placeholder={tr('ค้นหาโมเดล')} value={find} onChange={setFind} />
      <div className="find-sets" role="group" aria-label={tr('กรองตามชุด VEX')}>
        {SETS.map(([s]) => (
          <button key={s} type="button" className="press-flat find-set" aria-pressed={onlySet === s} aria-label={tr('เฉพาะ {0}', PART_SYSTEMS[s])} onClick={() => setOnlySet(onlySet === s ? null : s)}>
            <img src={PART_SYSTEM_LOGO[s]} alt="" />
          </button>
        ))}
      </div>
    </div>
  )
  const none = (
    <EmptyState icon={SearchX} title={tr('ไม่เจอโมเดลที่ค้นหา')} action={<Button variant="outline" onClick={() => { setFind(''); setOnlySet(null) }}>{tr('ดูทั้งหมด')}</Button>} />
  )
  const grid = <M extends { name: string; system: PartSystem | null }>(list: M[], card: (m: M) => React.ReactNode) => {
    const found = list.filter(fits)
    return found.length ? <div className="build-grid">{found.map(card)}</div> : none
  }
  const going = loose.filter(fits)
  const mine = (builds ?? []).filter(fits)
  // the last one waiting was approved: that tab is gone
  const tab = tabs.some((t) => t.key === picked) || !data ? picked : 'mine'
  return (
    <div className="builder-home">
      {top}
      <div className="builder-home-in">
        <Tabs value={tab} onValueChange={(t) => setPicked((lastTab = t as HomeTab))}>
          <div className="home-top">
            <TabsList variant="line" className="min-w-0 flex-1">
              {tabs.map((t) => (
                <TabsTrigger key={t.key} value={t.key} data-tone={t.tone} className="home-tab">
                  <t.icon /> <span className={t.short && 'max-sm:hidden'}>{t.label}</span>{t.short && <span className="sm:hidden">{t.short}</span>}{!!t.count && <span className="home-tab-count">{formatNumber(t.count)}</span>}
                </TabsTrigger>
              ))}
            </TabsList>
            <LanguageSwitcher before={beforeLanguage} />
          </div>
          <TabsContent variant="line" value="templates" className="space-y-6">
            {finder}
            {loading && !data ? <SectionLoading /> : !templates.length ? (
              <EmptyState icon={LayoutTemplate} title={tr('ยังไม่มีแม่แบบ')} description={tr('เผยแพร่งานของฉันเข้าส่วนกลางได้จากแท็บงานของฉัน')} />
            ) : (
          <Section description={tr('กดดูและลองขยับได้ อยากแก้ให้กด “ใช้ชิ้นงานนี้” จะได้เป็นงานของฉัน')}>
            {grid(templates, (b) => (
                <ModelCard
                  key={b.id} name={b.name} system={b.system} thumb={b.thumb} onOpen={() => onOpen(b.id)} time={tr('อัปเดต {0}', when(b.updated_at))}
                  actions={(
                    <>
                      <RowAction icon={Plus} label={tr('ใช้ชิ้นงานนี้')} tone="primary" onClick={() => onCopy(b.id)} />
                      {b.canEdit && <RowAction kind="edit" label={tr('แก้แม่แบบ')} onClick={() => onOpen(b.id, true)} />}
                      {(b.canEdit || b.mine) && <RowAction kind="delete" label={tr('เอาออกจากส่วนกลาง')} onClick={() => withdraw([b.id])} confirm={{ title: tr('เอา “{0}” ออกจากส่วนกลาง?', b.name), description: tr('ลบแม่แบบนี้แล้วกู้คืนไม่ได้ ของที่คนอื่นคัดลอกไปแล้วยังอยู่'), destructive: true, confirmText: tr('เอาออก') }} />}
                    </>
                  )}
                >
                  {formatNumber(b.part_count)} {tr('ชิ้น ·')} {b.created_by_name ?? tr('ทีมงาน')}
                </ModelCard>
            ))}
          </Section>
            )}
          </TabsContent>
          <TabsContent variant="line" value="mine" className="space-y-6">
        <Section title={tr('ต่อโมเดลใหม่')} action={!student && <Button variant="outline" onClick={onImport}><FileInput /> {tr('นำเข้าไฟล์ 3D')}</Button>}>
          <div className="set-grid">
            {SETS.map(([s, note]) => (
              <button key={s} type="button" className="press-flat set-card" aria-label={tr('ต่อโมเดลใหม่ด้วย {0}', PART_SYSTEMS[s])} onClick={() => onStart(s)}>
                <span className="set-logo"><img src={PART_SYSTEM_LOGO[s]} alt={PART_SYSTEMS[s]} /></span>
                <span className="set-note">{note}</span>
              </button>
            ))}
          </div>
        </Section>
            {finder}
        {going.length > 0 && (
          <Section title={tr('ทำต่อ')} description={tr('เก็บให้เองในเครื่องนี้ กดบันทึกเมื่ออยากเก็บถาวร')}>
            <div className="build-grid">
              {going.map((u) => (
                <ModelCard
                  key={u.key}
                  name={u.name || tr('โมเดลใหม่')}
                  system={u.system}
                  thumb={u.thumb}
                  onOpen={u.open}
                  time={editedLabel(u.at)}
                  actions={<RowAction kind="delete" label={tr('ทิ้ง')} onClick={() => onDiscard(u.key)} confirm={{ title: tr('ทิ้งโมเดลที่ยังไม่บันทึก?'), description: tr('ทิ้งแล้วกู้คืนไม่ได้'), destructive: true, confirmText: tr('ทิ้ง') }} />}
                >
                  {formatNumber(u.count)} {tr('ชิ้น')} <Pill tone="amber" size="sm">{tr('ยังไม่บันทึก')}</Pill>
                </ModelCard>
              ))}
            </div>
          </Section>
        )}
        <Section title={going.length && mine.length ? tr('บันทึกแล้ว') : undefined}>
          {loading && !data ? <SectionLoading /> : !builds?.length ? (
            <EmptyState icon={FolderOpen} title={tr('ยังไม่มีงานของฉัน')} description={tr('ต่อโมเดลใหม่ หรือเริ่มจากแม่แบบ')} />
          ) : mine.length ? <div className="build-grid">{mine.map(own)}</div> : !going.length && none}
        </Section>
          </TabsContent>
          <TabsContent variant="line" value="pending" className="space-y-6">
            {finder}
          <Section description={tr('เปิดดู ลองขยับ แล้วกดอนุมัติหรือส่งกลับ')}>
            {grid(pending, (b) => (
                <ModelCard key={b.id} name={b.name} system={b.system} thumb={b.thumb} onOpen={() => onOpen(b.id)} time={tr('ส่งเมื่อ {0}', when(b.updated_at))}>
                  {formatNumber(b.part_count)} {tr('ชิ้น ·')} {b.created_by_name} <Pill tone="amber" size="sm">{tr('รออนุมัติ')}</Pill>
                </ModelCard>
            ))}
          </Section>
          </TabsContent>
          <TabsContent variant="line" value="others" className="space-y-6">
            {finder}
            <Section description={tr('เห็นเฉพาะแอดมิน')}>{grid(others, own)}</Section>
          </TabsContent>
        </Tabs>
      </div>
      <NameDialog open={!!naming} rename initial={naming?.name ?? ''} saving={saving} onClose={() => setNaming(null)} onSave={rename} />
    </div>
  )
}
