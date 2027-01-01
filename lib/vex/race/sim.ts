// lib/vex/race/sim.ts — the race as pure maths: road, robots, coins, bumps. No drawing, so a map can be driven in node
// (scripts/check-race.mjs) and, later, checked by the server.

import { CatmullRomCurve3, Vector3 } from 'three'
import type { Ground, ItemKind, RaceMap } from './maps'
import { HOLDS, type Racer } from './racer'

const G = 9.81
/** falls a little faster than in real life: short jumps are easier to steer */
const FALL = 12
/** spots the road is cut into */
const N = 1800
/** a robot is this wide from its middle, m */
const HALF = 0.2
/** fixed step, s */
export const STEP = 1 / 120
export const TOW_COSTS = 10
/** lying on its side after a hard hit, then nobody can knock it over again for a moment, s */
const DOWN = 2, SAFE = 2
/** Change of speed that knocks a robot over: its centre of gravity has to be lifted over the edge of the wheels.
 *  The 2 and 0.1 m are picked so that only tall, narrow robots fall in an everyday bump. */
export const tipsAt = (steady: number) => 2 * Math.sqrt(2 * G * 0.1 * (Math.hypot(1, steady) - 1))

export interface Spot { x: number; y: number; z: number; tx: number; tz: number; w: number; s: number; ground: Ground; bridge: boolean; lean: number }

export class Track {
  spots: Spot[] = []
  length = 0
  constructor(public map: RaceMap) {
    const P = map.points, n = P.length
    const curve = new CatmullRomCurve3(P.map(([x, z, y]) => new Vector3(x, y, z)), true, 'centripetal')
    const within = (u: number, r: { from: number; to: number }) => u >= r.from && u <= r.to
    let last: Vector3 | null = null
    for (let i = 0; i < N; i++) {
      const u = (i / N) * n, p = curve.getPoint(i / N), t = curve.getTangent(i / N), k = Math.hypot(t.x, t.z), a = Math.floor(u), f = u - a
      if (last) this.length += p.distanceTo(last)
      last = p
      this.spots.push({ x: p.x, y: p.y, z: p.z, tx: t.x / k, tz: t.z / k, w: P[a][3] + (P[(a + 1) % n][3] - P[a][3]) * f, s: this.length, ground: map.grounds.find((g) => within(u, g))?.kind ?? 'tile', bridge: map.bridges.some((b) => within(u, b)), lean: map.banks.reduce((a, b) => a + (within(u, b) ? b.lean * Math.min(1, 3 * (u - b.from), 3 * (b.to - u)) : 0), 0) })
    }
    const end = this.spots[0]
    this.length += last!.distanceTo(new Vector3(end.x, end.y, end.z))
    for (const h of map.humps) {
      const mid = this.spots[this.index(h.at)].s
      for (const q of this.spots) { const d = Math.abs(q.s - mid) / (h.long / 2); if (d < 1) q.y += (h.high * (1 + Math.cos(d * Math.PI))) / 2 }
    }
  }
  index(at: number) { return Math.round((at / this.map.points.length) * N + N) % N }
  get n() { return N }
  spot(i: number) { return this.spots[((i % N) + N) % N] }
  /** stones of the rough part: fades in and out so there is no step */
  stones(i: number, lat: number) {
    const q = this.spot(i)
    if (q.ground !== 'rough') return 0
    let room = 0
    while (room < 14 && this.spot(i - room).ground === 'rough' && this.spot(i + room).ground === 'rough') room++
    return (room / 14) * 0.055 * (Math.sin(q.s * 5.1) * Math.sin(lat * 4.7 + 1) + 0.6 * Math.sin(q.s * 8.3 + lat * 3.1))
  }
  /** Where on the road is this? Looks only near `from`, so the road above never counts while driving under the bridge. */
  find(x: number, z: number, from: number) {
    let best = from, d = Infinity
    for (let i = from - 30; i <= from + 30; i++) { const q = this.spot(i), e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < d) { d = e; best = i } }
    const i = ((best % N) + N) % N, q = this.spots[i]
    const lat = (x - q.x) * q.tz - (z - q.z) * q.tx
    const along = (x - q.x) * q.tx + (z - q.z) * q.tz
    const next = this.spot(i + (along >= 0 ? 1 : -1)), gap = Math.hypot(next.x - q.x, next.z - q.z) || 1, f = Math.min(1, Math.abs(along) / gap)
    return { i, lat, q, y: q.y + (next.y - q.y) * f + q.lean * lat + this.stones(i, lat) }
  }
  place(i: number, lane: number, up = 0) { const q = this.spot(i), l = lane * (q.w / 2 - 0.3); return { x: q.x + q.tz * l, y: q.y + q.lean * l + up, z: q.z - q.tx * l } }
}

export interface Pick { x: number; y: number; z: number; kind: 'coin' | ItemKind; gone: boolean; i: number }
export const LASTS: Record<ItemKind, number> = { turbo: 2.5, magnet: 7, grip: 7 }

/** What the robot is going through, for the signs and the lesson after the race. */
export type Part = 'flat' | 'up' | 'bend' | 'rough' | 'sand'
export class Race {
  /** per part: seconds, metres (game), to compare with the robot's own top speed */
  log: Record<Part, { time: number; way: number }> = { flat: { time: 0, way: 0 }, up: { time: 0, way: 0 }, bend: { time: 0, way: 0 }, rough: { time: 0, way: 0 }, sand: { time: 0, way: 0 } }
  part: Part = 'flat'
  /** share of the force it has that slope and ground take, 1 = stands still */
  load = 0
  /** the wheels slip before the motors are out of force */
  slips = false
  /** seconds it has been trying without getting anywhere */
  still = 0
  tows = 0
  /** knocked over: seconds left on the floor */
  down = 0
  falls = 0
  /** rocking on its wheels after a hit, 1 = almost over: it drives and steers badly until it stands still again */
  shake = 0
  /** where the last hit sent it, its own way: 1 ahead / left */
  tipTo = { ahead: 0, left: 0 }
  private safe = 0
  private spin = 0
  x: number; y: number; z: number; yaw: number
  v = 0; slide = 0; vy = 0; i: number; air = 0
  total = 0; time = 0; coins = 0; lap = 1; done = false
  laps: number[] = []
  power: Record<ItemKind, number> = { turbo: 0, magnet: 0, grip: 0 }
  picks: Pick[] = []
  events: ('coin' | 'item' | 'hit' | 'land' | 'fall' | 'lap' | 'end')[] = []
  slope = 0
  constructor(public track: Track, public robot: Racer, public lane = 0) {
    const q = track.spots[0], at = track.place(0, lane)
    this.i = 0; this.x = at.x; this.z = at.z; this.y = q.y; this.yaw = Math.atan2(q.tx, q.tz)
    this.fill()
  }
  private fill() {
    this.picks = []
    const { map } = this.track
    for (const c of map.coins) for (let k = 0; k < c.n; k++) {
      let i = this.track.index(c.at)
      const goal = this.track.spot(i).s + k * 0.75
      while (this.track.spot(i).s < goal && i < N - 1) i++
      this.picks.push({ ...this.track.place(i, c.lane + ((c.to ?? c.lane) - c.lane) * (k / Math.max(1, c.n - 1)), 0.28), kind: 'coin', gone: false, i })
    }
    for (const t of map.items) this.picks.push({ ...this.track.place(this.track.index(t.at), t.lane, 0.38), kind: t.kind, gone: false, i: this.track.index(t.at) })
  }
  get allCoins() { return this.track.map.coins.reduce((a, c) => a + c.n, 0) * this.track.map.laps }
  get score() { return this.coins * 10 + (this.done ? Math.max(0, Math.round((this.track.map.par * 1.5 - this.time) * 10)) : 0) }
  get stars() { return this.done ? 1 + +(this.time <= this.track.map.par) + +(this.coins >= this.allCoins * 0.7) : 0 }

  /** speed over the ground [x, z] */
  get going(): [number, number] { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [s * this.v + c * this.slide, c * this.v - s * this.slide] }
  set going([x, z]) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.v = x * s + z * c; this.slide = x * c - z * s }

  get stuck() { return this.still > 2 && !this.done }
  /** Carried past what it cannot climb or cross, for some seconds: nobody is left standing on the hill. */
  tow() {
    const from = this.i
    let i = from + 20
    const rises = (k: number) => this.track.spot(k + 20).y - this.track.spot(k).y > 0.05
    while (i < from + N / 3 && (this.track.spot(i).ground !== 'tile' || rises(i))) i++
    const q = this.track.spot(i)
    this.x = q.x; this.z = q.z; this.y = q.y; this.yaw = Math.atan2(q.tx, q.tz)
    this.v = 0; this.slide = 0; this.vy = 0; this.air = 0; this.still = 0
    this.total += i - from; this.i = i % N
    this.down = 0; this.shake = 0; this.spin = 0
    this.time += TOW_COSTS; this.tows++
    this.passLine()
  }

  /** Hit by another robot: `ahead`, `left` = change of its own speed; `nose` 1 = hit at the front, -1 = at the back. */
  knock(ahead: number, left: number, nose: number) {
    if (this.down > 0) return
    const { long, side } = this.robot.steady
    const k = Math.hypot(ahead / tipsAt(long), left / tipsAt(side))
    this.spin += left * nose * 1.6
    if (k < 0.3) return
    const far = Math.hypot(ahead, left)
    this.tipTo = { ahead: ahead / far, left: left / far }
    if (k < 1 || this.safe > 0) { this.shake = Math.max(this.shake, Math.min(0.95, k)); return }
    this.down = DOWN; this.safe = DOWN + SAFE; this.shake = 0; this.falls++
    this.events.push('fall')
  }

  /** gas -1..1, steer 1 = left */
  step(gas: number, steer: number, dt: number) {
    if (this.done) return
    const r = this.robot, T = this.track
    this.time += dt
    this.down = Math.max(0, this.down - dt); this.safe = Math.max(0, this.safe - dt); this.shake = Math.max(0, this.shake - dt * 0.9)
    const lies = this.down > 0
    if (lies) { gas = 0; steer = 0 } else { gas *= 1 - 0.5 * this.shake; steer *= 1 - 0.6 * this.shake }
    for (const k of ['turbo', 'magnet', 'grip'] as const) this.power[k] = Math.max(0, this.power[k] - dt)
    const here = T.find(this.x, this.z, this.i), turbo = this.power.turbo > 0, grip = this.power.grip > 0, flying = this.y > here.y + 0.03
    const top = r.top * (turbo ? 1.5 : 1), push = r.push * (turbo ? 1.7 : 1)
    const a0 = T.spot(here.i - 6), a1 = T.spot(here.i + 6), facing = Math.sin(this.yaw) * here.q.tx + Math.cos(this.yaw) * here.q.tz
    this.slope = ((a1.y - a0.y) / (Math.hypot(a1.x - a0.x, a1.z - a0.z) || 1)) * facing
    this.part = here.q.ground !== 'tile' ? here.q.ground : this.slope > 0.15 ? 'up' : here.q.lean || Math.abs(steer) > 0.6 ? 'bend' : 'flat'
    this.log[this.part].time += dt; this.log[this.part].way += Math.abs(this.v) * dt
    const steep = Math.hypot(1, this.slope), holds = (r.grip * (grip ? 1 : HOLDS[here.q.ground]) * r.kg * G) / steep
    this.load = ((r.loss[grip ? 'tile' : here.q.ground] + Math.max(0, this.slope / steep)) * G * r.kg) / Math.min(push, holds)
    this.slips = holds < push
    this.still = Math.abs(gas) > 0.3 && Math.abs(this.v) < 0.15 ? this.still + dt : Math.abs(this.v) > 0.3 ? 0 : this.still
    if (!flying) {
      const way = Math.sign(gas), want = Math.abs(gas) * top
      // motor: full force standing still, none at top speed; backwards or against the motion = brake
      const k = (this.v * way) / (want || 1)
      const pull = way ? way * Math.min(holds, push * Math.max(-1, Math.min(1, r.hold && k > 0 && k <= 1 ? r.hold / k : 1 - k))) : 0
      const drag = (r.loss[grip ? 'tile' : here.q.ground] + (lies ? 0.5 : way ? 0 : 0.14)) * G
      let a = pull / r.kg - (this.slope / Math.hypot(1, this.slope)) * G
      a -= Math.sign(this.v) * Math.min(drag, Math.abs(this.v) / dt + Math.abs(a))
      this.v += a * dt
      const before = this.yaw
      this.yaw += steer * ((r.turn * Math.PI) / 180) * (0.75 + 0.25 * Math.min(1, Math.abs(this.v))) * (this.v < -0.1 ? -1 : 1) * dt + this.spin * dt
      this.spin *= Math.exp(-6 * dt)
      // turning leaves the old motion pointing sideways; the tyres eat it as fast as their grip allows
      const turned = this.yaw - before, v = this.v
      this.v = v * Math.cos(turned) + this.slide * Math.sin(turned) * -1
      this.slide = this.slide * Math.cos(turned) - v * Math.sin(turned)
      this.slide -= here.q.lean * facing * G * dt // the lean pulls down, towards the inside of the bend
      const hold = r.side * (grip ? 1.5 : 1) * HOLDS[here.q.ground] * G * dt
      this.slide -= Math.sign(this.slide) * Math.min(Math.abs(this.slide), hold)
    }
    const [sn, cs] = [Math.sin(this.yaw), Math.cos(this.yaw)]
    this.x += (sn * this.v + cs * this.slide) * dt
    this.z += (cs * this.v - sn * this.slide) * dt
    let now = T.find(this.x, this.z, here.i)
    const edge = now.q.w / 2 - HALF
    if (Math.abs(now.lat) > edge) {
      const side = Math.sign(now.lat), over = Math.abs(now.lat) - edge, lx = now.q.tz * side, lz = -now.q.tx * side
      this.x -= lx * over; this.z -= lz * over
      let vx = sn * this.v + cs * this.slide, vz = cs * this.v - sn * this.slide
      const out = vx * lx + vz * lz
      if (out > 0) { vx -= lx * out * 1.25; vz -= lz * out * 1.25; if (out > 0.8) this.events.push('hit') }
      const rub = 1 - 0.9 * dt
      this.v = (vx * sn + vz * cs) * rub; this.slide = (vx * cs - vz * sn) * rub
      now = T.find(this.x, this.z, now.i)
    }
    // up and down: follows the road, leaves it where the road drops faster than it falls
    const fall = this.vy - FALL * dt, y = this.y + fall * dt
    if (y <= now.y) {
      if (this.air > 0.18) { this.events.push('land'); this.v *= 0.93 }
      this.vy = Math.max(-4, Math.min(4, (now.y - this.y) / dt)); this.y = now.y; this.air = 0
    } else { this.y = y; this.vy = fall; this.air += dt }
    let d = now.i - this.i
    if (d > N / 2) d -= N
    if (d < -N / 2) d += N
    this.total += d; this.i = now.i
    for (const p of this.picks) {
      if (p.gone) continue
      let near = Math.abs(p.i - this.i); near = Math.min(near, N - near)
      if (near > 90) continue
      const e = Math.hypot(p.x - this.x, p.z - this.z), reach = p.kind === 'coin' && this.power.magnet > 0 ? 1.7 : 0.42
      if (e > reach || p.y - this.y > 1) continue
      p.gone = true
      if (p.kind === 'coin') { this.coins++; this.events.push('coin') } else { this.power[p.kind] = LASTS[p.kind]; this.events.push('item') }
    }
    this.passLine()
  }
  private passLine() {
    const T = this.track
    if (this.total >= N * this.lap) {
      this.laps.push(this.time - this.laps.reduce((a, b) => a + b, 0))
      if (this.lap === T.map.laps) { this.done = true; this.events.push('end') } else { this.lap++; this.fill(); this.events.push('lap') }
    }
  }
}

/** Robots bump: each is a round body, the heavier one gives way less, and a robot with its weight up high or its wheels close
 *  together rocks or falls over (owner 1 Jan 2027). Call once per step, after all moved. */
const BODY = 0.19, BOUNCE = 0.35
export function bump(all: Race[]) {
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
    const p = all[a], q = all[b]
    if (p.done || q.done || Math.abs(p.y - q.y) > 0.3) continue // finished, or one on the bridge above
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz)
    if (d >= BODY * 2) continue
    const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, sum = p.robot.kg + q.robot.kg, over = BODY * 2 - d
    p.x -= nx * over * (q.robot.kg / sum); p.z -= nz * over * (q.robot.kg / sum)
    q.x += nx * over * (p.robot.kg / sum); q.z += nz * over * (p.robot.kg / sum)
    const P = p.going, Q = q.going, close = (P[0] - Q[0]) * nx + (P[1] - Q[1]) * nz
    if (close <= 0) continue
    const hit = ((1 + BOUNCE) * close * p.robot.kg * q.robot.kg) / sum
    for (const [o, was, way] of [[p, P, -1], [q, Q, 1]] as const) {
      const by = (way * hit) / o.robot.kg, s = Math.sin(o.yaw), c = Math.cos(o.yaw)
      o.going = [was[0] + nx * by, was[1] + nz * by]
      o.knock((nx * s + nz * c) * by, (nx * c - nz * s) * by, -way * (nx * s + nz * c))
    }
    if (close > 0.5) { p.events.push('hit'); q.events.push('hit') }
  }
}

/** Simple driver: aims at the road ahead, slows for bends. Used for tests and as the example run. */
export function autopilot(r: Race): [number, number] {
  const ahead = (m: number) => { let i = r.i, left = m; while (left > 0) { const a = r.track.spot(i), b = r.track.spot(++i); left -= Math.hypot(b.x - a.x, b.z - a.z) } return r.track.spot(i) }
  const turnTo = (q: { x: number; z: number }) => { let a = Math.atan2(q.x - r.x, q.z - r.z) - r.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }
  const near = ahead(0.9 + Math.abs(r.v) * 0.25), side = r.lane * 0.6 * (near.w / 2 - 0.35)
  const a = turnTo({ x: near.x + near.tz * side, z: near.z - near.tx * side }), far = Math.abs(turnTo(ahead(1 + Math.abs(r.v) * 0.8)))
  return [Math.max(0.45, 1 - Math.max(0, far - 0.35) * 0.9), Math.max(-1, Math.min(1, a * 3.2))]
}
