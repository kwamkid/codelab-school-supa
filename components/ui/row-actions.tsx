'use client'

/**
 * Row action icons for every list table (owner 9 Dec 2026: same icons, same spacing, every page).
 *
 *   <RowActions>
 *     <RowAction kind="view" onClick={() => open(row)} />
 *     <RowAction kind="edit" href={`/parents/${row.id}`} />
 *     <RowAction kind="delete" confirm={{ title: 'ลบผู้ปกครองนี้?', description: '…' }} onClick={() => remove(row)} />
 *   </RowActions>
 *
 * Kinds (one meaning each — never reuse an icon for something else):
 *   view = Eye "ดูรายละเอียด" · edit = Pencil "แก้ไข" · delete = Trash2 "ลบ" (red, data goes away)
 *   cancel = Ban "ยกเลิก" (amber, the record stays with status cancelled/inactive — never an X)
 *   anything else → `icon` + `label` (+ `tone`).
 * More than ~4 actions → put the rest in <RowActionMenu> (… icon → DropdownMenuContent children).
 */

import * as React from 'react'
import Link from 'next/link'
import { Ban, Eye, MoreHorizontal, Pencil, Trash2, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { useConfirm, type ConfirmOptions } from '@/components/ui/confirm-dialog'
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n/core'

export type RowActionTone = 'default' | 'danger' | 'warning' | 'success' | 'primary'

export const ROW_ACTION_KINDS = {
  view: { icon: Eye, label: 'ดูรายละเอียด', tone: 'default' },
  edit: { icon: Pencil, label: 'แก้ไข', tone: 'default' },
  delete: { icon: Trash2, label: 'ลบ', tone: 'danger' },
  cancel: { icon: Ban, label: 'ยกเลิก', tone: 'warning' },
} as const satisfies Record<string, { icon: LucideIcon; label: string; tone: RowActionTone }>

export type RowActionKind = keyof typeof ROW_ACTION_KINDS

const TONE_CLASS: Record<RowActionTone, string> = {
  default: 'text-gray-600 hover:text-gray-900 hover:bg-gray-100',
  danger: 'text-red-500 hover:text-red-600 hover:bg-red-50',
  warning: 'text-amber-600 hover:text-amber-700 hover:bg-amber-50',
  success: 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50',
  primary: 'text-primary hover:text-primary hover:bg-primary/10',
}

const ICON_BTN = 'size-9 p-0 [&_svg]:size-[18px]'

export function RowActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('flex items-center justify-end gap-0.5', className)}>{children}</div>
}

export interface RowActionProps {
  kind?: RowActionKind
  icon?: LucideIcon
  label?: string
  tone?: RowActionTone
  href?: string
  onClick?: () => void | Promise<void>
  /** ask first (delete/cancel) — string = title, or full ConfirmOptions */
  confirm?: string | ConfirmOptions
  disabled?: boolean
  className?: string
}

export function RowAction({ kind, icon, label, tone, href, onClick, confirm, disabled, className }: RowActionProps) {
  const ask = useConfirm()
  const preset = kind ? ROW_ACTION_KINDS[kind] : undefined
  const Icon = icon ?? preset?.icon ?? MoreHorizontal
  const text = label ?? (preset ? tr(preset.label) : '')
  const t: RowActionTone = tone ?? preset?.tone ?? 'default'
  const cls = cn(ICON_BTN, TONE_CLASS[t], className)

  const handle = async () => {
    if (confirm) {
      const opts: ConfirmOptions = typeof confirm === 'string' ? { title: confirm } : confirm
      const ok = await ask({ destructive: t === 'danger', confirmText: text || undefined, ...opts })
      if (!ok) return
    }
    await onClick?.()
  }

  return (
    <Tooltip label={text} box="inline-flex">
      {href && !disabled ? (
        <Button asChild variant="ghost" size="icon" className={cls} aria-label={text}>
          <Link href={href}><Icon /></Link>
        </Button>
      ) : (
        <Button variant="ghost" size="icon" className={cls} aria-label={text} disabled={disabled} onClick={handle}>
          <Icon />
        </Button>
      )}
    </Tooltip>
  )
}

/** "…" icon for the rest of the actions; children = <DropdownMenuContent align="end">…</DropdownMenuContent> */
export function RowActionMenu({ children, label = 'เพิ่มเติม' }: { children: React.ReactNode; label?: string }) {
  return (
    <DropdownMenu>
      <Tooltip label={label} box="inline-flex">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className={cn(ICON_BTN, TONE_CLASS.default)} aria-label={label}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      {children}
    </DropdownMenu>
  )
}
