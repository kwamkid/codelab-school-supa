// lib/vex/file-cache.ts — part files kept on this computer (Cache Storage), so a model opens at once the next day too.
// The signed addresses change every few hours, so the browser's own cache forgets files that never changed.
// Here a file is known by its name + version (= start of its sha1): a new version takes the place of the old one.

const STORE = 'vex-files-1'
const open = () => (typeof caches === 'undefined' || !globalThis.crypto?.subtle ? null : caches.open(STORE).catch(() => null))

async function isWhole(bytes: ArrayBuffer, version: string) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes))
  return Array.from(sum, (b) => b.toString(16).padStart(2, '0')).join('').startsWith(version)
}

/** The bytes of a file. `version` = start of its sha1, `true` = this name never gets other content, nothing = do not keep it. */
export async function cachedFile(file: string, version: string | true | undefined, address: () => Promise<string | null>): Promise<ArrayBuffer | null> {
  const store = version ? await open() : null
  const key = `/vex-files/${file}${typeof version === 'string' ? `?v=${version}` : ''}`
  const kept = await store?.match(key).catch(() => undefined)
  if (kept) return kept.arrayBuffer()
  const url = await address()
  if (!url) return null
  // past the browser's cache: it would keep the file twice, or hand out the one from before
  const res = await fetch(url, store ? { cache: 'no-store' } : undefined)
  if (!res.ok) return null
  const bytes = await res.arrayBuffer()
  if (store) void keep(store, key, bytes, version).catch(() => {}) // disk full: works without
  return bytes
}

async function keep(store: Cache, key: string, bytes: ArrayBuffer, version: string | true | undefined) {
  const copy = bytes.slice(0)
  if (typeof version === 'string' && !(await isWhole(copy, version))) return
  await store.delete(key, { ignoreSearch: true })
  await store.put(key, new Response(copy))
}
