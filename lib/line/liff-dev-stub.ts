// Dev-only stand-in for the LINE LIFF SDK so the parent portal can be opened on localhost
// without LINE login (owner 2026-12-26: "test every parent page locally").
//
// Active ONLY when all hold: a development build, the page is on localhost / 127.0.0.1, and
// NEXT_PUBLIC_DEV_LIFF_USER_ID (a parent's LINE user id, set in .env.local) is present.
// Production builds never take this path (NODE_ENV is inlined as 'production').
// Server routes accept the body's lineUserId when there is no ID token (resolveLiffUser fallback),
// so pages load that parent's real data. getIDToken() returns null on purpose.
import type { Liff } from '@line/liff'

export function devLiffUserId(): string | null {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return null
  if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) return null
  return process.env.NEXT_PUBLIC_DEV_LIFF_USER_ID || null
}

export function createDevLiff(userId: string): Liff {
  const known: Record<string, any> = {
    ready: Promise.resolve(),
    id: 'dev',
    init: async () => {},
    isInClient: () => false,
    isLoggedIn: () => true,
    login: () => {},
    logout: () => {},
    getOS: () => 'web',
    getLanguage: () => 'th',
    getVersion: () => 'dev',
    getLineVersion: () => null,
    getContext: () => null,
    getIDToken: () => null,
    getDecodedIDToken: () => null,
    getAccessToken: () => null,
    getProfile: async () => ({ userId, displayName: '', pictureUrl: undefined }),
    getFriendship: async () => ({ friendFlag: true }),
    isApiAvailable: () => false,
    openWindow: ({ url }: { url: string }) => window.open(url, '_blank'),
    closeWindow: () => {},
    sendMessages: async () => {},
    shareTargetPicker: async () => null,
    permanentLink: { createUrl: () => window.location.href, createUrlBy: async (u: string) => u },
  }
  // anything else a page calls → harmless no-op (logged so it is visible while testing)
  return new Proxy(known, {
    get: (t, k: string | symbol) => {
      if (k in t) return t[k as string]
      // `then` must stay undefined: an async function returning this object would treat it as a promise
      if (typeof k === 'symbol' || k === 'then' || k === 'toJSON') return undefined
      return (...args: any[]) => { console.info('[dev LIFF] no-op', k, args) }
    },
  }) as unknown as Liff
}
