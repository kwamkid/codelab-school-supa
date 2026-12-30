'use client'

// Trial contact history (ประวัติการติดต่อ) — one entry per call/note, newest
// first, from /api/admin/trial/contact-logs. The booking's own contact_note
// (what the parent wrote when booking / the old single note) is shown as the
// oldest entry. Used by the trial list (icon + popover) and the detail page.

import { useCallback, useEffect, useRef, useState } from 'react'
import { authFetch } from '@/lib/auth-fetch'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip } from '@/components/ui/tooltip'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useRefreshTick } from '@/hooks/usePageRefresh'
import { thaiDateTimeLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Loader2, MessageSquareText, Send } from 'lucide-react'
import { toast } from 'sonner'

interface ContactLog {
  id: string
  note: string
  created_by_name: string | null
  created_at: string
}

/** Filler the old walk-in form wrote when the admin typed nothing (71 rows) —
 *  not a real note; the source badge already says Walk-in. */
const FILLER_NOTES = new Set(['Walk-in - ติดต่อโดยตรง'])

/** The booking's own note, or null when empty / auto filler. */
export function realContactNote(note: string | null | undefined): string | null {
  const t = note?.trim()
  return t && !FILLER_NOTES.has(t) ? t : null
}

type LogBooking = { id: string; contactNote?: string | null; createdAt?: unknown; contactedAt?: unknown }

export type ContactSummary = Record<string, { count: number; lastAt: string }>

/** Per-booking log counts for the list page (one request). */
export function useTrialContactSummary() {
  const [summary, setSummary] = useState<ContactSummary>({})
  const reload = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/trial/contact-logs')
      if (res.ok) setSummary((await res.json()).summary || {})
    } catch { /* icons just show no count */ }
  }, [])
  useEffect(() => { reload() }, [reload])
  return { summary, reload }
}

/** Booking createdAt arrives as Date or string — ISO for the date label, null if unusable. */
function isoOf(v: unknown): string | null {
  if (!v) return null
  const d = v instanceof Date ? v : new Date(String(v))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** History list + "add note" box. */
export function ContactLogPanel({ booking, onAdded, autoFocus }: {
  booking: LogBooking
  onAdded?: () => void
  autoFocus?: boolean
}) {
  const [logs, setLogs] = useState<ContactLog[] | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const refreshTick = useRefreshTick()

  useEffect(() => {
    let active = true
    authFetch(`/api/admin/trial/contact-logs?bookingId=${booking.id}`)
      .then((r) => r.json())
      .then((j) => { if (active) setLogs(j.logs || []) })
      .catch(() => { if (active) setLogs([]) })
    return () => { active = false }
  }, [booking.id, refreshTick])

  const add = async () => {
    const text = note.trim()
    if (!text || busy.current) return
    busy.current = true
    setSaving(true)
    try {
      const res = await authFetch('/api/admin/trial/contact-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId: booking.id, note: text }),
      })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error)
      setLogs((l) => [j.log, ...(l || [])])
      setNote('')
      onAdded?.()
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : 'บันทึกไม่สำเร็จ')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const original = realContactNote(booking.contactNote)
  // the old single note was written when the admin pressed "ติดต่อ" (contacted_at);
  // never contacted = it is the parent's booking message (created_at)
  const originalAt = isoOf(booking.contactedAt) ?? isoOf(booking.createdAt)

  return (
    <div className="space-y-3">
      {/* send button sits inside the box, bottom-right (chat-composer style) */}
      <div className="relative">
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="คุยอะไรไป · นัดโทรกลับเมื่อไหร่…"
          rows={2}
          className="pr-14"
          autoFocus={autoFocus}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add() }}
        />
        <div className="absolute bottom-2 right-2">
          <Tooltip label={'บันทึก\n⌘/Ctrl + Enter'} box="inline-flex">
            <Button size="icon" aria-label="บันทึก" className="size-9" onClick={add} disabled={!note.trim() || saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </Tooltip>
        </div>
      </div>

      {logs === null ? (
        <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (
        <ol className="space-y-3">
          {logs.map((l) => (
            <li key={l.id} className="border-l-2 border-orange-300 pl-3 max-lg:border-l-0 max-lg:pl-0">
              <div className="text-sm text-muted-foreground">
                {thaiDateTimeLabel(l.created_at)}{l.created_by_name ? ` · ${l.created_by_name}` : ''}
              </div>
              <div className="whitespace-pre-wrap break-words">{l.note}</div>
            </li>
          ))}
          {original && (
            <li className="border-l-2 border-gray-200 pl-3 max-lg:border-l-0 max-lg:pl-0">
              <div className="text-sm text-muted-foreground">
                {originalAt ? `${thaiDateTimeLabel(originalAt)} · ` : ''}ข้อความตอนจอง / บันทึกเดิม
              </div>
              <div className="whitespace-pre-wrap break-words text-gray-700">{original}</div>
            </li>
          )}
          {logs.length === 0 && !original && (
            <li className="text-muted-foreground">ยังไม่มีบันทึกการติดต่อ</li>
          )}
        </ol>
      )}
    </div>
  )
}

/** List-row icon: count badge, opens the panel in a popover (`sheet` = in a dialog, for phone cards). */
export function ContactLogButton({ booking, count, onAdded, sheet }: {
  booking: LogBooking
  count: number
  onAdded?: () => void
  sheet?: boolean
}) {
  const [open, setOpen] = useState(false)
  const total = count + (realContactNote(booking.contactNote) ? 1 : 0)
  if (sheet) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={total ? `ประวัติการติดต่อ ${total} รายการ` : 'บันทึกการติดต่อ'}
          className="tone-btn trial-log-btn m-pressable"
          data-tone={total ? 'blue' : 'slate'}
        >
          <MessageSquareText />{total > 0 && <span className="num">{total}</span>}
        </button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>ประวัติการติดต่อ</DialogTitle></DialogHeader>
            {open && <ContactLogPanel booking={booking} onAdded={onAdded} />}
          </DialogContent>
        </Dialog>
      </>
    )
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip label={total ? `ประวัติการติดต่อ (${total})` : 'บันทึกการติดต่อ'}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label="ประวัติการติดต่อ"
            className={cn('relative size-10', total ? 'text-blue-600' : 'text-gray-400')}
          >
            <MessageSquareText className="h-5 w-5" />
            {total > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-blue-600 text-white text-[11px] leading-5 font-semibold num">
                {total}
              </span>
            )}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent
        align="end"
        collisionPadding={16}
        className="w-[380px] max-w-[calc(100vw-1rem)] max-h-[min(70vh,var(--radix-popover-content-available-height))] overflow-y-auto"
      >
        <div className="font-semibold mb-2">ประวัติการติดต่อ</div>
        {open && <ContactLogPanel booking={booking} onAdded={onAdded} autoFocus />}
      </PopoverContent>
    </Popover>
  )
}
