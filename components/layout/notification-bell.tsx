'use client'

// components/layout/notification-bell.tsx — bell in the admin top bar (one component, mounted once in the layout).
//  • list = unread rows of `notifications` for this login (new online trial bookings, …) — written by
//    lib/server/staff-notify.ts; polled every minute + when the tab comes back
//  • "แจ้งเตือนบนเครื่องนี้" switch = Web Push for this device (lib/push/client.ts); iPhone shows how to install first
//  • on mount: register the service worker + silently re-subscribe a device that already allowed notifications

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck, GraduationCap, Send, Smartphone } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip } from '@/components/ui/tooltip'
import { getUnreadNotifications, markNotificationAsRead } from '@/lib/services/notifications'
import { disablePush, enablePush, ensurePushSubscription, getPushState, syncAppBadge, type PushState } from '@/lib/push/client'
import { authFetch } from '@/lib/auth-fetch'
import { countBadgeChats } from '@/lib/push/badge'
import { getClient } from '@/lib/supabase/client'
import { thaiDateTimeLabel } from '@/lib/format'

interface Item { id: string; type: string; title: string; body: string; actionUrl?: string; sentAt?: any }

const PUSH_HINT: Record<PushState, string> = {
  'unsupported': 'เบราว์เซอร์นี้รับแจ้งเตือนไม่ได้',
  'ios-needs-install': 'iPhone/iPad: กดปุ่มแชร์ใน Safari → "เพิ่มไปยังหน้าจอโฮม" แล้วเปิดจากไอคอน CodeLab ก่อน',
  'denied': 'เครื่องนี้บล็อกการแจ้งเตือนไว้ — เปิดในการตั้งค่าเบราว์เซอร์',
  'subscribed': 'แชทใหม่และคนจองทดลองเรียนจะเด้งที่เครื่องนี้',
  'unsubscribed': 'เปิดเพื่อให้แชทใหม่และคนจองทดลองเรียนเด้งที่เครื่องนี้',
}

export function NotificationBell({ authUserId, chatUnread = 0 }: { authUserId: string; chatUnread?: number }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [push, setPush] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const guard = useRef(false)

  const load = useCallback(async () => {
    try { setItems(await getUnreadNotifications(authUserId)) } catch { /* bell is best-effort */ }
  }, [authUserId])

  useEffect(() => {
    load()
    const t = setInterval(load, 60_000)
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible) }
  }, [load])

  // app-icon number (lib/push/badge.ts — same number the server sends with each push).
  // chatUnread (sidebar total) only tells us "chat changed" → re-count waiting rooms.
  const [badgeChats, setBadgeChats] = useState<number | null>(null)
  useEffect(() => {
    countBadgeChats(getClient()).then(setBadgeChats).catch(() => {})
  }, [chatUnread])
  useEffect(() => {
    if (badgeChats !== null) syncAppBadge(badgeChats + items.length)
  }, [badgeChats, items.length])

  useEffect(() => {
    ensurePushSubscription().finally(() => getPushState().then(setPush))
  }, [])

  const openItem = async (n: Item) => {
    setOpen(false)
    setItems((prev) => prev.filter((x) => x.id !== n.id))
    if (n.actionUrl) router.push(n.actionUrl)
    markNotificationAsRead(authUserId, n.id).catch(() => {})
  }

  const readAll = () => {
    const ids = items.map((n) => n.id)
    setItems([])
    ids.forEach((id) => markNotificationAsRead(authUserId, id).catch(() => {}))
  }

  const togglePush = async (on: boolean) => {
    if (guard.current) return
    guard.current = true
    setBusy(true)
    try {
      const next = on ? await enablePush() : await disablePush()
      setPush(next)
      if (on && next === 'subscribed') {
        await authFetch('/api/push/test', { method: 'POST' })
        toast.success('เปิดแจ้งเตือนแล้ว — ส่งข้อความทดสอบไปที่เครื่องนี้')
      } else if (on && next !== 'subscribed') {
        toast.error(PUSH_HINT[next])
      }
    } catch (e: any) {
      toast.error(e?.message || 'เปิดแจ้งเตือนไม่สำเร็จ')
    } finally {
      guard.current = false
      setBusy(false)
    }
  }

  // "ส่งทดสอบ" — same as aoocommerce PushNotificationToggle: fire one push to this login's devices
  const sendTest = async () => {
    if (testing) return
    setTesting(true)
    try {
      const res = await authFetch('/api/push/test', { method: 'POST' })
      if (!res.ok) throw new Error()
      toast.success('ส่งแล้ว — ถ้าไม่ขึ้นภายในไม่กี่วินาที ลองปิดแล้วเปิดแจ้งเตือนใหม่')
    } catch {
      toast.error('ส่งทดสอบไม่สำเร็จ')
    } finally {
      setTesting(false)
    }
  }

  const canToggle = push === 'subscribed' || push === 'unsubscribed'

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) load() }}>
      <Tooltip label="การแจ้งเตือน">
        <PopoverTrigger asChild>
          <Button variant="bare" size="icon" className="relative w-8 hover:text-foreground" aria-label="การแจ้งเตือน">
            <Bell className="h-5 w-5" />
            {items.length > 0 && (
              <span className="absolute top-0.5 -right-1 min-w-5 h-5 px-1 bg-primary text-primary-foreground text-sm leading-5 rounded-full text-center num">
                {items.length > 99 ? '99+' : items.length}
              </span>
            )}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="w-[min(380px,calc(100vw-1rem))] p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <p className="text-base font-semibold">การแจ้งเตือน</p>
          {items.length > 0 && (
            <Button variant="ghost" size="sm" onClick={readAll}>
              <CheckCheck className="w-4 h-4" /> อ่านทั้งหมด
            </Button>
          )}
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {items.length === 0 ? (
            <p className="p-6 text-base text-muted-foreground text-center">ไม่มีการแจ้งเตือนใหม่</p>
          ) : items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => openItem(n)}
              className="press-flat w-full text-left flex gap-3 px-4 py-3 border-b border-border hover:bg-muted"
            >
              <GraduationCap className="w-5 h-5 mt-0.5 shrink-0 text-orange-600" />
              <span className="min-w-0">
                <span className="block text-base font-medium">{n.title}</span>
                <span className="block text-sm text-muted-foreground truncate">{n.body}</span>
                {n.sentAt && <span className="block text-sm text-muted-foreground/80 mt-0.5">{thaiDateTimeLabel(toIso(n.sentAt))}</span>}
              </span>
            </button>
          ))}
        </div>

        {push && (
          <div className="flex items-start gap-3 px-4 py-3 bg-muted/40">
            <Smartphone className="w-5 h-5 mt-0.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-base font-medium">แจ้งเตือนบนเครื่องนี้</p>
              <p className="text-sm text-muted-foreground">{PUSH_HINT[push]}</p>
              {push === 'subscribed' && (
                <Button variant="outline" size="sm" className="mt-2" disabled={testing} onClick={sendTest}>
                  <Send className="w-4 h-4 mr-1.5" />
                  {testing ? 'กำลังส่ง…' : 'ส่งทดสอบ'}
                </Button>
              )}
            </div>
            {canToggle && (
              <Switch checked={push === 'subscribed'} disabled={busy} onCheckedChange={togglePush} aria-label="แจ้งเตือนบนเครื่องนี้" />
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

function toIso(v: any): string {
  if (!v) return ''
  if (typeof v === 'string') return v
  if (v instanceof Date) return v.toISOString()
  return String(v)
}
