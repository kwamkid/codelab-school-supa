import { createClient as createSupabaseClient, navigatorLock } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Database } from '@/types/supabase'

const LOCK_WAIT_MS = 10_000

/**
 * All tabs share one auth lock. By default a waiting tab waits forever, so a single stuck or
 * frozen tab leaves every other tab on the loading screen. Wait 10s, then take the lock over.
 */
async function authLock<R>(name: string, acquireTimeout: number, fn: () => Promise<R>): Promise<R> {
  if (typeof navigator === 'undefined' || !navigator.locks) return fn()
  // 0 = background refresh tick (skip when busy), > 0 = the caller handles its own timeout
  if (acquireTimeout >= 0) return navigatorLock(name, acquireTimeout, fn)

  const waiting = new AbortController()
  const timer = setTimeout(() => waiting.abort(), LOCK_WAIT_MS)
  let acquired = false
  try {
    return await navigator.locks.request(name, { signal: waiting.signal }, () => {
      acquired = true
      clearTimeout(timer)
      return fn()
    })
  } catch (error) {
    if (acquired || !waiting.signal.aborted) throw error
    console.warn('[auth] another tab held the login lock too long, taking it over')
    return await navigator.locks.request(name, { steal: true }, () => fn())
  } finally {
    clearTimeout(timer)
  }
}

// Singleton client for browser - declared at module level
let browserClient: SupabaseClient<Database> | null = null

export function createClient() {
  if (browserClient) {
    return browserClient;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables');
  }

  browserClient = createSupabaseClient<Database>(
    supabaseUrl,
    supabaseAnonKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storage: typeof window !== 'undefined' ? window.localStorage : undefined,
        storageKey: 'sb-auth-token',
        detectSessionInUrl: true,
        flowType: 'pkce',
        lock: authLock,
      },
      global: {
        headers: {
          'x-client-info': 'supabase-js-web'
        }
      },
      db: {
        schema: 'public'
      },
      realtime: {
        params: {
          eventsPerSecond: 10
        }
      }
    }
  );

  return browserClient;
}

export function getClient() {
  if (typeof window === 'undefined') {
    throw new Error('getClient() should only be called in browser')
  }

  return createClient();
}
