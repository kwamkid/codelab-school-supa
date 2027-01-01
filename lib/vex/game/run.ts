// lib/vex/game/run.ts — one player's race: laps, time, coins, stars, and what the robot was slow at. The rules of the race are
// here and only here; another kind of game (targets, missions) gets its own file beside it with the same body and drivers.

import { Body, type Part } from './body'
import type { Act } from './drivers'
import { layOut, pickUp, Powers, type Pick } from './picks'
import type { Racer } from './racer'
import type { Track } from './track'

export const TOW_COSTS = 10
const PARTS: Part[] = ['flat', 'up', 'bend', 'rough', 'sand']

export class Run {
  body: Body
  powers = new Powers()
  picks: Pick[]
  time = 0; coins = 0; lap = 1; tows = 0; done = false
  laps: number[] = []
  events: ('coin' | 'item' | 'lap' | 'end')[] = []
  /** per part: seconds, metres (game), to compare with the robot's own top speed */
  log = Object.fromEntries(PARTS.map((p) => [p, { time: 0, way: 0 }])) as Record<Part, { time: number; way: number }>

  constructor(readonly track: Track, racer: Racer, public lane = 0) {
    this.body = new Body(track, racer, lane)
    this.picks = layOut(track)
  }
  get allCoins() { return this.track.map.coins.reduce((a, c) => a + c.n, 0) * this.track.map.laps }
  get score() { return this.coins * 10 + (this.done ? Math.max(0, Math.round((this.track.map.par * 1.5 - this.time) * 10)) : 0) }
  get stars() { return this.done ? 1 + +(this.time <= this.track.map.par) + +(this.coins >= this.allCoins * 0.7) : 0 }
  get stuck() { return this.body.still > 2 && !this.done }
  /** % of its own top speed it reached there */
  rate(p: Part) { return Math.min(100, Math.round((this.log[p].way / Math.max(0.01, this.log[p].time) / this.body.robot.top) * 100)) }

  step(act: Act, dt: number) {
    if (this.done) return
    const { body, powers } = this
    if (act.help && this.stuck) { body.tow(); this.time += TOW_COSTS; this.tows++ }
    this.time += dt
    powers.tick(dt)
    body.boost = powers.boost
    const way = Math.abs(body.v) * dt
    body.step(act.gas, act.steer, dt)
    this.log[body.part].time += dt; this.log[body.part].way += way
    for (const { kind } of pickUp(this.picks, body, powers.pull)) {
      if (kind === 'coin') { this.coins++; this.events.push('coin') } else { powers.take(kind); this.events.push('item') }
    }
    if (body.total < this.track.n * this.lap) return
    this.laps.push(this.time - this.laps.reduce((a, b) => a + b, 0))
    if (this.lap === this.track.map.laps) { this.done = true; this.events.push('end'); return }
    this.lap++
    this.picks = layOut(this.track)
    this.events.push('lap')
  }
}

/** Quickest first; who is still driving by how far they got. */
export const byPlace = (a: Run, b: Run) => (a.done && b.done ? a.time - b.time : +b.done - +a.done || b.body.total - a.body.total)
