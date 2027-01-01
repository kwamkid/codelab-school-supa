// Every tr('…') / trn('…') in the code must have English and Chinese where that file takes its words from, and keep its {0} {1}.
//   '@/lib/i18n'        → en.ts + zh.ts (3D builder) + words-shared.ts
//   '@/lib/i18n/parent' → words-parent.ts + words-shared.ts
//   '@/lib/i18n/core'   → shared components: words-shared.ts
// node scripts/check-i18n.mjs [--list]   (--list = the missing ones as JSON, per area)
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const load = (file) => { const src = readFileSync(`lib/i18n/${file}.ts`, 'utf8'); return Function(`return ${src.slice(src.indexOf('= {') + 2)}`)() }
const [en, zh, shared, parent] = ['en', 'zh', 'words-shared', 'words-parent'].map(load)
const table = (t, at) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v[at]]))
const AREAS = {
  builder: [{ ...table(shared, 0), ...en }, { ...table(shared, 1), ...zh }],
  parent: [{ ...table(shared, 0), ...table(parent, 0) }, { ...table(shared, 1), ...table(parent, 1) }],
  shared: [table(shared, 0), table(shared, 1)],
}
const files = execSync("git ls-files -co --exclude-standard app components lib hooks contexts | grep -E '\\.tsx?$'", { encoding: 'utf8' }).trim().split('\n')
const keys = { builder: new Set(), parent: new Set(), shared: new Set() }
for (const f of files) {
  if (f.startsWith('lib/i18n/')) continue
  const src = readFileSync(f, 'utf8')
  const area = /@\/lib\/i18n\/parent['"]/.test(src) ? 'parent' : /@\/lib\/i18n['"]/.test(src) ? 'builder' : 'shared'
  for (const m of src.matchAll(/\btrn?\('((?:[^'\\\n]|\\.)*)'/g)) if (/[ก-ฺเ-๛]/.test(m[1])) keys[area].add(m[1].replace(/\\n/g, '\n').replace(/\\(.)/g, '$1'))
}

const gaps = (s) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join()
const missing = {}
let bad = 0
for (const [area, [e, z]] of Object.entries(AREAS)) {
  missing[area] = [...keys[area]].filter((k) => e[k] === undefined || z[k] === undefined)
  const broken = [e, z].flatMap((w) => Object.entries(w).filter(([k, v]) => gaps(k) !== gaps(v) || /[ก-ฺเ-๛]/.test(v.replace(/["“].*?["”]/g, '')))).map(([k]) => k)
  bad += missing[area].length + broken.length
  if (process.argv.includes('--list')) continue
  console.log(`${area}: ${keys[area].size} texts, missing ${missing[area].length}, wrong gaps or Thai left ${broken.length}`)
  missing[area].slice(0, 40).forEach((k) => console.log('  missing', k))
  broken.forEach((k) => console.log('  wrong', k))
}
if (process.argv.includes('--list')) { console.log(JSON.stringify(missing)); process.exit(0) }
process.exit(bad ? 1 : 0)
