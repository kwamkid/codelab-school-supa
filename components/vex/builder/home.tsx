'use client'

// Start page of the builder: pick a set (GO · IQ · V5), go on with unsaved work, or open a saved model.

import { Blocks, FolderOpen } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionLoading } from '@/components/ui/loading'
import { Pill } from '@/components/ui/pill'
import { RowAction } from '@/components/ui/row-actions'
import { Section } from '@/components/ui/section'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { formatNumber, thaiDateTimeLabel } from '@/lib/format'
import { PART_SYSTEMS, PART_SYSTEM_LOGO, type BuildRow, type PartSystem } from '@/lib/vex/parts'

const SETS: [PartSystem, string][] = [
  ['go', 'ใช้ชิ้นส่วน GO และ IQ'],
  ['iq', 'ใช้ชิ้นส่วน IQ และ GO'],
  ['v5', 'ใช้ชิ้นส่วน V5 เท่านั้น'],
]

/** Unsaved work shown as a card of its own. */
export interface Unfinished {
  key: string
  name: string
  count: number
  thumb: string | null
  dirty: boolean
  open: () => void
}

function ModelCard({ name, thumb, onOpen, children, action }: { name: string; thumb: string | null; onOpen: () => void; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="build-card">
      <button type="button" className="press-flat build-card-open" onClick={onOpen}>
        <span className="build-pic">{thumb ? <img src={thumb} alt="" /> : <Blocks className="size-10" />}</span>
        <span className="build-name">{name}</span>
        <span className="build-meta">{children}</span>
      </button>
      {action && <div className="build-card-action">{action}</div>}
    </div>
  )
}

export function BuilderHome({ unfinished, onStart, onOpen, onDeleted }: { unfinished: Unfinished[]; onStart: (s: PartSystem) => void; onOpen: (id: string) => void; onDeleted: (id: string) => void }) {
  const { data, loading, reload } = useAdminJson<{ builds: BuildRow[] }>('/api/admin/vex/builds')
  const remove = async (b: BuildRow) => {
    const res = await authFetch(`/api/admin/vex/builds/${b.id}`, { method: 'DELETE' })
    if (!res.ok) {
      toast.error((await res.json().catch(() => ({}))).error || 'ลบไม่สำเร็จ')
      return
    }
    toast.success('ลบโมเดลแล้ว')
    onDeleted(b.id)
    reload()
  }
  return (
    <div className="builder-home">
      <div className="builder-home-in">
        <Section title="ต่อโมเดลใหม่ เลือกชุด VEX">
          <div className="set-grid">
            {SETS.map(([s, note]) => (
              <button key={s} type="button" className="press-flat set-card" aria-label={`ต่อโมเดลใหม่ด้วย ${PART_SYSTEMS[s]}`} onClick={() => onStart(s)}>
                <span className="set-logo"><img src={PART_SYSTEM_LOGO[s]} alt={PART_SYSTEMS[s]} /></span>
                <span className="set-note">{note}</span>
              </button>
            ))}
          </div>
        </Section>

        {unfinished.length > 0 && (
          <Section title="ทำต่อ">
            <div className="build-grid">
              {unfinished.map((u) => (
                <ModelCard key={u.key} name={u.name || 'โมเดลใหม่'} thumb={u.thumb} onOpen={u.open}>
                  {formatNumber(u.count)} ชิ้น {u.dirty && <Pill tone="amber" size="sm">ยังไม่บันทึก</Pill>}
                </ModelCard>
              ))}
            </div>
          </Section>
        )}

        <Section title="โมเดลที่บันทึกไว้" count={data?.builds.length}>
          {loading && !data ? <SectionLoading /> : !data?.builds.length ? (
            <EmptyState icon={FolderOpen} title="ยังไม่มีโมเดลที่บันทึกไว้" />
          ) : (
            <div className="build-grid">
              {data.builds.map((b) => (
                <ModelCard
                  key={b.id}
                  name={b.name}
                  thumb={b.thumb}
                  onOpen={() => onOpen(b.id)}
                  action={b.canEdit && <RowAction kind="delete" onClick={() => remove(b)} confirm={{ title: `ลบโมเดล “${b.name}”?`, description: 'ลบแล้วกู้คืนไม่ได้', destructive: true, confirmText: 'ลบ' }} />}
                >
                  {formatNumber(b.part_count)} ชิ้น · {b.created_by_name ?? 'ทีมงาน'} · {thaiDateTimeLabel(b.updated_at)}
                </ModelCard>
              ))}
            </div>
          )}
        </Section>
      </div>
    </div>
  )
}
