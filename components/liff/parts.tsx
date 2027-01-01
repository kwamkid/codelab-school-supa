'use client'

// Small building blocks of the parent app: titled section, date block, task row, one-choice list,
// LINE button, red band with CodeLab Man. Look = `.liff-*`, `.date-block*`, `.man-band*`, `.line-btn` in globals.css.

import type { ReactNode } from 'react'
import { ChevronRight, Loader2, MessageCircle, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { monthShort, weekdayShort } from '@/lib/format'
import { tr } from '@/lib/i18n/parent'

export type LiffTone = 'blue' | 'orange' | 'aqua' | 'yellow' | 'magenta' | 'green' | 'violet' | 'red' | 'slate'
export type ManPose = 'hello' | 'cheer' | 'thumbsup'
export const manSrc = (pose: ManPose) => `/brand/man/${pose}.svg`

export function LiffSection({ title, action, children }: { title?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="liff-section">
      {title && <div className="liff-section-head"><h2 className="liff-section-title">{title}</h2>{action}</div>}
      {children}
    </section>
  )
}

export function LiffMore({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="liff-more">{children}</button>
}

/** 'YYYY-MM-DD' as a coloured block. `top="month"` = month over the day (coming lessons), else the weekday */
export function DateBlock({ date, top = 'weekday', tone = 'blue' }: { date: string; top?: 'weekday' | 'month'; tone?: LiffTone }) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  const wd = weekdayShort(new Date(Date.UTC(y, m - 1, d)).getUTCDay())
  return (
    <span className="date-block" data-tone={tone}>
      <span className="date-block-top">{top === 'month' ? monthShort(m - 1) : wd}</span>
      <span className="date-block-day">{d}</span>
    </span>
  )
}

/** One thing to do / one link: icon tile, title, small text, chevron. Put rows inside `.soft-card`. */
export function LiffRow({ icon: Icon, image, tone = 'slate', title, text, end, busy, onClick }: {
  icon?: LucideIcon; /** app icon instead of a drawn one */ image?: string; tone?: LiffTone; title: ReactNode; text?: ReactNode; end?: ReactNode; /** tapped, its page is on the way */ busy?: boolean; onClick?: () => void
}) {
  const body = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image ? <img src={image} alt="" className="app-icon" /> : Icon && <span className="tone-icon" data-tone={tone}><Icon /></span>}
      <span className="ml-1 min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {text && <span className="block text-muted-foreground">{text}</span>}
      </span>
      {end}
      {onClick && (busy ? <Loader2 className="soft-row-chevron animate-spin" aria-label={tr('กำลังเปิด')} /> : <ChevronRight className="soft-row-chevron" />)}
    </>
  )
  return onClick
    ? <button type="button" onClick={onClick} className="soft-row press-flat">{body}</button>
    : <div className="soft-row">{body}</div>
}

export function LiffOptions<T extends string>({ label, options, value, onChange, disabled }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; disabled?: boolean
}) {
  return (
    <div className="space-y-2">
      <p className="font-semibold">{label}</p>
      <div role="radiogroup" aria-label={label} className="liff-options">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} disabled={disabled} onClick={() => onChange(o.value)} className="liff-option press-flat">
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function LineButton({ children, onClick, className }: { children: ReactNode; onClick: () => void; className?: string }) {
  return <button type="button" onClick={onClick} className={cn('line-btn', className)}><MessageCircle />{children}</button>
}

export function ManBand({ pose, small, big, children }: { pose: ManPose; small?: ReactNode; big: ReactNode; children?: ReactNode }) {
  return (
    <div className="man-band">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={manSrc(pose)} alt="" className="man-band-img" />
      <div className="relative min-w-0">
        {small && <p>{small}</p>}
        <p className="text-xl font-bold leading-snug">{big}</p>
        {children}
      </div>
    </div>
  )
}
