'use client'

// components/ui/callout-donut.tsx
// Donut whose slices point out to their own label (name + value) with a leader line. Labels on each side
// are pushed apart so small slices never overlap. Below lg there is no room for labels → donut + tappable list.
// Colours = data-tone names (globals.css "Colour tones"). Click a slice/label → onSelect(key).
//
// <CalloutDonut items={[{ key, label, value, valueText, tone }]} total="536" totalLabel="ห้องแชท" selected={k} onSelect={setK} />

import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'

export interface DonutItem {
  key: string
  label: string
  value: number
  /** second line of the label, e.g. "222 ห้อง · 41%" */
  valueText: string
  tone: string
}

interface Props {
  items: DonutItem[]
  total: string
  totalLabel: string
  selected?: string
  onSelect: (key: string) => void
}

const W = 800
const H = 510
const R = 155
const HOLE = 92
const LABEL_X = 190 // distance from centre to the label text
const PITCH = 48 // min distance between two labels on one side

const at = (cx: number, cy: number, r: number, a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)] as const

function slicePath(cx: number, cy: number, r: number, from: number, to: number) {
  const [x1, y1] = at(cx, cy, r, from)
  const [x2, y2] = at(cx, cy, r, to)
  const [x3, y3] = at(cx, cy, HOLE, to)
  const [x4, y4] = at(cx, cy, HOLE, from)
  const big = to - from > Math.PI ? 1 : 0
  return `M${x1},${y1}A${r},${r} 0 ${big} 1 ${x2},${y2}L${x3},${y3}A${HOLE},${HOLE} 0 ${big} 0 ${x4},${y4}Z`
}

/** Keep the order, push labels at least PITCH apart, stay inside the picture. */
function spread(ys: number[]) {
  const out = [...ys]
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], i ? out[i - 1] + PITCH : PITCH / 2)
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], i < out.length - 1 ? out[i + 1] - PITCH : H - PITCH / 2)
  return out
}

function layout(items: DonutItem[], start: number) {
  const full = Math.PI * 2
  const sum = items.reduce((s, i) => s + i.value, 0) || 1
  let acc = 0
  const slices = items.map((item) => {
    const from = start + (acc / sum) * full
    acc += item.value
    // a full circle would start and end on the same point and draw nothing
    const to = Math.min(start + (acc / sum) * full, from + full - 0.0001)
    return { item, from, to, mid: (from + to) / 2 }
  })
  const side = (right: boolean) => {
    const list = slices
      .filter((s) => (Math.sin(s.mid) >= 0) === right)
      .map((s) => ({ ...s, natural: at(W / 2, H / 2, R + 18, s.mid)[1] }))
      .sort((a, b) => a.natural - b.natural)
    const ys = spread(list.map((s) => s.natural))
    return list.map((s, i) => ({ ...s, right, y: ys[i] }))
  }
  const labels = [...side(true), ...side(false)]
  // how far labels sit from their slice; a label outside the picture (too many on one side) rules the turn out
  const cost = labels.reduce((s, l) => s + (l.y - l.natural) ** 2 + (l.y < 0 || l.y > H ? 1e6 : 0), 0)
  return { slices, labels, cost }
}

/** Turn the donut until the labels sit closest to their slices, so leader lines don't cross other slices. */
function bestLayout(items: DonutItem[]) {
  let best = layout(items, 0)
  for (let deg = 5; deg < 360; deg += 5) {
    const next = layout(items, (deg * Math.PI) / 180)
    if (next.cost < best.cost) best = next
  }
  return best
}

export function CalloutDonut({ items, total, totalLabel, selected, onSelect }: Props) {
  const [hover, setHover] = useState<string | null>(null)
  const active = hover ?? selected

  const { slices, labels } = useMemo(() => bestLayout(items), [items])

  const pie = (cx: number, cy: number) => (
    <>
      {slices.map(({ item, from, to }) => (
        <path
          key={item.key}
          d={slicePath(cx, cy, item.key === active ? R + 8 : R, from, to)}
          fill={`var(--tone-${item.tone})`}
          className={cn('donut-slice', hover && item.key !== hover && 'donut-dim')}
          onMouseEnter={() => setHover(item.key)}
          onMouseLeave={() => setHover(null)}
          onClick={() => onSelect(item.key)}
        />
      ))}
      <text x={cx} y={cy + 4} textAnchor="middle" className="donut-total">{total}</text>
      <text x={cx} y={cy + 30} textAnchor="middle" className="donut-total-label">{totalLabel}</text>
    </>
  )

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="hidden w-full lg:block" role="group" aria-label={totalLabel}>
        {pie(W / 2, H / 2)}
        {labels.map(({ item, mid, right, y }) => {
          const [x1, y1] = at(W / 2, H / 2, R + 3, mid)
          const [x2, y2] = at(W / 2, H / 2, R + 18, mid)
          const lx = W / 2 + (right ? LABEL_X : -LABEL_X)
          const elbow = right ? Math.max(x2, lx - 24) : Math.min(x2, lx + 24)
          const tx = lx + (right ? 8 : -8)
          return (
            <g
              key={item.key}
              role="button"
              tabIndex={0}
              aria-pressed={item.key === selected}
              aria-label={`${item.label} ${item.valueText}`}
              className={cn('donut-callout', item.key === active && 'donut-callout-on', hover && item.key !== hover && 'donut-dim')}
              onMouseEnter={() => setHover(item.key)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onSelect(item.key)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(item.key) } }}
            >
              <rect x={right ? lx : 0} y={y - PITCH / 2} width={W / 2 - LABEL_X} height={PITCH} fill="transparent" />
              <polyline points={`${x1},${y1} ${x2},${y2} ${elbow},${y} ${lx},${y}`} fill="none" stroke={`var(--tone-${item.tone})`} strokeWidth={2} />
              <circle cx={lx} cy={y} r={4} fill={`var(--tone-${item.tone})`} />
              <text x={tx} y={y - 3} textAnchor={right ? 'start' : 'end'} className="donut-name">{item.label}</text>
              <text x={tx} y={y + 16} textAnchor={right ? 'start' : 'end'} className="donut-value">{item.valueText}</text>
            </g>
          )
        })}
      </svg>

      <div className="space-y-4 lg:hidden">
        <svg viewBox="0 0 340 340" className="mx-auto w-full max-w-xs" aria-hidden>{pie(170, 170)}</svg>
        <div>
          {items.map((item) => (
            <button key={item.key} type="button" data-tone={item.tone} aria-pressed={item.key === selected}
              onClick={() => onSelect(item.key)} className="press-flat donut-row">
              <span className="tone-dot size-3.5 shrink-0 rounded" />
              <span className="min-w-0 flex-1">{item.label}</span>
              <span className="num shrink-0 text-gray-600 dark:text-muted-foreground">{item.valueText}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
