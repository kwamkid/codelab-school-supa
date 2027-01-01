// lib/vex/game/bump.ts — bodies against each other. Whoever decides a game (this computer now, the room's referee later) calls it.

import type { Body } from './body'

/** Robots bump: each is a round body, the heavier one gives way less, and a robot with its weight up high or its wheels close
 *  together rocks or falls over (owner 1 Jan 2027). Call once per step, after all moved. */
const BODY = 0.19, BOUNCE = 0.35
export function bump(all: Body[], gone: (b: Body) => boolean = () => false) {
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
    const p = all[a], q = all[b]
    if (gone(p) || gone(q) || Math.abs(p.y - q.y) > 0.3) continue // finished, or one on the bridge above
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
