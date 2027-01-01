// Drives every race map (lib/vex/race/maps.ts) with the computer's robots: each alone, then together, IQ and V5.
// Fails when one does not finish, leaves the road, or a tall narrow robot never falls in a hard bump.
// node scripts/check-race.mjs
import { createRequire } from 'node:module'
import { build } from 'esbuild'

const out = await build({
  stdin: { contents: "export * from './lib/vex/race/maps'; export * from './lib/vex/race/racer'; export * from './lib/vex/race/sim'", resolveDir: process.cwd() },
  bundle: true, write: false, format: 'cjs', platform: 'node', alias: { '@': process.cwd() },
})
const mod = { exports: {} }
Function('module', 'exports', 'require', out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url))
const { MAPS, rivals, Race, Track, autopilot, bump, tipsAt, STEP } = mod.exports

let bad = 0
const check = (ok, text) => { if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', text) }
const off = (r) => Math.abs(r.track.find(r.x, r.z, r.i).lat) > r.track.spot(r.i).w / 2
function run(races, most = 240) {
  let left = 0, gap = 0
  for (let t = 0; t < most && races.some((r) => !r.done); t += STEP) {
    for (const r of races) { if (!r.done) { r.step(...autopilot(r), STEP); if (off(r)) left++ } r.events = [] }
    bump(races)
    for (const a of races) for (const b of races) if (a !== b && !a.done && !b.done && Math.abs(a.y - b.y) < 0.3) gap = Math.max(gap, 0.38 - Math.hypot(a.x - b.x, a.z - b.z))
  }
  return { left, gap }
}
for (const map of MAPS) {
  const track = new Track(map)
  console.log(`\n${map.id}  ${track.length.toFixed(0)} m x ${map.laps}`)
  for (const set of ['iq', 'v5']) {
    const list = rivals(set)
    for (const { racer, look } of list) {
      const r = new Race(track, racer), { left } = run([r])
      const pct = ['flat', 'up', 'rough', 'sand'].map((p) => `${p} ${Math.round((r.log[p].way / r.log[p].time / racer.top) * 100)}%`).join(' ')
      check(r.done && !left, `${set} ${look.padEnd(5)} ${r.time.toFixed(1)} s, ${r.coins} coins, ${pct}`)
    }
    // the fourth is tall and narrow
    const races = [...list.map((x) => x.racer), { ...list[2].racer, steady: { long: 0.5, side: 0.35 } }].map((x, k) => new Race(track, x, [0.75, 0.25, -0.25, -0.75][k]))
    const { left, gap } = run(races)
    check(races.every((r) => r.done) && !left && gap < 0.01, `${set} four together ${races.map((r) => r.time.toFixed(1)).join(' ')} s, falls ${races.map((r) => r.falls).join(' ')}`)
  }
}
const track = new Track(MAPS[0]), one = rivals('iq')[2].racer
/** hit from behind at `v` m/s */
const hit = (steady, v) => { const a = new Race(track, one), b = new Race(track, { ...one, steady }); b.x = a.x + Math.sin(a.yaw) * 0.37; b.z = a.z + Math.cos(a.yaw) * 0.37; a.v = v; bump([a, b]); return b }
check(hit({ long: 0.5, side: 0.5 }, 2.5).falls === 1, `tall robot falls when hit at 2.5 m/s (tips at ${tipsAt(0.5).toFixed(2)})`)
check(hit({ long: 2, side: 2 }, 2.5).falls === 0, `low, wide robot stays up (tips at ${tipsAt(2).toFixed(2)})`)
process.exit(bad ? 1 : 0)
