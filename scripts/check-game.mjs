// Drives every map (lib/vex/game/maps.ts) with three made-up robots: each alone, then together, in IQ and V5 weight.
// Fails when one does not finish, leaves the road, or a tall narrow robot does not fall in a hard bump.
// Same maths = same times: compare the output before and after changing lib/vex/game.
// node scripts/check-game.mjs
import { createRequire } from 'node:module'
import { build } from 'esbuild'

const out = await build({
  stdin: { contents: "export * from './lib/vex/game/maps'; export * from './lib/vex/game/track'; export * from './lib/vex/game/run'; export * from './lib/vex/game/body'; export * from './lib/vex/game/bump'; export * from './lib/vex/game/drivers'", resolveDir: process.cwd() },
  bundle: true, write: false, format: 'cjs', platform: 'node', alias: { '@': process.cwd() },
})
const mod = { exports: {} }
Function('module', 'exports', 'require', out.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url))
const { MAPS, Run, Body, Track, ComputerDriver, bump, tipsAt, STEP } = mod.exports

/** one fast and weak, one strong, one even */
const robots = (k, pace) => [
  ['low', { kg: k, top: 3.78, push: 4.6 * k, grip: 0.8, side: 0.42, steady: { long: 2.6, side: 2.2 }, turn: 150, loss: { tile: 0.03, rough: 0.3, sand: 0.34 }, pace }],
  ['big', { kg: 1.5 * k, top: 3, push: 26 * k, grip: 0.9, side: 0.7, steady: { long: 1.9, side: 1.7 }, turn: 135, loss: { tile: 0.04, rough: 0.1, sand: 0.14 }, pace }],
  ['plain', { kg: 1.1 * k, top: 3, push: 12 * k, grip: 0.9, side: 0.6, steady: { long: 2.1, side: 1.8 }, turn: 150, loss: { tile: 0.03, rough: 0.24, sand: 0.3 }, pace }],
].map(([look, racer]) => ({ look, racer }))
const rivals = (set) => (set === 'v5' ? robots(5, 2.5) : robots(1, 6))

let bad = 0
const check = (ok, text) => { if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', text) }
const driver = new ComputerDriver()
const off = ({ body: b }) => Math.abs(b.track.find(b.x, b.z, b.i).lat) > b.track.spot(b.i).w / 2
function run(runs, most = 240) {
  let left = 0, gap = 0
  const bodies = runs.map((r) => r.body), gone = (b) => runs[bodies.indexOf(b)].done
  for (let t = 0; t < most && runs.some((r) => !r.done); t += STEP) {
    for (const r of runs) { if (!r.done) { r.step(driver.act(r), STEP); if (off(r)) left++ } r.events = []; r.body.events = [] }
    bump(bodies, gone)
    for (const a of bodies) for (const b of bodies) if (a !== b && !gone(a) && !gone(b) && Math.abs(a.y - b.y) < 0.3) gap = Math.max(gap, 0.38 - Math.hypot(a.x - b.x, a.z - b.z))
  }
  return { left, gap }
}
for (const map of MAPS) {
  const track = new Track(map)
  console.log(`\n${map.id}  ${track.length.toFixed(0)} m x ${map.laps}`)
  for (const set of ['iq', 'v5']) {
    const list = rivals(set)
    for (const { racer, look } of list) {
      const r = new Run(track, racer), { left } = run([r])
      const pct = ['flat', 'up', 'rough', 'sand'].map((p) => `${p} ${Math.round((r.log[p].way / r.log[p].time / racer.top) * 100)}%`).join(' ')
      check(r.done && !left, `${set} ${look.padEnd(5)} ${r.time.toFixed(1)} s, ${r.coins} coins, ${pct}`)
    }
    // the fourth is tall and narrow
    const races = [...list.map((x) => x.racer), { ...list[2].racer, steady: { long: 0.5, side: 0.35 } }].map((x, k) => new Run(track, x, [0.75, 0.25, -0.25, -0.75][k]))
    const { left, gap } = run(races)
    check(races.every((r) => r.done) && !left && gap < 0.01, `${set} four together ${races.map((r) => r.time.toFixed(1)).join(' ')} s, falls ${races.map((r) => r.body.falls).join(' ')}`)
  }
}
const track = new Track(MAPS[0]), one = rivals('iq')[2].racer
/** hit from behind at `v` m/s */
const hit = (steady, v) => { const a = new Body(track, one), b = new Body(track, { ...one, steady }); b.x = a.x + Math.sin(a.yaw) * 0.37; b.z = a.z + Math.cos(a.yaw) * 0.37; a.v = v; bump([a, b]); return b }
check(hit({ long: 0.5, side: 0.5 }, 2.5).falls === 1, `tall robot falls when hit at 2.5 m/s (tips at ${tipsAt(0.5).toFixed(2)})`)
check(hit({ long: 2, side: 2 }, 2.5).falls === 0, `low, wide robot stays up (tips at ${tipsAt(2).toFixed(2)})`)
process.exit(bad ? 1 : 0)
