// Uploads the VEX parts library to the private bucket `vex-parts` (see migration 20261231_vex_parts_builder).
//   node --env-file=.env.local scripts/upload-vex-parts.mjs ~/Projects/codelab/vex-parts [--force | --force-thumbs | --only=<id>,<id>]
// Also packs the pictures of each set into one file (packs/<set>-<hash>.bin), so the app gets them all in one request:
//   uint32 LE = length of the JSON that follows · JSON [[id, bytes], …] · the webp files one after the other. parts.json names the packs.
// Folder = parts.json + glb/ (snap points baked in scene.extras.snap) + thumbs/. Files already in the bucket are skipped.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const dir = process.argv[2]
const force = process.argv.includes('--force')
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const forceThumbs = process.argv.includes('--force-thumbs')
const bucket = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).storage.from('vex-parts')
const TYPES = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.json': 'application/json', '.bin': 'model/gltf-binary' } // the bucket takes no other binary type

const have = new Set()
for (const folder of ['glb', 'thumbs']) {
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await bucket.list(folder, { limit: 1000, offset })
    if (error) throw error
    data.forEach((f) => have.add(`${folder}/${f.name}`))
    if (data.length < 1000) break
  }
}
const catalog = JSON.parse(fs.readFileSync(path.join(dir, 'parts.json'), 'utf8'))
const { parts } = catalog
catalog.packs = {}
const made = {}
const sha = (body) => createHash('sha1').update(body).digest('hex').slice(0, 10)
for (const p of parts) p.v = sha(fs.readFileSync(path.join(dir, 'glb', `${p.id}.glb`))) // browsers keep a model until this changes (lib/vex/file-cache.ts)
for (const set of ['iq', 'go', 'v5']) {
  const files = parts.filter((p) => p.s === set).map((p) => [p.id, fs.readFileSync(path.join(dir, 'thumbs', `${p.id}.webp`))])
  const head = Buffer.from(JSON.stringify(files.map(([id, f]) => [id, f.length])))
  const size = Buffer.alloc(4)
  size.writeUInt32LE(head.length)
  const pack = Buffer.concat([size, head, ...files.map(([, f]) => f)])
  const name = `packs/${set}-${sha(pack)}.bin`
  made[name] = pack
  catalog.packs[set] = name
}
made['parts.json'] = Buffer.from(JSON.stringify(catalog))
const todo = parts.flatMap((p) => [`glb/${p.id}.glb`, `thumbs/${p.id}.webp`]).filter((f) => force || only?.includes(f.replace(/^\w+\/|\.\w+$/g, '')) || (forceThumbs && f.startsWith('thumbs/')) || !have.has(f))
const last = Object.keys(made) // parts.json comes after the packs it names
let next = 0
const failed = []
const send = async (file, body) => {
  for (let attempt = 1; ; attempt++) {
    const { error } = await bucket.upload(file, body, { upsert: true, contentType: TYPES[path.extname(file)], cacheControl: file === 'parts.json' ? '60' : '31536000' })
    if (!error) return
    if (attempt === 3) return void failed.push(`${file}: ${error.message}`)
  }
}
await Promise.all(Array.from({ length: 12 }, async () => {
  while (next < todo.length) {
    const file = todo[next++]
    await send(file, fs.readFileSync(path.join(dir, file)))
  }
}))
for (const file of last) if (!failed.length) await send(file, made[file])
console.log(`uploaded ${todo.length + last.length - failed.length}/${todo.length + last.length}`, failed.slice(0, 5))
