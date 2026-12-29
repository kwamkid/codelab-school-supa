// Upload a rendered brand book (HTML + every local file it uses) to the private bucket `brand-docs`.
//   node --env-file=.env.local scripts/marketing/upload-brand-book.mjs [path/to/codelab.html]
// Source of truth = the .md in Dropbox (skill /brand-book renders it). Local paths become `brand-doc:<path>`;
// app/api/admin/marketing/brand-book/route.ts swaps those for signed URLs. HTML goes last, so a failed run
// never leaves a page pointing at missing files.
import fs from 'node:fs'
import path from 'node:path'

const DEFAULT = '/Users/ampstark/Dropbox/99.1-CoWork-Project/04-CodeLab/02-brand/brand-book/codelab.html'
const TYPES = { '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4' }
const { NEXT_PUBLIC_SUPABASE_URL: base, SUPABASE_SECRET_KEY: key } = process.env
if (!base || !key) throw new Error('run with --env-file=.env.local')

const file = process.argv[2] || DEFAULT
const slug = path.basename(file, '.html')
const dir = path.dirname(file)
const files = new Map() // storage path → local file

const toStored = (ref) => {
  const local = path.resolve(dir, decodeURIComponent(ref))
  if (!fs.existsSync(local)) throw new Error(`missing file: ${ref}`)
  const stored = `${slug}/${ref.replace(/^(\.\.\/)+/, '')}`
  files.set(stored, local)
  return `brand-doc:${stored}`
}
const local = (u) => !/^(https?:|data:|mailto:|#|\/)/.test(u)
const html = fs.readFileSync(file, 'utf8')
  .replace(/(src|href)="([^"]+)"/g, (m, attr, u) => (local(u) ? `${attr}="${toStored(u)}"` : m))
  .replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => (local(u) ? `url(${toStored(u)})` : m))

async function put(stored, body) {
  const res = await fetch(`${base}/storage/v1/object/brand-docs/${stored}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'x-upsert': 'true', 'cache-control': 'max-age=3600', 'Content-Type': TYPES[path.extname(stored)] },
    body,
  })
  if (!res.ok) throw new Error(`${stored}: ${res.status} ${await res.text()}`)
}

const queue = [...files]
let bytes = 0
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let next; (next = queue.pop()); ) {
    const body = fs.readFileSync(next[1])
    bytes += body.length
    await put(next[0], body)
  }
}))
await put(`${slug}/index.html`, html)
console.log(`${files.size} files (${(bytes / 1e6).toFixed(1)} MB) + ${slug}/index.html`)
