'use client'

// lib/push/client.ts — browser side of Web Push (port of aoocommerce lib/push/client.ts, no native app).
// State machine for the toggle under the bell + auto re-subscribe when the browser dropped the subscription.
import { authFetch } from '@/lib/auth-fetch'

export type PushState =
  | 'unsupported'       // browser has no push
  | 'ios-needs-install' // iPhone/iPad: push works only after "Add to Home Screen" (iOS 16.4+)
  | 'denied'            // permission blocked — must be re-allowed in browser settings
  | 'subscribed'
  | 'unsubscribed'

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
}

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false
  // iPadOS reports itself as Mac — tell it apart by touch
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  } catch (err) {
    console.error('[push] SW register failed', err)
    return null
  }
}

// subscribe() on a registration with no active worker throws — wait for activation
async function waitForActive(reg: ServiceWorkerRegistration, ms = 10_000): Promise<void> {
  if (reg.active) return
  const w = reg.installing || reg.waiting
  if (!w) return
  await new Promise<void>((resolve) => {
    const done = () => { clearTimeout(t); w.removeEventListener('statechange', on); resolve() }
    const on = () => { if (w.state === 'activated' || w.state === 'redundant') done() }
    const t = setTimeout(done, ms)
    w.addEventListener('statechange', on)
  })
}

export async function getPushState(): Promise<PushState> {
  if (typeof window === 'undefined') return 'unsupported'
  if (isIos() && !isStandalone()) return 'ios-needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  try {
    const reg = await navigator.serviceWorker.getRegistration('/')
    const sub = reg ? await reg.pushManager.getSubscription() : null
    return sub ? 'subscribed' : 'unsubscribed'
  } catch {
    return 'unsubscribed'
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = window.atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

const OPT_OUT = 'push-opt-out'
function setOptedOut(v: boolean) { try { v ? localStorage.setItem(OPT_OUT, '1') : localStorage.removeItem(OPT_OUT) } catch { /* private mode */ } }
function optedOut() { try { return localStorage.getItem(OPT_OUT) === '1' } catch { return false } }

/** Ask permission (must come from a tap) + subscribe + save on the server. */
export async function enablePush(): Promise<PushState> {
  setOptedOut(false)
  const state = await getPushState()
  if (state === 'unsupported' || state === 'ios-needs-install' || state === 'denied') return state

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'unsubscribed'

  const reg = await registerServiceWorker()
  if (!reg) return 'unsupported'
  await waitForActive(reg)

  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  if (!key) { console.error('[push] NEXT_PUBLIC_VAPID_PUBLIC_KEY is not set'); return 'unsupported' }

  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) as BufferSource })
  const json = sub.toJSON()
  const res = await authFetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
  })
  if (!res.ok) {
    const msg = await res.json().then((j) => j?.error).catch(() => null)
    await sub.unsubscribe().catch(() => {})
    throw new Error(msg || `บันทึกอุปกรณ์ไม่สำเร็จ (${res.status})`)
  }
  return 'subscribed'
}

export async function disablePush(): Promise<PushState> {
  setOptedOut(true)
  try {
    const reg = await navigator.serviceWorker.getRegistration('/')
    const sub = reg ? await reg.pushManager.getSubscription() : null
    if (sub) {
      await authFetch('/api/push/subscribe', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {})
      await sub.unsubscribe()
    }
  } catch (err) {
    console.error('[push] disable failed', err)
  }
  return 'unsubscribed'
}

/**
 * On app open: register the SW, and if this device already allowed notifications re-subscribe silently
 * (iOS/Chrome drop subscriptions on OS update / storage clear while permission stays 'granted').
 * Never prompts, never throws.
 */
export async function ensurePushSubscription(): Promise<void> {
  try {
    await registerServiceWorker()
    if (optedOut() || !('Notification' in window) || Notification.permission !== 'granted') return
    const state = await getPushState()
    if (state === 'unsubscribed' || state === 'subscribed') await enablePush()
  } catch (err) {
    console.warn('[push] auto re-subscribe failed', err)
  }
}

/**
 * Set the number on the installed app's icon (iOS 16.4+ home-screen app, desktop Chrome/Edge).
 * Called by the bell whenever unread chat + unread bell changes, so reading clears it.
 * Silent no-op where unsupported.
 */
export async function syncAppBadge(count: number): Promise<void> {
  const n = Math.max(0, Math.round(count || 0))
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  try {
    if (n > 0 && typeof nav.setAppBadge === 'function') await nav.setAppBadge(n)
    else if (n === 0 && typeof nav.clearAppBadge === 'function') await nav.clearAppBadge()
  } catch { /* not installed / not allowed */ }
}
