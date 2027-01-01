// Every tr('…') in the code must be in lib/i18n/en.ts and zh.ts, and keep its {0} {1}. node scripts/check-i18n.mjs [--list]
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const files = execSync("git ls-files -co --exclude-standard app components lib hooks contexts | grep -E '\\.tsx?$'", { encoding: 'utf8' }).trim().split('\n')
const keys = new Set()
for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/\btr\('((?:[^'\\\n]|\\.)*)'/g)) if (/[ก-๙]/.test(m[1]) && !f.startsWith('lib/i18n/')) keys.add(m[1].replace(/\\n/g, '\n').replace(/\\(.)/g, '$1'))
if (process.argv.includes('--list')) { console.log(JSON.stringify([...keys], null, 0)); process.exit(0) }

const gaps = (s) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join()
let bad = 0
for (const lang of ['en', 'zh']) {
  const src = readFileSync(`lib/i18n/${lang}.ts`, 'utf8')
  const words = Function(`return ${src.slice(src.indexOf('= {') + 2)}`)()
  const missing = [...keys].filter((k) => !words[k])
  const broken = Object.entries(words).filter(([k, v]) => gaps(k) !== gaps(v) || /[ก-๙]/.test(v.replace(/["“].*?["”]/g, '')))
  console.log(`${lang}: ${Object.keys(words).length} words, missing ${missing.length}, wrong gaps or Thai left ${broken.length}`)
  missing.slice(0, 40).forEach((k) => console.log('  missing', k))
  broken.forEach(([k]) => console.log('  wrong', k))
  bad += missing.length + broken.length
}
process.exit(bad ? 1 : 0)
