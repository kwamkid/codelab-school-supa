'use client'

// lib/vex/part-files.ts — client side of the parts library: catalogue + signed file URLs.
// Files asked for in the same tick go out in ONE /api/admin/vex/parts call; URLs live in memory until near expiry.

import { useEffect, useState } from 'react'
import { authFetch } from '@/lib/auth-fetch'
import type { PartsCatalog } from './parts'

let catalog: Promise<PartsCatalog> | null = null

export function loadCatalog(): Promise<PartsCatalog> {
  catalog ??= authFetch('/api/admin/vex/parts')
    .then(async (res) => {
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'โหลดคลังชิ้นส่วนไม่สำเร็จ')
      return json as PartsCatalog
    })
    .catch((e) => {
      catalog = null
      throw e
    })
  return catalog
}

const MARGIN_MS = 10 * 60_000
const BATCH = 400
const cache = new Map<string, { url: string; exp: number }>()
const inflight = new Map<string, Promise<string | null>>()
let queue: { file: string; done: (url: string | null) => void }[] = []

async function flush() {
  const all = queue
  queue = []
  for (let i = 0; i < all.length; i += BATCH) {
    const batch = all.slice(i, i + BATCH)
    let urls: Record<string, string> = {}
    let ttl = 0
    try {
      const res = await authFetch('/api/admin/vex/parts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: batch.map((b) => b.file) }),
      })
      if (res.ok) ({ urls, ttl } = await res.json())
    } catch {
      /* offline: the caller shows its placeholder */
    }
    const exp = Date.now() + ttl * 1000
    for (const { file, done } of batch) {
      if (urls[file]) cache.set(file, { url: urls[file], exp })
      inflight.delete(file)
      done(urls[file] ?? null)
    }
  }
}

const cached = (file: string) => {
  const hit = cache.get(file)
  return hit && hit.exp - MARGIN_MS > Date.now() ? hit.url : null
}

export function partFileUrl(file: string): Promise<string | null> {
  const hit = cached(file)
  if (hit) return Promise.resolve(hit)
  const waiting = inflight.get(file)
  if (waiting) return waiting
  const p = new Promise<string | null>((done) => {
    if (!queue.length) setTimeout(flush, 0)
    queue.push({ file, done })
  })
  inflight.set(file, p)
  return p
}

export function usePartThumb(id: string): string | null {
  const file = `thumbs/${id}.webp`
  const [url, setUrl] = useState<string | null>(() => cached(file))
  useEffect(() => {
    let alive = true
    setUrl(cached(file))
    partFileUrl(file).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [file])
  return url
}
