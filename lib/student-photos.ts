'use client'

// lib/student-photos.ts — the ONE client resolver for student photos (owner 9 Dec 2026).
// students.profile_image holds a private storage PATH; this turns paths into
// signed URLs. Every path asked for in the same tick goes out in ONE
// /api/admin/students/photo-urls call; results live in module memory only
// (never Web Storage — children's photos are PII) until shortly before expiry.
//
//   const url = useStudentPhotoUrl(student.profileImage)   // null until loaded
//
// StudentInfo (components/ui/person-info.tsx) already does this, so any list
// that passes `imageUrl: student.profileImage` gets photos for free.

import { useEffect, useState } from 'react'
import { authFetch } from '@/lib/auth-fetch'

/** Old-style values (http/https/data/blob) are used as-is; anything else is a bucket path. */
export function isStoragePhotoPath(v: string | null | undefined): v is string {
  return !!v && !/^(https?:|data:|blob:)/i.test(v)
}

type Entry = { url: string; exp: number }
const cache = new Map<string, Entry>()
const inflight = new Map<string, Promise<string | null>>()
let queue: { path: string; resolve: (u: string | null) => void }[] = []
let scheduled = false

const MARGIN_MS = 5 * 60_000 // refresh 5 min before the signed URL dies

function cached(path: string): string | null {
  const e = cache.get(path)
  return e && e.exp - MARGIN_MS > Date.now() ? e.url : null
}

async function flush() {
  scheduled = false
  const batch = queue
  queue = []
  const paths = Array.from(new Set(batch.map((b) => b.path)))
  let urls: Record<string, string> = {}
  let ttl = 3600
  try {
    const res = await authFetch('/api/admin/students/photo-urls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths }),
    })
    if (res.ok) {
      const j = await res.json()
      urls = j.urls || {}
      ttl = Number(j.ttl) || ttl
    }
  } catch {
    /* offline etc. → initials stay */
  }
  const exp = Date.now() + ttl * 1000
  for (const p of paths) {
    if (urls[p]) cache.set(p, { url: urls[p], exp })
    inflight.delete(p)
  }
  for (const b of batch) b.resolve(urls[b.path] || null)
}

/** Signed URL for a stored path (batched + cached). */
export function resolveStudentPhoto(path: string): Promise<string | null> {
  const hit = cached(path)
  if (hit) return Promise.resolve(hit)
  const pending = inflight.get(path)
  if (pending) return pending
  const p = new Promise<string | null>((resolve) => {
    queue.push({ path, resolve })
    if (!scheduled) {
      scheduled = true
      setTimeout(flush, 0)
    }
  })
  inflight.set(path, p)
  return p
}

/** After an upload the server already returned a signed URL — seed the cache. */
export function primeStudentPhoto(path: string, url: string) {
  cache.set(path, { url, exp: Date.now() + 3600_000 })
}

/** Displayable URL for a profile_image value (path or legacy URL); null while loading / none. */
export function useStudentPhotoUrl(value: string | null | undefined): string | null {
  const isPath = isStoragePhotoPath(value)
  const [url, setUrl] = useState<string | null>(() => (isPath ? cached(value) : value || null))
  useEffect(() => {
    if (!isPath) {
      setUrl(value || null)
      return
    }
    let alive = true
    setUrl(cached(value))
    resolveStudentPhoto(value).then((u) => alive && setUrl(u))
    return () => { alive = false }
  }, [value, isPath])
  return url
}

// ------------------------------------------------------------------ change feed
// The picker announces a new/removed photo so lists (students page, dashboard
// todo card) can patch their row without a refetch.

export const STUDENT_PHOTO_CHANGED = 'student-photo-changed'
export type StudentPhotoChange = { studentId: string; path: string | null }

export function announceStudentPhoto(change: StudentPhotoChange) {
  window.dispatchEvent(new CustomEvent<StudentPhotoChange>(STUDENT_PHOTO_CHANGED, { detail: change }))
}

export function useStudentPhotoChanges(onChange: (c: StudentPhotoChange) => void) {
  useEffect(() => {
    const h = (e: Event) => onChange((e as CustomEvent<StudentPhotoChange>).detail)
    window.addEventListener(STUDENT_PHOTO_CHANGED, h)
    return () => window.removeEventListener(STUDENT_PHOTO_CHANGED, h)
  }, [onChange])
}

// ------------------------------------------------------------------ upload / remove

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('อ่านรูปไม่สำเร็จ'))
    r.readAsDataURL(b)
  })
}

export async function uploadStudentPhoto(studentId: string, jpeg: Blob): Promise<{ path: string; url: string | null }> {
  const res = await authFetch(`/api/admin/students/${studentId}/photo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: await blobToDataUrl(jpeg) }),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error || 'อัปโหลดรูปไม่สำเร็จ')
  if (j.url) primeStudentPhoto(j.path, j.url)
  announceStudentPhoto({ studentId, path: j.path })
  return j
}

export async function removeStudentPhoto(studentId: string): Promise<void> {
  const res = await authFetch(`/api/admin/students/${studentId}/photo`, { method: 'DELETE' })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error || 'ลบรูปไม่สำเร็จ')
  announceStudentPhoto({ studentId, path: null })
}
