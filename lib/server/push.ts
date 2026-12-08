// lib/server/push.ts — Web Push sender (server only). Port of aoocommerce lib/push/send.ts
// (blueprint: aoo-techstack/pwa-push/PWA-PUSH.md).
//  • never throws (called from webhooks) · dead endpoints (404/410) are deleted
//  • tag per conversation/booking → a newer notification replaces the older one (no spam)
//  • no VAPID env → silently does nothing
import webpush from 'web-push'
import { createServiceClient } from '@/lib/supabase/server'
import { countBadgeChats } from '@/lib/push/badge'

export interface PushPayload {
  title: string
  body: string
  /** path to open on tap, e.g. /chat?c=<id> */
  url?: string
  /** same tag replaces the previous notification */
  tag?: string
  /** number on the app icon — filled per admin by sendPushToAdmins (iOS/Android never count for a PWA) */
  badge?: number
}

/**
 * App-icon number per admin (definition: lib/push/badge.ts) — sent with every push so the
 * service worker sets the exact number (aoocommerce pattern — never "+1" on the device).
 */
async function badgeCounts(supabase: any, adminIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  try {
    const [chat, { data: admins }] = await Promise.all([
      countBadgeChats(supabase),
      supabase.from('admin_users').select('id, auth_user_id').in('id', adminIds),
    ])
    const authIds = (admins || []).map((a: any) => a.auth_user_id).filter(Boolean)
    const bell = new Map<string, number>()
    if (authIds.length) {
      const { data: rows } = await supabase
        .from('notifications').select('user_id').eq('is_read', false).in('user_id', authIds).limit(5000)
      for (const r of rows || []) bell.set(r.user_id, (bell.get(r.user_id) || 0) + 1)
    }
    for (const a of admins || []) out.set(a.id, chat + (bell.get(a.auth_user_id) || 0))
  } catch (e) {
    console.error('[push] badge count failed', e)
  }
  return out
}

let vapidReady = false
function ensureVapid(): boolean {
  if (vapidReady) return true
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  if (!pub || !priv) return false
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://app.codelabthailand.com', pub, priv)
  vapidReady = true
  return true
}

/** Send to every device of these admin_users ids. Fire-safe. */
export async function sendPushToAdmins(adminIds: string[], payload: PushPayload): Promise<void> {
  try {
    if (!adminIds.length || !ensureVapid()) return
    const supabase = createServiceClient() as any
    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('id, admin_user_id, endpoint, p256dh, auth')
      .in('admin_user_id', adminIds)
    if (!subs?.length) return
    const badges = await badgeCounts(supabase, adminIds)
    const dead: string[] = []
    await Promise.all(subs.map(async (s: any) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ ...payload, badge: badges.get(s.admin_user_id) }),
          { TTL: 60 * 60 * 12, urgency: 'high' },
        )
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.id)
        else console.error('[push] send failed', e?.statusCode, e?.body || e?.message)
      }
    }))
    if (dead.length) await supabase.from('push_subscriptions').delete().in('id', dead)
  } catch (e) {
    console.error('[push] sendPushToAdmins error', e)
  }
}
