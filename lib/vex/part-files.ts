'use client'

// lib/vex/part-files.ts — client side of the parts library: catalogue + signed file URLs.
// Files asked for in the same tick go out in ONE /api/admin/vex/parts call; URLs live in memory until near expiry.

import { useEffect, useState } from 'react'
import { authFetch } from '@/lib/auth-fetch'
import { said, tr } from '@/lib/i18n'
import { vexApi } from './builder-api'
import { cachedFile } from './file-cache'
import { OWN, systemOfPart, type PartSystem, type PartsCatalog, type VexPart } from './parts'
import { baseOf } from './shape-mods'

let catalog: Promise<PartsCatalog> | null = null

export function loadCatalog(): Promise<PartsCatalog> {
  catalog ??= authFetch(vexApi('/parts'))
    .then(async (res) => {
      const json = await res.json()
      if (!res.ok) throw new Error(said(json.error) || tr('โหลดคลังชิ้นส่วนไม่สำเร็จ'))
      const { cats, parts, ...rest } = json as PartsCatalog
      return { ...rest, cats: cats.map(([k, name]): [string, string] => [k, said(name)]), parts: parts.map((p) => (/[ก-๙]/.test(p.pn) ? { ...p, pn: said(p.pn) } : p)) }
    })
    .catch((e) => {
      catalog = null
      throw e
    })
  return catalog
}

// Parts of our own come and go while the page is open: everyone who shows the catalogue listens.
const listeners = new Set<(c: PartsCatalog) => void>()
export function onCatalogChange(fn: (c: PartsCatalog) => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
async function change(edit: (parts: VexPart[]) => VexPart[]) {
  const now = await loadCatalog()
  const next: PartsCatalog = { ...now, cats: now.cats.some(([k]) => k === OWN) ? now.cats : [...now.cats, [OWN, tr('ชิ้นของเรา')]], parts: edit(now.parts) }
  catalog = Promise.resolve(next)
  listeners.forEach((fn) => fn(next))
}
export const addToCatalog = (made: VexPart[]) => change((parts) => [...parts, ...made])
export const updateInCatalog = (id: string, patch: Partial<VexPart>) => change((parts) => parts.map((p) => (p.id === id ? { ...p, ...patch } : p)))
/** Read it again: a model may use a part somebody added after this page was opened. */
export async function reloadCatalog() {
  catalog = null
  const next = await loadCatalog()
  listeners.forEach((fn) => fn(next))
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
      const res = await authFetch(vexApi('/parts'), {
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

/** Addresses that came another way (parent app: only the demo robot's files). */
export function rememberFileUrls(urls: Record<string, string>, ttl: number) {
  for (const [file, url] of Object.entries(urls)) cache.set(file, { url, exp: Date.now() + ttl * 1000 })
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

// ── pictures: one pack per set, so opening a category never waits ──
const pictures = new Map<string, string>()
const packs = new Map<PartSystem, Promise<void>>()

/** Load every picture of a set (once). Fails quietly: usePartThumb then asks for single files. */
export function loadPictures(system: PartSystem): Promise<void> {
  const known = packs.get(system)
  if (known) return known
  const job = (async () => {
    const name = (await loadCatalog()).packs?.[system]
    if (!name) return
    // packs/<set>-<hash>.bin → kept as packs/<set> of that version, so an old pack does not stay behind
    const [, set, version] = /^(.+)-([0-9a-f]{10})\.bin$/.exec(name) ?? []
    const file = await cachedFile(set ?? name, version, () => partFileUrl(name))
    if (!file) return
    const head = new DataView(file).getUint32(0, true)
    const list: [string, number][] = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head)))
    let at = 4 + head
    for (const [id, bytes] of list) {
      pictures.set(id, URL.createObjectURL(new Blob([new Uint8Array(file, at, bytes)], { type: 'image/webp' })))
      at += bytes
    }
  })().catch(() => {})
  packs.set(system, job)
  return job
}

export const rememberPicture = (id: string, url: string) => void pictures.set(id, url)

/** A cut or bent part shows the picture of the whole one. */
export function usePartThumb(partId: string): string | null {
  const id = baseOf(partId)
  const [url, setUrl] = useState<string | null>(() => pictures.get(id) ?? null)
  useEffect(() => {
    let alive = true
    const show = (u: string | null) => alive && setUrl(u)
    show(pictures.get(id) ?? null)
    if (!pictures.has(id)) loadPictures(systemOfPart(id)).then(() => pictures.get(id) ?? partFileUrl(`thumbs/${id}.webp`)).then(show)
    return () => {
      alive = false
    }
  }, [id])
  return url
}
