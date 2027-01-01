// lib/vex/game/body.ts — one robot on the road as pure maths: motors, grip, slopes, rocking and falling. Knows no rules and no
// drawing, so the same code runs in the browser, in node (scripts/check-game.mjs) and later in the room's referee.

import { HOLDS, type Racer } from './racer'
import { SPOTS, type Track } from './track'

const G = 9.81
/** falls a little faster than in real life: short jumps are easier to steer */
const FALL = 12
const N = SPOTS
/** a robot is this wide from its middle, m */
const HALF = 0.2
/** fixed step, s */
export const STEP = 1 / 120
/** lying on its side after a hard hit, then nobody can knock it over again for a moment, s */
const DOWN = 2, SAFE = 2
/** Change of speed that knocks a robot over: its centre of gravity has to be lifted over the edge of the wheels.
 *  The 2 and 0.1 m are picked so that only tall, narrow robots fall in an everyday bump. */
export const tipsAt = (steady: number) => 2 * Math.sqrt(2 * G * 0.1 * (Math.hypot(1, steady) - 1))

/** What the robot is going through, for the signs and the lesson afterwards. */
export type Part = 'flat' | 'up' | 'bend' | 'rough' | 'sand'
/** What items and gear change for a while, 1 = nothing. `sure` = every ground holds and rolls like tiles. */
export interface Boost { speed: number; force: number; side: number; sure: boolean }
export const NO_BOOST: Boost = { speed: 1, force: 1, side: 1, sure: false }

export class Body {
  boost: Boost = NO_BOOST
  part: Part = 'flat'
  /** share of the force it has that slope and ground take, 1 = stands still */
  load = 0
  /** the wheels slip before the motors are out of force */
  slips = false
  /** seconds it has been trying without getting anywhere */
  still = 0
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
  /** spots driven since the start */
  total = 0
  events: ('hit' | 'land' | 'fall')[] = []
  slope = 0
  constructor(public track: Track, public robot: Racer, lane = 0) {
    const q = track.spots[0], at = track.place(0, lane)
    this.i = 0; this.x = at.x; this.z = at.z; this.y = q.y; this.yaw = Math.atan2(q.tx, q.tz)
  }
  /** speed over the ground [x, z] */
  get going(): [number, number] { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [s * this.v + c * this.slide, c * this.v - s * this.slide] }
  set going([x, z]) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.v = x * s + z * c; this.slide = x * c - z * s }

  /** Carried past what it cannot climb or cross: nobody is left standing on the hill. */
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
    const r = this.robot, T = this.track
    this.down = Math.max(0, this.down - dt); this.safe = Math.max(0, this.safe - dt); this.shake = Math.max(0, this.shake - dt * 0.9)
    const lies = this.down > 0
    if (lies) { gas = 0; steer = 0 } else { gas *= 1 - 0.5 * this.shake; steer *= 1 - 0.6 * this.shake }
    const here = T.find(this.x, this.z, this.i), { boost } = this, grip = boost.sure, flying = this.y > here.y + 0.03
    const top = r.top * boost.speed, push = r.push * boost.force
    const a0 = T.spot(here.i - 6), a1 = T.spot(here.i + 6), facing = Math.sin(this.yaw) * here.q.tx + Math.cos(this.yaw) * here.q.tz
    this.slope = ((a1.y - a0.y) / (Math.hypot(a1.x - a0.x, a1.z - a0.z) || 1)) * facing
    this.part = here.q.ground !== 'tile' ? here.q.ground : this.slope > 0.15 ? 'up' : here.q.lean || Math.abs(steer) > 0.6 ? 'bend' : 'flat'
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
      const hold = r.side * boost.side * HOLDS[here.q.ground] * G * dt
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
  }
}
