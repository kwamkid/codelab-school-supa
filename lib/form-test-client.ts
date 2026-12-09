// Browser side of admin test mode (pattern: lib/server/form-test.ts): POST/DELETE a form's /test route
// with the staff session; throws the route's error message like liffFetch does.

import { authFetch } from '@/lib/auth-fetch'

async function read(res: Response) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data?.success === false) throw new Error(data?.error || `Request failed (${res.status})`)
  return data
}

/** POST { action, ... } to a form's admin test route → the same payload the LIFF route returns */
export async function formTestCall<T>(url: string, body: any): Promise<T> {
  return read(await authFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
}

/** DELETE a form's test rows → how many were removed */
export async function formTestClear(url: string): Promise<number> {
  return (await read(await authFetch(url, { method: 'DELETE' }))).removed ?? 0
}
