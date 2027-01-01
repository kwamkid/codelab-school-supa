'use client'

// Parts bar of the builder: a strip of category icons; a press opens the panel beside the model
// (phone: over its top half) and drills down category → group → parts. Knows nothing about the 3D side: it only says which part was picked.

import { memo, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, ChevronRight, Search, SearchX, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { RowAction } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { Tooltip } from '@/components/ui/tooltip'
import { authFetch } from '@/lib/auth-fetch'
import { useIsAppShell } from '@/hooks/useMediaQuery'
import { formatNumber } from '@/lib/format'
import { partFileUrl, updateInCatalog } from '@/lib/vex/part-files'
import { isStudentBuilder } from '@/lib/vex/builder-api'
import { FREQUENT, partCategories, type PartGroup } from '@/lib/vex/part-groups'
import { ALL, PART_SYSTEMS, PART_SYSTEM_LOGO, USABLE_IN, filterParts, type PartSystem, type PartsCatalog, type VexPart } from '@/lib/vex/parts'
import { said, tr } from '@/lib/i18n'
import { PartPicture, PartTile } from '../parts/part-tile'
import { CategoryIcon } from './category-icon'

const SEARCH = 'search'
const MAX_FOUND = 80
/** Four parts from across a group: its folder shows a mix, never one part that looks ready to pick. */
const spread = (parts: VexPart[]) => (parts.length <= 4 ? parts : [0, 1, 2, 3].map((i) => parts[Math.floor((i * (parts.length - 1)) / 3)]))

/** Off the shelf only: models that use the part keep it. */
async function hidePart(p: VexPart) {
  const res = await authFetch(`/api/admin/vex/own-parts/${p.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hidden: true }) })
  if (!res.ok) return void toast.error(said((await res.json().catch(() => ({}))).error) || tr('เอาออกไม่สำเร็จ'))
  updateInCatalog(p.id, { hidden: true })
  toast.success(tr('เอาออกจากคลังแล้ว'))
}

interface PartsBarProps {
  catalog: PartsCatalog
  /** set of the model: decides which parts are offered at all */
  system: PartSystem
  /** part in hand */
  activeId?: string
  /** phone: open at once (on a computer the panel is always there) */
  startOpen: boolean
  onPick: (id: string) => void
  onHint: (id: string) => void
}

export const PartsBar = memo(function PartsBar({ catalog, system, activeId, startOpen, onPick, onHint }: PartsBarProps) {
  const phone = useIsAppShell()
  const [shelf, setShelf] = useState<PartSystem>(system)
  const [open, setOpen] = useState<string | null>(startOpen || !phone ? FREQUENT : null)
  const [groupKey, setGroupKey] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const categories = useMemo(() => partCategories(catalog, shelf), [catalog, shelf])

  const category = categories.find((c) => c.key === open)
  const group = category && (category.groups.length === 1 ? category.groups[0] : category.groups.find((g) => g.key === groupKey))
  const found = useMemo(
    () => (open === SEARCH && query.trim() ? filterParts(catalog, { system: shelf, category: ALL, query }).slice(0, MAX_FOUND) : []),
    [catalog, shelf, open, query],
  )
  const shown: PartGroup[] = useMemo(
    () => (open === SEARCH ? (found.length ? [{ key: SEARCH, label: '', parts: found }] : []) : open === FREQUENT ? category?.groups ?? [] : group ? [group] : []),
    [open, found, category, group],
  )

  // Ask for the model addresses with the pictures, so the first press only has the file itself to wait for
  useEffect(() => {
    shown.forEach((g) => g.parts.forEach((p) => void partFileUrl(`glb/${p.id}.glb`)))
  }, [shown])

  const press = (key: string) => {
    setOpen(open === key && !groupKey ? null : key)
    setGroupKey(null)
  }
  const pick = useMemo(() => (p: VexPart) => {
    if (phone) setOpen(null)
    onPick(p.id)
  }, [phone, onPick])
  const hint = useMemo(() => (p: VexPart) => onHint(p.id), [onHint])

  return (
    <>
      <nav className="builder-cats" aria-label={tr('หมวดชิ้นส่วน')}>
        {USABLE_IN[system].length > 1 && (
          <div className="builder-shelf">
            {USABLE_IN[system].map((s) => (
              <Tooltip key={s} label={tr('ชิ้นส่วน {0}', PART_SYSTEMS[s])}>
                <button type="button" className="press-flat builder-shelf-btn" aria-pressed={s === shelf} aria-label={tr('ชิ้นส่วน {0}', PART_SYSTEMS[s])} onClick={() => setShelf(s)}>
                  <img src={PART_SYSTEM_LOGO[s]} alt="" />
                </button>
              </Tooltip>
            ))}
          </div>
        )}
        <button type="button" className="press-flat builder-cat" data-tone="slate" aria-pressed={open === SEARCH} onClick={() => press(SEARCH)}>
          <span className="builder-cat-pic"><Search /></span>
          {tr('ค้นหา')}
        </button>
        {categories.map((c) => (
          <button key={c.key} type="button" className="press-flat builder-cat" data-tone={c.tone} aria-pressed={open === c.key} onClick={() => press(c.key)}>
            <span className="builder-cat-pic"><CategoryIcon name={c.key} /></span>
            {c.label}
          </button>
        ))}
      </nav>

      {open && (category || open === SEARCH) && (
        <aside className="builder-tray" aria-label={tr('เลือกชิ้นส่วน')}>
          <div className="builder-tray-head">
            {group && category.groups.length > 1 && (
              <Button variant="ghost" size="icon" aria-label={tr('กลับไป {0}', category.label)} onClick={() => setGroupKey(null)}><ArrowLeft /></Button>
            )}
            {open === SEARCH
              ? <SearchInput autoFocus className="min-w-0 flex-1" value={query} onChange={setQuery} placeholder={tr('ค้นหาใน {0} เช่น 2x8 beam, gear', PART_SYSTEMS[shelf])} />
              : <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{category!.label}{group && category!.groups.length > 1 && ` › ${group.label}`}</h2>}
            <Button variant="ghost" size="icon" aria-label={tr('ปิดแถบชิ้นส่วน')} onClick={() => setOpen(null)}><X /></Button>
          </div>
          <div className="builder-tray-body">
            {category && open !== FREQUENT && !group && (
              <div className="group-list">
                {category.groups.map((g) => (
                  <button key={g.key} type="button" className="press-flat group-row" onClick={() => setGroupKey(g.key)}>
                    <span className="group-pics">{spread(g.parts).map((p) => <PartPicture key={p.id} part={p} mini />)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{g.label}</span>
                      <span className="block text-muted-foreground">{formatNumber(g.parts.length)} {tr('แบบ')}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
            {shown.map((g) => (
              <div key={g.key}>
                {open === FREQUENT && <h3 className="px-2 pb-1 text-base font-semibold text-muted-foreground">{g.label}</h3>}
                <div className="part-grid part-grid-compact">
                  {g.parts.map((p) => p.own && !isStudentBuilder() ? (
                    <div key={p.id} className="own-part">
                      <PartTile part={p} compact active={p.id === activeId} onPick={pick} onHint={hint} />
                      <span className="own-part-action"><RowAction kind="delete" label={tr('เอาออกจากคลัง')} onClick={() => hidePart(p)} confirm={{ title: tr('เอา “{0}” ออกจากคลัง?', p.name), description: tr('โมเดลที่ใช้ชิ้นนี้อยู่ยังใช้ได้เหมือนเดิม'), destructive: true, confirmText: tr('เอาออก') }} /></span>
                    </div>
                  ) : <PartTile key={p.id} part={p} compact active={p.id === activeId} onPick={pick} onHint={hint} />)}
                </div>
              </div>
            ))}
            {open === SEARCH && query.trim() && !found.length && <EmptyState icon={SearchX} title={tr('ไม่พบชิ้นส่วนที่ค้นหา')} description={tr('ลองใช้คำภาษาอังกฤษสั้น ๆ')} />}
          </div>
        </aside>
      )}
    </>
  )
})
