// lib/vex/game/drivers.ts — who drives a robot. Every driver gives the same thing each step, so the game never knows whether it is
// a child, the computer, somebody far away, or (later) a block program.

import type { Body } from './body'
import type { Run } from './run'

export interface Act {
  /** -1 … 1 */
  gas: number
  /** 1 = left */
  steer: number
  /** stuck: carry me past this */
  help?: boolean
}
export interface Driver { act: (run: Run, dt: number) => Act }

/** Keys or buttons: all or nothing, so the steering moves over in a tenth of a second. */
export class HandDriver implements Driver {
  held = { gas: 0, steer: 0 }
  private steer = 0
  private help = false
  askHelp() { this.help = true }
  act(_: Run, dt: number): Act {
    this.steer += Math.max(-10 * dt, Math.min(10 * dt, this.held.steer - this.steer))
    const { help } = this
    this.help = false
    return { gas: this.held.gas, steer: this.steer, help }
  }
}

/** Simple driver: aims at the road ahead, slows for bends. */
export function autopilot(r: Body, lane: number): [number, number] {
  const ahead = (m: number) => { let i = r.i, left = m; while (left > 0) { const a = r.track.spot(i), b = r.track.spot(++i); left -= Math.hypot(b.x - a.x, b.z - a.z) } return r.track.spot(i) }
  const turnTo = (q: { x: number; z: number }) => { let a = Math.atan2(q.x - r.x, q.z - r.z) - r.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }
  const near = ahead(0.9 + Math.abs(r.v) * 0.25), side = lane * 0.6 * (near.w / 2 - 0.35)
  const a = turnTo({ x: near.x + near.tz * side, z: near.z - near.tx * side }), far = Math.abs(turnTo(ahead(1 + Math.abs(r.v) * 0.8)))
  return [Math.max(0.45, 1 - Math.max(0, far - 0.35) * 0.9), Math.max(-1, Math.min(1, a * 3.2))]
}

export class ComputerDriver implements Driver {
  act(run: Run): Act {
    const [gas, steer] = autopilot(run.body, run.lane)
    return { gas, steer, help: run.body.still > 3 }
  }
}
