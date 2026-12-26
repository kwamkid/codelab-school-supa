// This file is for client-side LIFF operations only
import type { Liff } from '@line/liff'

let liffInstance: Liff | null = null
let liffId: string | null = null
let isInitializing = false

// Get LIFF ID
async function getLiffId(): Promise<string> {
  if (liffId) return liffId
  
  // env-or-fallback รวมไว้ที่ lib/line/liff-id.ts (ลิงก์เชิญผู้รับ noti ก็ใช้ตัวเดียวกัน)
  const { PARENT_LIFF_ID } = await import('./liff-id')
  liffId = PARENT_LIFF_ID
  return liffId
}

// `overrideLiffId` lets a page init as a DIFFERENT LIFF app than the parent
// portal (e.g. the /team portal has its own LIFF app whose endpoint is /team).
// One page load only ever uses one LIFF app; if init already happened, the
// existing instance is returned regardless of the override.
export async function initializeLiff(
  overrideLiffId?: string,
  opts?: {
    /** liff.init's auto-login outside LINE. Default true (portal). The /team
        pages pass false: their external-browser auth is the cookie web-login,
        and LIFF's auto-login returns users to the ENDPOINT ROOT, stranding
        them off their team page. */
    withLoginOnExternalBrowser?: boolean
  }
): Promise<Liff> {
  console.log('[LIFF] initializeLiff called')
  // localhost + dev build + NEXT_PUBLIC_DEV_LIFF_USER_ID → fake LIFF, no LINE login (lib/line/liff-dev-stub.ts)
  const { devLiffUserId, createDevLiff } = await import('./liff-dev-stub')
  const devUser = devLiffUserId()
  if (devUser) {
    if (!liffInstance) liffInstance = createDevLiff(devUser)
    return liffInstance
  }
  
  // Prevent multiple simultaneous initialization
  if (isInitializing) {
    console.log('[LIFF] Already initializing, waiting...')
    // Wait for the current initialization to complete
    while (isInitializing) {
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    if (liffInstance) {
      return liffInstance
    }
  }
  
  // Check if already initialized and valid
  if (liffInstance && typeof (window as any).liff !== 'undefined') {
    console.log('[LIFF] Already initialized, checking if logged in...')
    try {
      const loggedIn = liffInstance.isLoggedIn()
      console.log('[LIFF] Login status:', loggedIn)
      return liffInstance
    } catch (error) {
      console.log('[LIFF] Error checking login status, re-initializing...')
      liffInstance = null
    }
  }

  try {
    isInitializing = true
    console.log('[LIFF] Starting fresh initialization...')
    
    // Get LIFF ID
    const liffIdValue = overrideLiffId || await getLiffId()
    console.log('[LIFF] Using LIFF ID:', liffIdValue)
    
    // Import LIFF SDK
    console.log('[LIFF] Importing LIFF SDK...')
    const liff = (await import('@line/liff')).default
    
    // Initialize LIFF
    console.log('[LIFF] Calling liff.init()...')
    await liff.init({
      liffId: liffIdValue,
      withLoginOnExternalBrowser: opts?.withLoginOnExternalBrowser ?? true
    })
    
    console.log('[LIFF] Init completed successfully')
    console.log('[LIFF] isLoggedIn:', liff.isLoggedIn())
    console.log('[LIFF] isInClient:', liff.isInClient())
    
    liffInstance = liff
    ;(window as any).liff = liff
    
    return liff
  } catch (error: any) {
    console.error('[LIFF] Initialization error:', error)
    throw error
  } finally {
    isInitializing = false
  }
}

export function getLiffInstance(): Liff | null {
  return liffInstance
}

export async function getLiffProfile() {
  const liff = await initializeLiff()
  
  if (!liff.isLoggedIn()) {
    throw new Error('User is not logged in')
  }
  
  return await liff.getProfile()
}

export function isLiffLoggedIn(): boolean {
  if (!liffInstance) return false
  try {
    return liffInstance.isLoggedIn()
  } catch {
    return false
  }
}

export function clearLiffCache() {
  liffId = null
  liffInstance = null
  isInitializing = false
  if (typeof window !== 'undefined') {
    ;(window as any).liff = null
  }
}