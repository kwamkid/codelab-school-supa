'use client'

// Central data table — every list table in the app uses this (owner 2026-12-08).
// Ported from aoocommerce components/ui/DataTable.tsx; spec: aoo-techstack/ui/DATATABLE.md.
//
//  • Desktop (md+): real table — click a header to sort, drag a header edge to resize
//    (double-click = fit content), ⠿ grip to reorder (`reorderable`), hide/show columns,
//    "reset layout" button. Widths/order/visibility are remembered per `storageKey` in localStorage.
//  • Phone (<md): ONE CARD PER ROW (mandatory) — `label : value` pairs, or `mobileCardRender`.
//  • Optional: totals row (`footer` per column), heatmap cells (`cellStyle`), client paging (`pageSize`) or server paging (`serverPaging`), row selection,
//    inline cell edit (`edit`), sub-rows (`getSubRows`), detail panel (`renderExpanded`).
//
// Lessons kept from the original (read before changing):
//  – localStorage is read in useEffect after mount, never in the first render (hydration).
//  – @dnd-kit renders only after mount (its ids differ between server and client).
//  – saved order/widths are tied to a fingerprint of the declared column keys → code adds a column = reset.
//  – before any resize widths are % of `defaultWidth`; the first drag freezes every column in px.
//  – the reorder grip is its own small button so it never fights the sort click.

import {
  type ReactNode, Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react'
import {
  ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronRight, Columns3, GripVertical, HelpCircle,
  Inbox, Loader2, RotateCcw, X, type LucideIcon,
} from 'lucide-react'
import {
  DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent, closestCenter, MeasuringStrategy,
} from '@dnd-kit/core'
import { SortableContext, horizontalListSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { FormSelect } from '@/components/ui/form-select'
import { Tooltip } from '@/components/ui/tooltip'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Pagination } from '@/components/ui/pagination'
import { EmptyState } from '@/components/ui/empty-state'
import { useColumnToggle, type ColumnConfig } from '@/hooks/useColumnToggle'

// ── Types ──

export type SortDir = 'asc' | 'desc'
export type SortValue = string | number | boolean | Date | null | undefined

const SORT_COLLATOR = new Intl.Collator(['th', 'en'], { numeric: true, sensitivity: 'base' })
const NUMERIC_RE = /^-?\d+(\.\d+)?$/
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2})?/

/** numbers (also "863.00") and dates compare as numbers, text Thai/English with digits in numeric order, empty = null */
function toSortKey(v: unknown): number | string | null {
  if (v == null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v instanceof Date) return v.getTime()
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (!s) return null
  if (NUMERIC_RE.test(s) && s.length < 16) return Number(s)
  if (ISO_DATE_RE.test(s)) { const t = Date.parse(s); if (!Number.isNaN(t)) return t }
  return s
}

/** empty values always last, whichever direction */
function compareSortKeys(a: number | string | null, b: number | string | null, dir: SortDir): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
  const r = typeof a === 'number' && typeof b === 'number' ? a - b : SORT_COLLATOR.compare(String(a), String(b))
  return dir === 'asc' ? r : -r
}

function isPlainSortValue(v: unknown): boolean {
  return v == null || ['string', 'number', 'boolean'].includes(typeof v) || v instanceof Date
}

export type EditInputType = 'text' | 'number' | 'select'

export interface EditConfig<T> {
  type: EditInputType
  getValue: (row: T) => string | number | null | undefined
  /** Enter / ✓ / pick (select) — throw to show the error under the cell */
  onSave: (row: T, value: string) => void | Promise<void>
  options?: { value: string; label: string }[]
  /** return an error message or null */
  validate?: (value: string) => string | null
}

export interface DataTableColumn<T> {
  key: string
  label: string
  /** small icon before the label (header + auto mobile card) */
  labelIcon?: ReactNode
  /** explanation shown as a ? tooltip after the label */
  hint?: ReactNode
  /** can't be hidden in the column picker */
  alwaysVisible?: boolean
  /** shown by default (default true) */
  defaultVisible?: boolean
  headerClassName?: string
  cellClassName?: string
  /** per-cell inline style on the desktop <td> (e.g. heatmap background: `rateCellStyle`) */
  cellStyle?: (row: T) => React.CSSProperties | undefined
  /** totals row value under this column (desktop: <tfoot> row · phone: a last "รวม" card).
   *  A function gets every row in `data` (all pages, not just this one). */
  footer?: ReactNode | ((rows: T[]) => ReactNode)
  /** inline style on the desktop totals cell (heatmap: `footerStyle: () => rateCellStyle(v, t)`) */
  footerStyle?: (rows: T[]) => React.CSSProperties | undefined
  render: (row: T, index: number) => ReactNode
  /** value in the auto mobile card when it should differ from the table cell */
  mobileRender?: (row: T, index: number) => ReactNode
  /** leave this column out of the auto mobile card */
  hideMobile?: boolean
  /** clicks in this cell don't trigger onRowClick (action buttons) */
  stopPropagation?: boolean
  /** With `onSort` (server sorts): only `sortable: true` columns.
   *  Without `onSort`, when the table holds every row: any column whose value is readable
   *  (`sortValue`, else `row[key]` when plain) sorts itself; `sortable: false` opts out. */
  sortable?: boolean
  /** value to sort by when the cell renders something else */
  sortValue?: (row: T) => SortValue
  /** relative width (px basis) — columns share the table by these until the user resizes */
  defaultWidth?: number
  /** drag-resize (default on) */
  resizable?: boolean
  /** drag the ⠿ grip to reorder */
  reorderable?: boolean
  /** click the cell to edit it in place */
  edit?: EditConfig<T>
  align?: 'left' | 'center' | 'right'
  /** this column takes the leftover width instead of the last one */
  grow?: boolean
}

function headerJustifyClass<T>(col: DataTableColumn<T>): string {
  if (col.align === 'center') return 'justify-center'
  if (col.align === 'right') return 'justify-end'
  const hc = col.headerClassName || ''
  if (/(^|\s)!?text-center(\s|$)/.test(hc)) return 'justify-center'
  if (/(^|\s)!?text-right(\s|$)/.test(hc)) return 'justify-end'
  return ''
}

function alignTextClass<T>(col: DataTableColumn<T>): string {
  if (col.align === 'center') return 'text-center'
  if (col.align === 'right') return 'text-right'
  return ''
}

/** Server-side paging: the page holds one page of rows, the server knows the total */
export interface ServerPaging {
  page: number
  pageSize: number
  totalRecords: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}

export interface RowExpandControl {
  expanded: boolean
  toggle: () => void
}

export interface DataTableProps<T> {
  /** unique per table — localStorage key for widths / order / hidden columns */
  storageKey: string
  columns: DataTableColumn<T>[]
  /** every row (client paging / no paging) or the current page (`serverPaging`) */
  data: T[]
  getRowId: (row: T) => string
  /** first load — rows replaced by a spinner */
  loading?: boolean
  /** refetch in flight — rows stay, dimmed */
  refreshing?: boolean
  onRowClick?: (row: T) => void
  rowClassName?: (row: T) => string
  emptyMessage?: string
  emptyDescription?: string
  emptyIcon?: LucideIcon
  /** extra content under the empty message (e.g. a "create" button) */
  emptyAction?: ReactNode

  /** client paging: split `data` into pages of this size (sort runs across all rows) */
  pageSize?: number
  pageSizeOptions?: number[]
  /** server paging (overrides `pageSize`) */
  serverPaging?: ServerPaging

  // selection
  selectedIds?: Set<string>
  onSelectionChange?: (ids: Set<string>) => void
  isRowSelectable?: (row: T) => boolean
  rowSelectHint?: (row: T) => string | null
  /** what the header tick box covers (default: rows on this page) */
  selectAllScope?: T[]

  /** honour declared widths exactly (table-layout fixed) — for tables that must fit one screen */
  fitWidth?: boolean
  /** header follows the page scroll, first column sticks left (no selection / expand) */
  sticky?: boolean

  /** custom mobile card (replaces the label : value list) */
  mobileCardRender?: (row: T, index: number, expand?: RowExpandControl) => ReactNode
  mobileCompact?: boolean

  /** extra controls in the desktop footer bar (left of reset / columns) */
  footerChildren?: ReactNode
  /** hide the desktop footer bar when there is no paging (small embedded tables) */
  hideFooter?: boolean

  // controlled (server) sort
  sortBy?: string
  sortDir?: SortDir
  onSort?: (key: string, dir: SortDir | null) => void

  /** child rows under a row behind a chevron (desktop; same columns) */
  getSubRows?: (row: T) => T[] | null | undefined
  /** free-form panel under a row behind a chevron (desktop row + under the mobile card) */
  renderExpanded?: (row: T) => ReactNode
  isExpandable?: (row: T) => boolean
  expandedIds?: Set<string>
  onToggleExpand?: (id: string) => void
  /** page draws its own open/close control in a cell → no chevron column */
  expandToggleInCell?: boolean
}

// ── Component ──

export function DataTable<T>({
  storageKey,
  columns,
  data: dataProp,
  getRowId,
  loading: loadingProp = false,
  refreshing = false,
  onRowClick,
  rowClassName,
  emptyMessage = 'ไม่มีข้อมูล',
  emptyDescription,
  emptyIcon = Inbox,
  emptyAction,
  pageSize: clientPageSize,
  pageSizeOptions = [10, 20, 50, 100],
  serverPaging,
  selectedIds,
  onSelectionChange,
  isRowSelectable,
  rowSelectHint,
  selectAllScope,
  fitWidth = false,
  sticky = false,
  mobileCardRender,
  mobileCompact = false,
  footerChildren,
  hideFooter = false,
  sortBy,
  sortDir,
  onSort,
  getSubRows,
  renderExpanded,
  isExpandable,
  expandedIds,
  onToggleExpand,
  expandToggleInCell,
}: DataTableProps<T>) {
  // ── Paging ──
  const [clientPage, setClientPage] = useState(1)
  const [clientSize, setClientSize] = useState(clientPageSize ?? 0)
  const clientPaged = !serverPaging && !!clientPageSize
  // a filter changed the row set → back to page 1 (staying on page 3 of a new result reads as "nothing found")
  const rowCount = dataProp.length
  useEffect(() => { setClientPage(1) }, [rowCount])
  const holdsAllRows = !serverPaging
  const totalRecords = serverPaging ? serverPaging.totalRecords : dataProp.length
  const pageSize = serverPaging ? serverPaging.pageSize : clientPaged ? clientSize : Math.max(1, dataProp.length)
  const totalPages = Math.max(1, Math.ceil(totalRecords / Math.max(1, pageSize)))
  const currentPage = serverPaging ? serverPaging.page : clientPaged ? Math.min(clientPage, totalPages) : 1

  // ── Local sort (no `onSort`, every row is here) ──
  const [localSort, setLocalSort] = useState<{ key: string; dir: SortDir } | null>(null)
  const readSortValue = (col: DataTableColumn<T>) =>
    col.sortValue ?? ((row: T) => (row as Record<string, unknown>)[col.key] as SortValue)
  const isColSortable = (col: DataTableColumn<T>): boolean => {
    if (onSort) return !!col.sortable
    if (!holdsAllRows || col.sortable === false) return false
    if (col.sortValue) return true
    return dataProp.some((r) => {
      const v = (r as Record<string, unknown>)[col.key]
      return v != null && isPlainSortValue(v)
    }) && dataProp.every((r) => isPlainSortValue((r as Record<string, unknown>)[col.key]))
  }
  const activeSortKey = onSort ? sortBy : localSort?.key
  const activeSortDir = onSort ? sortDir : localSort?.dir

  const data = useMemo(() => {
    let rows = dataProp
    const col = !onSort && localSort && holdsAllRows ? columns.find((c) => c.key === localSort.key) : undefined
    if (col && localSort) {
      const read = readSortValue(col)
      rows = rows
        .map((row, i) => ({ row, i, k: toSortKey(read(row)) }))
        .sort((a, b) => compareSortKeys(a.k, b.k, localSort.dir) || a.i - b.i)
        .map((x) => x.row)
    }
    if (clientPaged) {
      const from = (currentPage - 1) * pageSize
      rows = rows.slice(from, from + pageSize)
    }
    return rows
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataProp, localSort, onSort, holdsAllRows, columns, clientPaged, currentPage, pageSize])

  const loading = loadingProp || (refreshing && data.length === 0)
  const dimRows = refreshing && !loading

  // ── Column toggle ──
  const colConfigs: ColumnConfig[] = columns.map((c) => ({
    key: c.key, label: c.label, alwaysVisible: c.alwaysVisible, defaultVisible: c.defaultVisible,
  }))
  const { isCol, visibleColumns, toggleColumn, configs } = useColumnToggle(`dt-cols:${storageKey}`, colConfigs)

  // ── Column order (after mount; tied to the declared-keys fingerprint) ──
  const orderStorageKey = `dt-order:${storageKey}`
  const schemaFingerprint = columns.map((c) => c.key).join(',')
  const [colOrder, setColOrder] = useState<string[]>(columns.map((c) => c.key))
  const [orderHydrated, setOrderHydrated] = useState(false)
  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(orderStorageKey) || 'null')
      if (parsed && parsed.fp === schemaFingerprint && Array.isArray(parsed.order)) {
        const valid = (parsed.order as string[]).filter((k) => columns.some((c) => c.key === k))
        if (valid.length === columns.length) setColOrder(valid)
      } else {
        setColOrder(columns.map((c) => c.key))
      }
    } catch { /* noop */ }
    setOrderHydrated(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderStorageKey, schemaFingerprint])
  useEffect(() => {
    if (!orderHydrated) return
    try { localStorage.setItem(orderStorageKey, JSON.stringify({ fp: schemaFingerprint, order: colOrder })) } catch { /* noop */ }
  }, [colOrder, orderStorageKey, orderHydrated, schemaFingerprint])

  const orderedColumns = colOrder
    .map((k) => columns.find((c) => c.key === k))
    .filter((c): c is DataTableColumn<T> => !!c)

  const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  // the click the browser fires after a reorder drag or a resize must not sort the column
  const suppressClickUntil = useRef(0)
  const swallowNextClick = () => { suppressClickUntil.current = Date.now() + 300 }
  const handleDragEnd = (e: DragEndEvent) => {
    swallowNextClick()
    const { active, over } = e
    if (!over || active.id === over.id) return
    setColOrder((prev) => {
      const oldIdx = prev.indexOf(String(active.id))
      const newIdx = prev.indexOf(String(over.id))
      if (oldIdx < 0 || newIdx < 0) return prev
      return arrayMove(prev, oldIdx, newIdx)
    })
  }

  const visibleCols = orderedColumns.filter((c) => isCol(c.key))

  // ── Column widths (after mount; tied to the fingerprint) ──
  const widthStorageKey = `dt-widths:${storageKey}`
  const [colWidths, setColWidths] = useState<Record<string, number>>({})
  const [widthsHydrated, setWidthsHydrated] = useState(false)
  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(widthStorageKey) || 'null') as { fp?: string; widths?: Record<string, number> } | null
      if (parsed?.fp === schemaFingerprint && parsed.widths && typeof parsed.widths === 'object') setColWidths(parsed.widths)
    } catch { /* noop */ }
    setWidthsHydrated(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widthStorageKey, schemaFingerprint])
  useEffect(() => {
    if (!widthsHydrated) return
    try {
      if (Object.keys(colWidths).length === 0) localStorage.removeItem(widthStorageKey)
      else localStorage.setItem(widthStorageKey, JSON.stringify({ fp: schemaFingerprint, widths: colWidths }))
    } catch { /* noop */ }
  }, [colWidths, widthStorageKey, widthsHydrated, schemaFingerprint])

  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const headerRowRef = useRef<HTMLTableRowElement | null>(null)

  // `sticky`: move the header cells down while the page scrolls (CSS sticky can't escape the
  // overflow-x wrapper, which is also a vertical scroll box)
  useEffect(() => {
    const row = headerRowRef.current
    if (!sticky || !row) return
    const table = row.closest('table')
    let scroller: HTMLElement | null = row.parentElement
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
    while (scroller && table && scroller.contains(table) && scroller.scrollHeight <= scroller.clientHeight + 1) {
      let next: HTMLElement | null = scroller.parentElement
      while (next && !/(auto|scroll)/.test(getComputedStyle(next).overflowY)) next = next.parentElement
      scroller = next
    }
    let frame = 0
    const place = () => {
      frame = 0
      if (!table) return
      const top = scroller ? scroller.getBoundingClientRect().top : 0
      const box = table.getBoundingClientRect()
      const offset = Math.max(0, Math.min(top - box.top, box.height - row.offsetHeight * 2))
      const value = offset > 0 ? `translateY(${offset}px)` : ''
      row.querySelectorAll('th').forEach((th) => { (th as HTMLElement).style.transform = value })
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(place) }
    const target: HTMLElement | Window = scroller ?? window
    target.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    place()
    return () => {
      target.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [sticky, mounted, data.length])

  const resetLayout = () => {
    setColWidths({})
    setColOrder(columns.map((c) => c.key))
    try {
      localStorage.removeItem(widthStorageKey)
      localStorage.removeItem(orderStorageKey)
    } catch { /* noop */ }
  }

  // ── Resize ──
  const dragRef = useRef<{ key: string; startX: number; startWidth: number; minWidth: number } | null>(null)
  const [dragKey, setDragKey] = useState<string | null>(null)

  /** Width a column needs, measured on a hidden copy of its header + the cells on screen:
   *  `fit` = everything on one line · `min` = narrowest without cutting a word/number */
  const measureColumn = (key: string, mode: 'fit' | 'min', headerOnly = false): number | null => {
    const th = headerRowRef.current?.querySelector(`th[data-col-key="${window.CSS.escape(key)}"]`) as HTMLTableCellElement | null
    const table = th?.closest('table')
    if (!th || !table?.parentElement) return null
    const probe = document.createElement('table')
    probe.className = table.className.replace(/\btable-fixed\b/, '')
    probe.style.cssText = `position:absolute;visibility:hidden;left:-99999px;top:0;table-layout:auto;width:${mode === 'min' ? '1px' : 'auto'}${mode === 'fit' ? ';white-space:nowrap' : ''}`
    const body = document.createElement('tbody')
    const cells: Element[] = headerOnly ? [th] : [th, ...Array.from(table.querySelectorAll(':scope > tbody > tr.data-tr'))
      .slice(0, 100)
      .map((tr) => (tr as HTMLTableRowElement).cells[th.cellIndex])
      .filter((c): c is HTMLTableCellElement => !!c)]
    for (const cell of cells) {
      const tr = document.createElement('tr')
      const copy = cell.cloneNode(true) as HTMLElement
      copy.style.width = 'auto'
      copy.style.transform = ''
      if (mode === 'fit') copy.querySelectorAll<HTMLElement>('*').forEach((el) => { el.style.whiteSpace = 'nowrap' })
      tr.appendChild(copy)
      body.appendChild(tr)
    }
    probe.appendChild(body)
    table.parentElement.appendChild(probe)
    const width = Math.ceil(probe.getBoundingClientRect().width + 4)
    probe.remove()
    return width
  }

  /** a column can't go narrower than its longest unbreakable piece (capped at 240px) */
  const columnFloor = (key: string): number => Math.min(240, Math.max(80, measureColumn(key, 'min') ?? 80))

  const startResize = (key: string, startX: number, startWidth: number, pointerId: number, handle: HTMLElement) => {
    if (dragRef.current) return
    const ths = headerRowRef.current
      ? Array.from(headerRowRef.current.querySelectorAll('th[data-col-key]')) as HTMLElement[]
      : []
    dragRef.current = { key, startX, startWidth, minWidth: columnFloor(key) }
    setDragKey(key)
    // first resize: freeze every column at its rendered px width so only this one moves
    if (Object.keys(colWidths).length === 0) {
      const snapshot: Record<string, number> = {}
      for (const th of ths) snapshot[th.dataset.colKey!] = th.offsetWidth
      setColWidths(snapshot)
    }
    try { handle.setPointerCapture(pointerId) } catch { /* old browser */ }
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag) return
      const next = Math.round(Math.min(1200, Math.max(drag.minWidth, drag.startWidth + e.clientX - drag.startX)))
      setColWidths((w) => ({ ...w, [drag.key]: next }))
    }
    const onUp = () => {
      swallowNextClick()
      dragRef.current = null
      setDragKey(null)
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
    }
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  /** double-click a column edge = fit it to its content (80–480px) */
  const autoFitColumn = (key: string) => {
    const measured = measureColumn(key, 'fit')
    if (measured == null) return
    const fitted = Math.min(480, Math.max(columnFloor(key), measured))
    const row = headerRowRef.current
    setColWidths((w) => {
      const base: Record<string, number> = Object.keys(w).length ? { ...w } : {}
      if (!Object.keys(w).length) row?.querySelectorAll<HTMLElement>('th[data-col-key]').forEach((c) => { base[c.dataset.colKey!] = c.offsetWidth })
      return { ...base, [key]: fitted }
    })
  }

  // saved widths narrower than a column's floor are widened back, so nothing shows cut
  const floorKey = visibleCols.map((c) => `${c.key}:${colWidths[c.key] ?? ''}`).join(',')
  useLayoutEffect(() => {
    if (!Object.keys(colWidths).length) return
    const bumps: Record<string, number> = {}
    for (const col of visibleCols) {
      const w = colWidths[col.key]
      if (w == null) continue
      const floor = columnFloor(col.key)
      if (w < floor) bumps[col.key] = floor
    }
    if (Object.keys(bumps).length) setColWidths((prev) => ({ ...prev, ...bumps }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, floorKey, mounted])

  // `fitWidth` before any resize: when a header label no longer fits its % share, switch to
  // px = floor + share of the room left (table scrolls sideways when the floors alone overflow)
  const [fitPx, setFitPx] = useState<Record<string, number> | null>(null)
  const [fitExtra, setFitExtra] = useState(0)
  const [fitBoxWidth, setFitBoxWidth] = useState(0)
  const fitActive = fitWidth && Object.keys(colWidths).length === 0
  useEffect(() => {
    const box = headerRowRef.current?.closest('table')?.parentElement
    if (!fitActive || !box || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setFitBoxWidth(box.clientWidth))
    ro.observe(box)
    return () => ro.disconnect()
  }, [fitActive, mounted])
  const fitColsKey = visibleCols.map((c) => `${c.key}:${c.defaultWidth ?? 100}`).join(',')
  useLayoutEffect(() => {
    const box = headerRowRef.current?.closest('table')?.parentElement
    let next: Record<string, number> | null = null
    if (fitActive && box && visibleCols.length) {
      const extra = Array.from(headerRowRef.current?.querySelectorAll<HTMLElement>(':scope > th:not([data-col-key])') ?? [])
        .reduce((sum, th) => sum + th.offsetWidth, 0)
      setFitExtra(extra)
      const room = box.clientWidth - extra
      const total = visibleCols.reduce((sum, c) => sum + (c.defaultWidth ?? 100), 0)
      const shares = visibleCols.map((c) => ({ key: c.key, share: (c.defaultWidth ?? 100) / total }))
      if (room > 0 && shares.some((c) => c.share * room < (measureColumn(c.key, 'min', true) ?? 0))) {
        const cols = shares.map((c) => ({ ...c, floor: columnFloor(c.key) }))
        const spare = Math.max(0, room - cols.reduce((sum, c) => sum + c.floor, 0))
        next = Object.fromEntries(cols.map((c) => [c.key, Math.floor(c.floor + spare * c.share)]))
      }
    }
    setFitPx((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, fitColsKey, fitActive, fitBoxWidth, mounted])

  const totalDefaultWidth = visibleCols.reduce((sum, col) => sum + (col.defaultWidth ?? 100), 0)
  const hasUserResized = Object.keys(colWidths).length > 0
  const fixedLayout = fitWidth || hasUserResized
  const growKey = visibleCols.find((c) => c.grow)?.key
  const isSlackCol = (col: DataTableColumn<T>, idx: number) =>
    growKey ? col.key === growKey : idx === visibleCols.length - 1
  const getColWidth = (col: DataTableColumn<T>): number | string | undefined => {
    if (colWidths[col.key] != null) return colWidths[col.key]
    if (fitPx?.[col.key] != null) return fitPx[col.key]
    if (hasUserResized) return col.defaultWidth
    if (col.defaultWidth == null) return undefined
    return `${(col.defaultWidth / totalDefaultWidth) * 100}%`
  }

  const handleSortClick = (key: string) => {
    if (onSort) {
      if (sortBy !== key) onSort(key, 'asc')
      else if (sortDir === 'asc') onSort(key, 'desc')
      else onSort(key, null)
      return
    }
    setLocalSort((prev) => (!prev || prev.key !== key ? { key, dir: 'asc' }
      : prev.dir === 'asc' ? { key, dir: 'desc' } : null))
  }

  // ── Inline edit ──
  const [editing, setEditing] = useState<{ rowId: string; key: string } | null>(null)
  const isEditing = (rowId: string, key: string) => editing?.rowId === rowId && editing?.key === key
  const stopEdit = useCallback(() => setEditing(null), [])

  // ── Selection ──
  const hasSelection = !!selectedIds && !!onSelectionChange
  const scopeRows = selectAllScope ?? data
  const selectableRows = isRowSelectable ? scopeRows.filter(isRowSelectable) : scopeRows
  const allSelected = hasSelection && selectableRows.length > 0 && selectableRows.every((r) => selectedIds!.has(getRowId(r)))
  /** only rows in scope change — rows picked on other pages/filters stay picked */
  const toggleAll = () => {
    if (!onSelectionChange || !selectedIds) return
    const next = new Set(selectedIds)
    for (const row of selectableRows) {
      const id = getRowId(row)
      if (allSelected) next.delete(id)
      else next.add(id)
    }
    onSelectionChange(next)
  }
  /** shift + click = every row between the last ticked one and this one */
  const lastToggledRef = useRef<string | null>(null)
  const toggleRow = (id: string, range = false) => {
    if (!onSelectionChange || !selectedIds) return
    const next = new Set(selectedIds)
    const on = !next.has(id)
    const ids = data.map(getRowId)
    const from = range && lastToggledRef.current ? ids.indexOf(lastToggledRef.current) : -1
    const to = ids.indexOf(id)
    if (from >= 0 && to >= 0) {
      for (const row of data.slice(Math.min(from, to), Math.max(from, to) + 1)) {
        if (isRowSelectable && !isRowSelectable(row)) continue
        if (on) next.add(getRowId(row))
        else next.delete(getRowId(row))
      }
      window.getSelection()?.removeAllRanges()
    } else if (on) next.add(id)
    else next.delete(id)
    lastToggledRef.current = id
    onSelectionChange(next)
  }

  // ── Expand (sub-rows / panel) ──
  const hasSubRows = !!getSubRows
  const hasPanel = !!renderExpanded
  const [internalExpanded, setInternalExpanded] = useState<Set<string>>(() => new Set())
  const isControlledExpand = !!expandedIds && !!onToggleExpand
  const expanded = isControlledExpand ? expandedIds! : internalExpanded
  const toggleExpanded = (id: string) => {
    if (isControlledExpand) { onToggleExpand!(id); return }
    setInternalExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const rowHasPanel = (row: T) => hasPanel && (isExpandable ? isExpandable(row) : true)
  const hasExpandCol = (hasSubRows || hasPanel) && !expandToggleInCell
    && data.some((row) => rowHasPanel(row) || (getSubRows?.(row)?.length ?? 0) > 0)
  const bodyColSpan = visibleCols.length + (hasSelection ? 1 : 0) + (hasExpandCol ? 1 : 0) + (hasUserResized ? 1 : 0)

  // ── Totals row ──
  const hasFooter = columns.some((c) => c.footer !== undefined)
  const footerValue = (col: DataTableColumn<T>): ReactNode =>
    typeof col.footer === 'function' ? (col.footer as (rows: T[]) => ReactNode)(dataProp) : col.footer
  const showFooterRow = hasFooter && !loading && data.length > 0

  const showPaging = !!serverPaging || clientPaged
  const changePage = (p: number) => (serverPaging ? serverPaging.onPageChange(p) : setClientPage(p))
  const changeSize = (s: number) => {
    if (serverPaging) serverPaging.onPageSizeChange(s)
    else { setClientSize(s); setClientPage(1) }
  }

  const layoutButtons = (
    <>
      <Tooltip label="คืนความกว้างและลำดับคอลัมน์เป็นค่าเริ่มต้น">
        <button type="button" onClick={resetLayout} aria-label="รีเซ็ตคอลัมน์"
          className="flex-shrink-0 rounded-md p-2 text-muted-foreground hover:bg-gray-100 hover:text-foreground dark:hover:bg-muted">
          <RotateCcw className="h-4 w-4" />
        </button>
      </Tooltip>
      <ColumnPicker configs={configs} visible={visibleColumns} toggle={toggleColumn} />
    </>
  )

  const empty = (
    <EmptyState icon={emptyIcon} title={emptyMessage} description={emptyDescription} action={emptyAction} />
  )

  const plainHeader = (
    <tr>
      {hasExpandCol && <th className="data-th w-8 !px-0" aria-hidden="true" />}
      {hasSelection && <th className="data-th w-10" />}
      {visibleCols.map((col) => (
        <th key={col.key} className={cn('data-th', alignTextClass(col), col.headerClassName)}>
          <span className="inline-flex items-center gap-1.5">{col.labelIcon}{col.label}</span>
        </th>
      ))}
    </tr>
  )

  const minTableWidth = visibleCols.reduce((sum, col) => {
    const w = colWidths[col.key]
    return sum + (typeof w === 'number' ? w : (col.defaultWidth ?? 100))
  }, 0) + (hasSelection ? 40 : 0) + (hasExpandCol ? 32 : 0)

  const table = (
    <table
      className={cn('w-full border-separate border-spacing-0', fixedLayout && 'table-fixed')}
      style={hasUserResized ? { minWidth: minTableWidth }
        : fitPx ? { minWidth: Object.values(fitPx).reduce((sum, w) => sum + w, 0) + fitExtra }
          : undefined}
    >
      <thead className="data-thead">
        {!mounted ? plainHeader : (
          <tr ref={headerRowRef}>
            <SortableContext items={visibleCols.map((c) => c.key)} strategy={horizontalListSortingStrategy}>
              {hasExpandCol && <th className="data-th w-8 !px-0" aria-hidden="true" />}
              {hasSelection && (
                <th className="data-th w-10">
                  <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="เลือกทั้งหมด" />
                </th>
              )}
              {visibleCols.map((col, idx) => (
                <SortableHeader
                  key={col.key}
                  col={col}
                  width={isSlackCol(col, idx) && !hasUserResized ? undefined : getColWidth(col)}
                  resizable={col.resizable !== false}
                  isSorted={activeSortKey === col.key}
                  sortDir={activeSortDir}
                  onSortClick={isColSortable(col) ? () => {
                    if (Date.now() < suppressClickUntil.current) return
                    handleSortClick(col.key)
                  } : undefined}
                  onResize={(startX, startWidth, pointerId, handle) => startResize(col.key, startX, startWidth, pointerId, handle)}
                  onResetWidth={() => autoFitColumn(col.key)}
                  isResizeActive={dragKey === col.key}
                />
              ))}
            </SortableContext>
            {/* after a resize: an empty filler takes the room left, so nothing left of a dragged column moves */}
            {hasUserResized && <th className="data-th !p-0" aria-hidden="true" />}
          </tr>
        )}
      </thead>
      <tbody className={cn('data-tbody', dimRows && 'opacity-50 transition-opacity')} aria-busy={dimRows || undefined}>
        {loading ? (
          <tr><td colSpan={bodyColSpan} className="py-16 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
          </td></tr>
        ) : data.length === 0 ? (
          <tr><td colSpan={bodyColSpan}>{empty}</td></tr>
        ) : data.map((row, idx) => {
          const rowId = getRowId(row)
          const subRows = getSubRows?.(row) || []
          const withPanel = rowHasPanel(row)
          const canExpand = subRows.length > 0 || withPanel
          const isOpen = canExpand && expanded.has(rowId)
          return (
            <Fragment key={rowId}>
              <tr
                className={cn('data-tr', onRowClick && 'cursor-pointer', rowClassName?.(row))}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {hasExpandCol && (
                  <td className="data-td w-8 !px-0 text-center">
                    {canExpand && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleExpanded(rowId) }}
                        aria-expanded={isOpen}
                        aria-label={isOpen ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียด'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-gray-100 hover:text-foreground dark:hover:bg-muted"
                      >
                        <ChevronRight className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-90')} />
                      </button>
                    )}
                  </td>
                )}
                {hasSelection && (
                  <td className="data-td w-10" onClick={(e) => e.stopPropagation()}>
                    {(() => {
                      const off = isRowSelectable ? !isRowSelectable(row) : false
                      const box = (
                        <Checkbox
                          checked={selectedIds!.has(rowId)}
                          disabled={off}
                          aria-label="เลือกแถว"
                          onClick={(e) => { e.preventDefault(); toggleRow(rowId, e.shiftKey) }}
                        />
                      )
                      const hint = off && rowSelectHint ? rowSelectHint(row) : null
                      return hint ? <Tooltip label={hint}><span className="inline-flex">{box}</span></Tooltip> : box
                    })()}
                  </td>
                )}
                {visibleCols.map((col) => {
                  const editable = !!col.edit
                  const inEdit = editable && isEditing(rowId, col.key)
                  return (
                    <td
                      key={col.key}
                      className={cn('data-td', alignTextClass(col), fixedLayout && 'overflow-hidden', col.cellClassName,
                        editable && !inEdit && 'cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-900/10')}
                      style={col.cellStyle?.(row)}
                      onClick={
                        col.stopPropagation
                          ? (e) => e.stopPropagation()
                          : editable
                            ? (e) => { e.stopPropagation(); if (!inEdit) setEditing({ rowId, key: col.key }) }
                            : undefined
                      }
                    >
                      {inEdit && col.edit ? <EditCell row={row} config={col.edit} onDone={stopEdit} /> : col.render(row, idx)}
                    </td>
                  )
                })}
                {hasUserResized && <td className="data-td !p-0" aria-hidden="true" />}
              </tr>
              {isOpen && subRows.map((sub, subIdx) => (
                <tr
                  key={getRowId(sub)}
                  className={cn('data-tr data-tr-sub', onRowClick && 'cursor-pointer', rowClassName?.(sub))}
                  onClick={onRowClick ? () => onRowClick(sub) : undefined}
                >
                  {hasExpandCol && <td className="data-td w-8 !px-0" />}
                  {hasSelection && <td className="data-td w-10" />}
                  {visibleCols.map((col) => (
                    <td
                      key={col.key}
                      className={cn('data-td', alignTextClass(col), fixedLayout && 'overflow-hidden', col.cellClassName)}
                      onClick={col.stopPropagation ? (e) => e.stopPropagation() : undefined}
                    >
                      {col.render(sub, subIdx)}
                    </td>
                  ))}
                  {hasUserResized && <td className="data-td !p-0" aria-hidden="true" />}
                </tr>
              ))}
              {isOpen && withPanel && (
                <tr className="data-tr-sub">
                  <td colSpan={bodyColSpan} className={cn('data-td', fixedLayout && 'overflow-hidden')}>
                    {renderExpanded!(row)}
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
      {showFooterRow && (
        <tfoot>
          <tr className="data-tr-total">
            {hasExpandCol && <td className="data-td" />}
            {hasSelection && <td className="data-td" />}
            {visibleCols.map((col, i) => (
              <td key={col.key} className={cn('data-td', alignTextClass(col), col.cellClassName)} style={col.footerStyle?.(dataProp)}>
                {col.footer !== undefined ? footerValue(col) : i === 0 ? 'รวม' : null}
              </td>
            ))}
            {hasUserResized && <td className="data-td !p-0" aria-hidden="true" />}
          </tr>
        </tfoot>
      )}
    </table>
  )

  return (
    <>
      {/* Desktop — DndContext only after mount (its ids differ between server and client) */}
      <div className="data-table-box hidden md:block">
        {dimRows && <div className="data-refresh-bar" aria-hidden="true" />}
        <div className={cn('data-table-wrap', sticky && 'data-table-sticky')}>
          {mounted ? (
            <DndContext
              sensors={dndSensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              onDragCancel={swallowNextClick}
              measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
            >
              {table}
            </DndContext>
          ) : table}
        </div>
        {showPaging ? (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={totalRecords}
            onPageChange={changePage}
            onPageSizeChange={changeSize}
            pageSizeOptions={pageSizeOptions}
            showFirstLastButtons
          >
            {footerChildren}
            {layoutButtons}
          </Pagination>
        ) : !hideFooter && (
          <div className="data-footer">
            <span className="mr-auto text-sm text-muted-foreground">{totalRecords.toLocaleString('th-TH')} รายการ</span>
            {footerChildren}
            {layoutButtons}
          </div>
        )}
      </div>

      {/* Phone — one card per row */}
      <div className={cn('data-card-list relative', dimRows && 'opacity-50 transition-opacity')} aria-busy={dimRows || undefined}>
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : data.length === 0 ? empty : data.map((row, idx) => {
          const rowId = getRowId(row)
          const withPanel = rowHasPanel(row)
          const isOpen = withPanel && expanded.has(rowId)
          const expand: RowExpandControl | undefined = withPanel
            ? { expanded: isOpen, toggle: () => toggleExpanded(rowId) }
            : undefined
          return (
            <div key={rowId}>
              <div
                className={cn(mobileCompact ? 'data-card-compact' : 'data-card',
                  onRowClick && 'cursor-pointer hover:bg-gray-50 dark:hover:bg-muted/60', rowClassName?.(row))}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {mobileCardRender ? mobileCardRender(row, idx, expand) : (
                  <div className="space-y-1.5">
                    {visibleCols.filter((c) => !c.hideMobile).map((col) => (
                      <div key={col.key} className="flex items-start justify-between gap-3"
                        onClick={col.stopPropagation ? (e) => e.stopPropagation() : undefined}>
                        <span className="data-card-label inline-flex items-center gap-1">{col.labelIcon}{col.label}</span>
                        <div className="min-w-0 text-right">{col.mobileRender ? col.mobileRender(row, idx) : col.render(row, idx)}</div>
                      </div>
                    ))}
                  </div>
                )}
                {expand && !mobileCardRender && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); expand.toggle() }}
                    aria-expanded={isOpen}
                    className="mt-2 inline-flex items-center gap-1 text-base text-primary"
                  >
                    <ChevronRight className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-90')} />
                    {isOpen ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียด'}
                  </button>
                )}
              </div>
              {isOpen && (
                <div className="data-tr-sub border-t border-border px-4 pb-4 pt-3">{renderExpanded!(row)}</div>
              )}
            </div>
          )
        })}
        {showFooterRow && (
          <div className="data-card data-tr-total space-y-1.5">
            <div className="font-semibold">รวม</div>
            {visibleCols.filter((c) => c.footer !== undefined && !c.hideMobile).map((col) => (
              <div key={col.key} className="flex items-start justify-between gap-3">
                <span className="data-card-label">{col.label}</span>
                <div className="min-w-0 text-right">{footerValue(col)}</div>
              </div>
            ))}
          </div>
        )}
        {showPaging && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={totalRecords}
            onPageChange={changePage}
            onPageSizeChange={changeSize}
            pageSizeOptions={pageSizeOptions}
          />
        )}
      </div>
    </>
  )
}

/* ── Column picker (hide / show columns) ── */
function ColumnPicker({ configs, visible, toggle }: {
  configs: ColumnConfig[]
  visible: Set<string>
  toggle: (key: string) => void
}) {
  const togglable = configs.filter((c) => !c.alwaysVisible)
  if (!togglable.length) return null
  return (
    <Popover>
      {/* PopoverTrigger doesn't forward refs → the tooltip anchors on a span around it */}
      <Tooltip label="เลือกคอลัมน์ที่แสดง">
        <span className="inline-flex">
        <PopoverTrigger asChild>
          <button type="button" aria-label="เลือกคอลัมน์"
            className="flex-shrink-0 rounded-md p-2 text-muted-foreground hover:bg-gray-100 hover:text-foreground dark:hover:bg-muted">
            <Columns3 className="h-4 w-4" />
          </button>
        </PopoverTrigger>
        </span>
      </Tooltip>
      <PopoverContent align="end" side="top" className="w-56 p-1">
        <div className="border-b border-border px-3 py-2 text-sm text-muted-foreground">แสดงคอลัมน์</div>
        <div className="max-h-80 overflow-y-auto overscroll-contain">
          {togglable.map((col) => (
            <label key={col.key} className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-base hover:bg-gray-50 dark:hover:bg-muted">
              <Checkbox checked={visible.has(col.key)} onCheckedChange={() => toggle(col.key)} />
              {col.label}
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/* ── Header cell: ⠿ reorder grip (own button) + label + sort arrow + resize grip on the right edge ── */
function SortableHeader<T>({
  col, width, isSorted, sortDir, onSortClick, onResize, onResetWidth, isResizeActive, resizable,
}: {
  col: DataTableColumn<T>
  /** number = px (after a resize); string = % (initial proportional layout) */
  width?: number | string
  isSorted: boolean
  sortDir?: SortDir
  onSortClick?: () => void
  onResize: (startX: number, startWidth: number, pointerId: number, handle: HTMLElement) => void
  onResetWidth: () => void
  isResizeActive: boolean
  resizable?: boolean
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: col.key, disabled: !col.reorderable })
  // right-aligned column: arrow before the label, so the (hidden) arrow doesn't push the label off the edge
  const arrowFirst = headerJustifyClass(col) === 'justify-end'
  const sortArrow = onSortClick ? (
          <span className={cn('flex-shrink-0 transition-opacity', !isSorted && 'opacity-0 group-hover:opacity-100')} aria-hidden="true">
            {isSorted
              ? sortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-primary" /> : <ArrowDown className="h-3.5 w-3.5 text-primary" />
              : <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />}
          </span>
  ) : null

  return (
    <th
      ref={setNodeRef}
      data-col-key={col.key}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        width,
        opacity: isDragging ? 0.4 : undefined,
        zIndex: isDragging ? 20 : undefined,
      }}
      className={cn('data-th group', alignTextClass(col), col.headerClassName, onSortClick && 'cursor-pointer select-none')}
      onClick={onSortClick}
      {...attributes}
      role="columnheader"
    >
      {col.reorderable && (
        <button type="button" {...listeners} onClick={(e) => e.stopPropagation()} className="dt-reorder-grip" aria-label={`ย้ายคอลัมน์ ${col.label}`}>
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      )}
      <div className={cn('flex items-center gap-1', headerJustifyClass(col))}>
        {arrowFirst && sortArrow}
        {col.labelIcon && <span className="mr-0.5 inline-flex flex-shrink-0">{col.labelIcon}</span>}
        <span className="whitespace-nowrap">{col.label}</span>
        {col.hint && (
          <Tooltip label={col.hint}>
            <span className="inline-flex text-muted-foreground" onClick={(e) => e.stopPropagation()}>
              <HelpCircle className="h-3.5 w-3.5" />
            </span>
          </Tooltip>
        )}
        {!arrowFirst && sortArrow}
      </div>
      {resizable && (
        <span
          onPointerDown={(e) => {
            e.stopPropagation()
            e.preventDefault()
            const th = e.currentTarget.closest('th') as HTMLElement
            onResize(e.clientX, th.offsetWidth, e.pointerId, e.currentTarget)
          }}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => { e.stopPropagation(); onResetWidth() }}
          className={cn('dt-resize-handle', isResizeActive && 'dt-resize-handle--active')}
          role="separator"
          aria-orientation="vertical"
          aria-label={`ปรับความกว้าง ${col.label}`}
        >
          <span className="dt-resize-handle-line" />
        </span>
      )}
    </th>
  )
}

/* ── Inline cell editor: Enter = save, Esc = cancel; select saves on pick ── */
function EditCell<T>({ row, config, onDone }: { row: T; config: EditConfig<T>; onDone: () => void }) {
  const initial = config.getValue(row)
  const initialText = initial == null ? '' : String(initial)
  const [value, setValue] = useState(initialText)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const commit = async (next: string = value) => {
    if (saving) return
    const err = config.validate?.(next) || null
    if (err) { setError(err); return }
    if (next === initialText) { onDone(); return }
    setSaving(true)
    try {
      await config.onSave(row, next)
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
      setSaving(false)
    }
  }

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); void commit() }
    else if (e.key === 'Escape') { e.preventDefault(); onDone() }
  }

  return (
    <div className="relative flex items-center gap-1">
      {config.type === 'select' ? (
        <div className="min-w-0 flex-1">
          <FormSelect
            value={value}
            disabled={saving}
            onValueChange={(v) => { setValue(v); void commit(v) }}
            options={config.options || []}
          />
        </div>
      ) : (
        // numbers: text + inputMode (never type="number" — the wheel changes it silently)
        <Input
          ref={inputRef}
          type="text"
          inputMode={config.type === 'number' ? 'decimal' : undefined}
          value={value}
          onChange={(e) => {
            const v = e.target.value
            if (config.type === 'number' && !/^-?\d*\.?\d*$/.test(v.replace(/,/g, ''))) return
            setValue(config.type === 'number' ? v.replace(/,/g, '') : v)
          }}
          onKeyDown={handleKey}
          disabled={saving}
          className={cn('h-9 text-sm', error && 'border-red-400')}
        />
      )}
      {config.type === 'select' ? (
        saving && <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin text-emerald-600" />
      ) : (
        <button type="button" onClick={(e) => { e.stopPropagation(); void commit() }} disabled={saving}
          className="flex-shrink-0 rounded p-1 text-emerald-600 hover:bg-emerald-50" aria-label="บันทึก">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        </button>
      )}
      <button type="button" onClick={(e) => { e.stopPropagation(); onDone() }} disabled={saving}
        className="flex-shrink-0 rounded p-1 text-muted-foreground hover:bg-gray-100" aria-label="ยกเลิก">
        <X className="h-4 w-4" />
      </button>
      {error && (
        <span className="absolute left-0 top-full z-10 mt-1 rounded border border-red-200 bg-card px-2 py-1 text-sm text-red-600 shadow-sm">
          {error}
        </span>
      )}
    </div>
  )
}
