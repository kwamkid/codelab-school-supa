'use client'

// Search + system + category + picture grid of VEX parts. Used by the library page (the builder has its own parts-bar.tsx).

import { useEffect, useMemo, useRef, useState } from 'react'
import { SearchX } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { FormSelect } from '@/components/ui/form-select'
import { SearchInput } from '@/components/ui/search-input'
import { formatNumber } from '@/lib/format'
import { ALL, PART_SYSTEMS, filterParts, type PartFilter, type PartsCatalog, type VexPart } from '@/lib/vex/parts'
import { tr } from '@/lib/i18n'
import { PartTile } from './part-tile'

const PAGE = 60

interface PartBrowserProps {
  catalog: PartsCatalog
  onPick: (part: VexPart) => void
}

export function PartBrowser({ catalog, onPick }: PartBrowserProps) {
  const [filter, setFilter] = useState<PartFilter>({ system: ALL, category: ALL, query: '' })
  const [limit, setLimit] = useState(PAGE)
  const end = useRef<HTMLDivElement>(null)

  const change = (patch: Partial<PartFilter>) => {
    setFilter((f) => ({ ...f, ...patch }))
    setLimit(PAGE)
  }

  const found = useMemo(() => filterParts(catalog, filter), [catalog, filter])
  const systems = useMemo(
    () => [
      { value: ALL, label: tr('ทุกระบบ') },
      ...Object.entries(PART_SYSTEMS).map(([value, label]) => ({ value, label, hint: formatNumber(catalog.parts.filter((p) => p.s === value).length) })),
    ],
    [catalog],
  )
  const categories = useMemo(() => {
    const inSystem = catalog.parts.filter((p) => filter.system === ALL || p.s === filter.system)
    return [
      { value: ALL, label: tr('ทุกหมวด') },
      ...catalog.cats
        .map(([value, label]) => ({ value, label, n: inSystem.filter((p) => p.c === value).length }))
        .filter((c) => c.n)
        .map(({ value, label, n }) => ({ value, label, hint: formatNumber(n) })),
    ]
  }, [catalog, filter.system])

  // Next page of tiles when the end of the grid comes near
  useEffect(() => {
    const el = end.current
    if (!el || limit >= found.length) return
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setLimit((n) => n + PAGE), { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [found.length, limit])

  return (
    <>
      <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_12rem_15rem]">
        <SearchInput value={filter.query} onChange={(query) => change({ query })} placeholder={tr('ค้นหา เช่น 2x8 beam, gear, 228-2500')} />
        <FormSelect value={filter.system} onValueChange={(system) => change({ system, category: ALL })} options={systems} />
        <FormSelect value={filter.category} onValueChange={(category) => change({ category })} options={categories} />
      </div>
      <div className="space-y-3">
        <p className="py-1 text-base text-muted-foreground">{tr('พบ {0} รายการ', formatNumber(found.length))}</p>
        {found.length ? (
          <div className="part-grid">
            {found.slice(0, limit).map((p) => <PartTile key={p.id} part={p} onPick={onPick} />)}
          </div>
        ) : (
          <EmptyState icon={SearchX} title={tr('ไม่พบชิ้นส่วนที่ค้นหา')} description={tr('ลองใช้คำภาษาอังกฤษสั้น ๆ หรือเลือกทุกหมวด')} />
        )}
        <div ref={end} className="h-px" />
      </div>
    </>
  )
}
