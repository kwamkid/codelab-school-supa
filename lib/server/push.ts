// lib/server/push.ts — Web Push sender (server only). Port of aoocommerce lib/push/send.ts
// (blueprint: aoo-techstack/pwa-push/PWA-PUSH.md).
//  • never throws (called from webhooks) · dead endpoints (404/410) are deleted
//  • tag per conversation/booking → a newer notification replaces the older one (no spam)
//  • no VAPID env → silently does nothing
import webpush from 'web-push'
import { createServiceClient } from '@/lib/supabase/server'

export interface PushPayload {
  title: string
  body: string
  /** path to open on tap, e.g. /chat?c=<id> */
  url?: string
  /** same tag replaces the previous notification */
  tag?: string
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
      .select('id, endpoint, p256dh, auth')
      .in('admin_user_id', adminIds)
    if (!subs?.length) return
    const body = JSON.stringify(payload)
    const dead: string[] = []
    await Promise.all(subs.map(async (s: any) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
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
