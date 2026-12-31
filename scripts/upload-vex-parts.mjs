// Uploads the VEX parts library to the private bucket `vex-parts` (see migration 20261231_vex_parts_builder).
//   node --env-file=.env.local scripts/upload-vex-parts.mjs ~/Projects/codelab/vex-parts [--force]
// Folder = parts.json + glb/ (snap points baked in scene.extras.snap) + thumbs/. Files already in the bucket are skipped.
import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

const dir = process.argv[2]
const force = process.argv.includes('--force')
const bucket = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).storage.from('vex-parts')
const TYPES = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.json': 'application/json' }

const have = new Set()
for (const folder of ['glb', 'thumbs']) {
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await bucket.list(folder, { limit: 1000, offset })
    if (error) throw error
    data.forEach((f) => have.add(`${folder}/${f.name}`))
    if (data.length < 1000) break
  }
}
const { parts } = JSON.parse(fs.readFileSync(path.join(dir, 'parts.json'), 'utf8'))
const todo = parts.flatMap((p) => [`glb/${p.id}.glb`, `thumbs/${p.id}.webp`]).filter((f) => force || !have.has(f))
todo.push('parts.json')
let next = 0
const failed = []
await Promise.all(Array.from({ length: 12 }, async () => {
  while (next < todo.length) {
    const file = todo[next++]
    for (let attempt = 1; ; attempt++) {
      const { error } = await bucket.upload(file, fs.readFileSync(path.join(dir, file)), { upsert: true, contentType: TYPES[path.extname(file)], cacheControl: '31536000' })
      if (!error) break
      if (attempt === 3) { failed.push(`${file}: ${error.message}`); break }
    }
  }
}))
console.log(`uploaded ${todo.length - failed.length}/${todo.length}`, failed.slice(0, 5))
