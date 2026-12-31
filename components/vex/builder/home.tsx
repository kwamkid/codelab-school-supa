'use client'

// Start page of the builder: pick a set (GO · IQ · V5), go on with unsaved work, or open a saved model.

import { useState } from 'react'
import { Blocks, FileInput, FolderOpen, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionLoading } from '@/components/ui/loading'
import { Pill } from '@/components/ui/pill'
import { RowAction } from '@/components/ui/row-actions'
import { Section } from '@/components/ui/section'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { formatNumber, thaiDateTimeLabel } from '@/lib/format'
import { isStudentBuilder, vexApi } from '@/lib/vex/builder-api'
import { PART_SYSTEMS, PART_SYSTEM_LOGO, type BuildRow, type PartSystem } from '@/lib/vex/parts'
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
  onOpen: (id: string) => void
  onRenamed: (id: string, name: string) => void
  onDiscard: (key: Unfinished['key']) => void
  onDeleted: (id: string) => void
}

const editedLabel = (at: number | null) => (at ? `แก้ล่าสุด ${thaiDateTimeLabel(new Date(at).toISOString())}` : 'เก็บไว้ในเครื่องนี้')

export function BuilderHome({ top, unfinished, onStart, onImport, onOpen, onRenamed, onDiscard, onDeleted }: BuilderHomeProps) {
  const { data, loading, reload } = useAdminJson<{ builds: BuildRow[] }>(vexApi('/builds'))
  const [naming, setNaming] = useState<BuildRow | null>(null)
  const [saving, setSaving] = useState(false)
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
  const loose = unfinished.filter((u) => !u.id || (builds && !builds.some((b) => b.id === u.id)))
  return (
    <div className="builder-home">
      {top}
      <div className="builder-home-in">
        <Section title="ต่อโมเดลใหม่ เลือกชุด VEX" action={!student && <Button variant="outline" onClick={onImport}><FileInput /> นำเข้าไฟล์ 3D</Button>}>
          <div className="set-grid">
            {SETS.map(([s, note]) => (
              <button key={s} type="button" className="press-flat set-card" aria-label={`ต่อโมเดลใหม่ด้วย ${PART_SYSTEMS[s]}`} onClick={() => onStart(s)}>
                <span className="set-logo"><img src={PART_SYSTEM_LOGO[s]} alt={PART_SYSTEMS[s]} /></span>
                <span className="set-note">{note}</span>
              </button>
            ))}
          </div>
        </Section>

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

        <Section title="โมเดลที่บันทึกไว้" count={builds?.length}>
          {loading && !data ? <SectionLoading /> : !builds?.length ? (
            <EmptyState icon={FolderOpen} title="ยังไม่มีโมเดลที่บันทึกไว้" />
          ) : (
            <div className="build-grid">
              {builds.map((b) => {
                const newer = unfinished.find((u) => u.id === b.id)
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
                        {b.canEdit && <RowAction kind="edit" label="เปลี่ยนชื่อ" onClick={() => setNaming(b)} />}
                        {b.canEdit && <RowAction kind="delete" onClick={() => remove(b)} confirm={{ title: `ลบโมเดล “${b.name}”?`, description: 'ลบแล้วกู้คืนไม่ได้', destructive: true, confirmText: 'ลบ' }} />}
                      </>
                    )}
                  >
                    {formatNumber(newer?.count ?? b.part_count)} ชิ้น {!student && `· ${b.created_by_name ?? 'ทีมงาน'} `}{newer && <Pill tone="amber" size="sm">แก้ค้างไว้</Pill>}
                  </ModelCard>
                )
              })}
            </div>
          )}
        </Section>
      </div>
      <NameDialog open={!!naming} rename initial={naming?.name ?? ''} saving={saving} onClose={() => setNaming(null)} onSave={rename} />
    </div>
  )
}
