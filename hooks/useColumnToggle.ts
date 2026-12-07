'use client'

import { useCallback, useEffect, useState } from 'react'

// Show/hide columns of a DataTable, remembered per page in localStorage.
// Ported from aoocommerce lib/useColumnToggle.ts (aoo-techstack/ui/DATATABLE.md).
//
// Stored as `{ fp, visible }` where fp = every declared column key in code order:
// when code adds/removes a column the fp changes → columns the user already saw keep
// their choice, NEW columns get their default (otherwise a new column stays silently
// hidden for everyone who ever toggled one).
// Loaded after mount (never in the initial render) — SSR has no localStorage → hydration mismatch.

export interface ColumnConfig<T extends string = string> {
  key: T
  label: string
  defaultVisible?: boolean
  alwaysVisible?: boolean
}

export function useColumnToggle<T extends string>(storageKey: string, columns: ColumnConfig<T>[]) {
  const fingerprint = columns.map((c) => c.key).join(',')
  const defaults = () => new Set(columns.filter((c) => c.defaultVisible !== false).map((c) => c.key))
  const [visibleColumns, setVisibleColumns] = useState<Set<T>>(defaults)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      if (!stored) return
      const parsed = JSON.parse(stored) as { fp?: string; visible?: T[] }
      if (typeof parsed?.fp !== 'string' || !Array.isArray(parsed.visible)) return
      const always = columns.filter((c) => c.alwaysVisible).map((c) => c.key)
      if (parsed.fp === fingerprint) {
        setVisibleColumns(new Set([...parsed.visible, ...always]))
        return
      }
      const known = new Set(parsed.fp.split(','))
      const picked = new Set(parsed.visible)
      setVisibleColumns(new Set([
        ...columns.filter((c) => (known.has(c.key) ? picked.has(c.key) : c.defaultVisible !== false)).map((c) => c.key),
        ...always,
      ]))
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per key/schema
  }, [storageKey, fingerprint])

  const toggleColumn = useCallback((key: T) => {
    setVisibleColumns((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      try { localStorage.setItem(storageKey, JSON.stringify({ fp: fingerprint, visible: [...next] })) } catch { /* noop */ }
      return next
    })
  }, [storageKey, fingerprint])

  const isCol = useCallback((key: T) => visibleColumns.has(key), [visibleColumns])

  return { visibleColumns, toggleColumn, isCol, configs: columns }
}
