// lib/vex/snap.ts — how VEX parts join, as pure maths (no scene, no DOM). Used by components/vex/builder/engine.ts.
// Every GLB carries its joints in scene.extras.snap, mm, part centred on the origin:
//   [kind, x,y,z, nx,ny,nz, r, o, l]
//   0 round hole · 1 square hole : p = seat plane, n = outward, o = depth of the seat below the outer face, l = blind depth (0 = through)
//   2 peg                        : p = collar face, n = towards the tip, l = length
//   3 axle                       : p = middle, n = axis, r = half the square, l = full length
//   4 centre bore (loose, any axle that fits) · 5 ring centre (tyre ↔ hub)
//   6 dock (battery ↔ brain, battery ↔ clip): r = pair number, + on one side and - on the other, o = turn that looks the same
//     (degrees), l = how far the partner can sit along u, then ux,uy,uz. These rows live in extra-joints.ts, not in the GLB.

import { Quaternion, Vector3 } from 'three'
import type { PartSystem } from './parts'

export type Family = 'iq' | 'v5' // IQ and GO share the pitch and the pins
export const familyOf = (s: PartSystem): Family => (s === 'v5' ? 'v5' : 'iq')

export interface Joint {
  k: number
  p: Vector3
  n: Vector3
  /** reference direction across n: keeps square shafts and beams parallel to what they join */
  u: Vector3
  r: number
  o: number
  l: number
  f: Family
}
export type JoinMode = 'peg' | 'axle' | 'ring' | 'flush' | 'dock'

/** Half a layer; slides move by this much. */
export const SLIDE_STEP: Record<Family, number> = { iq: 3.175, v5: 1.5875 }
const TOL = 0.35
/** A part dragged this close (mm) jumps in. Touching faces pull less: they are everywhere. */
const PULL: Record<JoinMode, number> = { peg: 4, axle: 4, ring: 6, dock: 10, flush: 2 }
/** An IQ/GO pin collar sinks this deep into each part, whatever the CAD shows: two layers always end up 6.35 apart. */
const COLLAR = 0.89
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]

export function parseJoints(raw: number[][] | undefined, f: Family): Joint[] {
  return (raw || []).map(([k, x, y, z, nx, ny, nz, r, o, l, ...side]) => {
    const n = new Vector3(nx, ny, nz).normalize()
    const axis = AXES.reduce((a, b) => (Math.abs(b.dot(n)) < Math.abs(a.dot(n)) - 1e-3 ? b : a))
    const u = side.length ? new Vector3(...side) : axis.clone().addScaledVector(n, -axis.dot(n)).normalize()
    return { k, p: new Vector3(x, y, z), n, u, r, o: f === 'iq' && k === 0 && r > 1.9 ? COLLAR : o || 0, l: l || 0, f }
  })
}

export function moveJoint(j: Joint, p: Vector3, q: Quaternion): Joint {
  return { ...j, p: j.p.clone().applyQuaternion(q).add(p), n: j.n.clone().applyQuaternion(q), u: j.u.clone().applyQuaternion(q) }
}

const isHole = (j: Joint) => j.k === 0 || j.k === 1
const takesAxle = (j: Joint) => isHole(j) || j.k === 4

/** How two joints go together, or null. Order does not matter. */
export function joinMode(a: Joint, b: Joint): JoinMode | null {
  if (a.f !== b.f) return null
  if (a.k > b.k) [a, b] = [b, a]
  // V5 threads: motors, nuts … are drawn with the hole of the thread's core, up to 0.7 narrower than the screw
  if (isHole(a) && b.k === 2) return b.r <= a.r + (a.f === 'v5' && a.k === 0 ? 0.72 : 0.35) && b.r >= a.r * 0.7 ? 'peg' : null
  if (b.k === 3 && takesAxle(a)) return b.r <= a.r + 0.1 && a.r <= b.r * 1.6 ? 'axle' : null
  if (a.k === 2 && b.k === 4) return a.f === 'v5' && a.r <= b.r * 1.45 ? 'peg' : null // spacers and wheels on screws
  if (a.k === 3 && b.k === 4) return a.r <= b.r + 0.1 ? 'axle' : null
  if (a.k === 5 && b.k === 5) return 'ring'
  if (a.k === 6 || b.k === 6) return a.k === b.k && a.r === -b.r ? 'dock' : null
  if (isHole(a) && isHole(b)) return 'flush'
  return null
}

/** Ends of the stretch a pointer can touch to mean this joint. */
export function jointSegment(j: Joint): [Vector3, Vector3] {
  if (j.k === 2) return [j.p.clone(), j.p.clone().addScaledVector(j.n, j.l)]
  if (j.k === 3) return [j.p.clone().addScaledVector(j.n, -j.l / 2), j.p.clone().addScaledVector(j.n, j.l / 2)]
  if (j.k === 6) return [j.p.clone().addScaledVector(j.u, -j.l / 2), j.p.clone().addScaledVector(j.u, j.l / 2)]
  const p = j.p.clone().addScaledVector(j.n, j.o)
  return [p, p.clone()]
}

/** Position of `p` along the line (o, n), or null when it is off the line. */
function along(p: Vector3, o: Vector3, n: Vector3): number | null {
  const d = p.clone().sub(o)
  const t = d.dot(n)
  return d.lengthSq() - t * t < TOL * TOL ? t : null
}

/** From where `a` meets to where it should meet `b`, leaving out the way it may slide. */
function dockGap(a: Joint, b: Joint): Vector3 {
  const d = b.p.clone().sub(a.p)
  const [u, half] = a.l > b.l ? [a.u, a.l / 2] : [b.u, b.l / 2]
  return d.addScaledVector(u, -clamp(d.dot(u), -half, half))
}

/** Two docks lie the same way round, or turned by a step that looks the same. */
function sameTurn(a: Joint, b: Joint) {
  const step = (Math.max(a.o, b.o, 1) * Math.PI) / 180
  const angle = Math.acos(clamp(a.u.dot(b.u), -1, 1))
  const over = angle - Math.round(angle / step) * step
  return Math.abs(over) < 0.045 || Math.abs(a.u.dot(b.u)) > 0.999
}

/** How far a part has to jump for its joint to meet one it is already close to (dragging along an arrow), or null. */
export function pullIn(mine: Joint, other: Joint): Vector3 | null {
  const mode = joinMode(mine, other)
  if (!mode) return null
  const dot = mine.n.dot(other.n)
  if (mode === 'axle' || mode === 'ring' ? Math.abs(dot) < 0.999 : dot > -0.999) return null
  let gap: Vector3
  if (mode === 'dock') {
    if (!sameTurn(mine, other)) return null
    gap = dockGap(mine, other)
  } else if (mode === 'flush') {
    gap = jointSegment(other)[0].sub(jointSegment(mine)[0])
  } else {
    gap = other.p.clone().sub(mine.p)
    const rod = mode === 'ring' ? null : [mine, other].find((j) => j.k === (mode === 'peg' ? 2 : 3))!
    if (rod && (mode === 'axle' || gap.length() > PULL.peg)) {
      // on the rod already: only line up with it
      const t = gap.dot(rod.n) * (rod === mine ? 1 : -1)
      if (mode === 'peg' ? t < 0 || t > rod.l : Math.abs(t) > rod.l / 2) return null
      gap.addScaledVector(rod.n, -gap.dot(rod.n))
    }
  }
  return gap.length() <= PULL[mode] ? gap : null
}

/** Are these two world joints joined right now? */
export function isJoined(a: Joint, b: Joint): boolean {
  const mode = joinMode(a, b)
  if (!mode) return false
  if (a.k > b.k) [a, b] = [b, a]
  const dot = a.n.dot(b.n)
  if (Math.abs(dot) < 0.999) return false
  if (mode === 'flush') return dot < 0 && jointSegment(a)[0].distanceTo(jointSegment(b)[0]) < TOL
  if (mode === 'ring') return a.p.distanceTo(b.p) < TOL
  if (mode === 'dock') return dot < 0 && sameTurn(a, b) && dockGap(a, b).length() < TOL
  if (mode === 'peg') {
    const [peg, hole] = a.k === 2 ? [a, b] : [b, a]
    const t = along(hole.p, peg.p, peg.n)
    return t !== null && t > -TOL && t < peg.l + TOL
  }
  const [axle, hole] = a.k === 3 ? [a, b] : [b, a]
  const t = along(hole.p, axle.p, axle.n)
  return t !== null && Math.abs(t) < axle.l / 2 + TOL
}

export interface JoinInput {
  /** world joint already in the model */
  target: Joint
  /** joint of the part being placed, in its own space */
  ghost: Joint
  /** orientation the user holds the part in; the result stays as close to it as possible */
  base: Quaternion
  /** extra turn around the joint, degrees */
  roll: number
  /** steps along the joint */
  slide: number
  /** where along an axle the pointer is (mm from its middle) */
  at?: number
  /** world joints near the target: a pin that already holds a beam takes the next one on top */
  near?: Joint[]
}

export interface Pose {
  p: Vector3
  q: Quaternion
  mode: JoinMode
}

/** Direction the ghost joint has to face. */
export function wantedDir(target: Joint, mode: JoinMode, current: Vector3): Vector3 {
  const back = target.n.clone().negate()
  if (mode === 'peg' || mode === 'flush' || mode === 'dock') return back
  return current.dot(target.n) > 0 ? target.n.clone() : back
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function solveJoin({ target, ghost, base, roll, slide, at = 0, near = [] }: JoinInput): Pose | null {
  const mode = joinMode(target, ghost)
  if (!mode) return null
  const current = ghost.n.clone().applyQuaternion(base)
  const dir = wantedDir(target, mode, current)
  const q = new Quaternion().setFromUnitVectors(current, dir).multiply(base)

  // Square up with the target, then the user's turn
  const u = ghost.u.clone().applyQuaternion(q)
  const angle = Math.atan2(u.clone().cross(target.u).dot(dir), u.dot(target.u))
  const same = mode === 'dock' ? Math.max(target.o, ghost.o) : 90
  const quarter = (same * Math.PI) / 180
  const turn = angle - Math.round(angle / quarter) * quarter + ((mode === 'dock' ? Math.round(roll / 90) * same : roll) * Math.PI) / 180
  q.premultiply(new Quaternion().setFromAxisAngle(dir, turn)).normalize()

  const step = SLIDE_STEP[target.f]
  const point = target.p.clone()
  if (mode === 'dock') {
    if (target.l) point.addScaledVector(target.u, clamp((Math.round(at / step) + slide) * step, -target.l / 2, target.l / 2))
    else if (ghost.l) point.addScaledVector(target.u, clamp(slide * step, -ghost.l / 2, ghost.l / 2))
  } else if (mode === 'flush') {
    point.addScaledVector(target.n, target.o + ghost.o)
  } else if (mode === 'peg' && target.k === 2) {
    let t = 0
    for (const j of near) {
      if (!takesAxle(j) || j.n.dot(target.n) < 0.999 || !isJoinedPeg(j, target)) continue
      t = Math.max(t, jointSegment(j)[0].sub(target.p).dot(target.n) + ghost.o)
    }
    point.addScaledVector(target.n, clamp(t + slide * step, 0, Math.max(t, target.l)))
  } else if (mode === 'peg') {
    point.addScaledVector(target.n, clamp(slide * step, 0, ghost.l))
  } else if (mode === 'axle') {
    // outer faces sit on the layer grid, not the sunk seats
    if (target.k === 3) point.addScaledVector(dir, -ghost.o).addScaledVector(target.n, clamp((Math.round(at / step) + slide) * step, -target.l / 2, target.l / 2))
    else point.addScaledVector(target.n, target.o + clamp(slide * step, -ghost.l / 2, ghost.l / 2))
  } else {
    point.addScaledVector(target.n, slide * step)
  }
  return { p: point.sub(ghost.p.clone().applyQuaternion(q)), q, mode }
}

function isJoinedPeg(hole: Joint, peg: Joint) {
  const t = along(hole.p, peg.p, peg.n)
  return t !== null && t > -TOL && t < peg.l + 8 && hole.r * 1.45 >= peg.r
}

const MODE_RANK: Record<JoinMode, number> = { peg: 0, axle: 0, dock: 0, ring: 1, flush: 2 }

/** Distance of the joint's axis from the middle of the part. */
const offCentre = (j: Joint) => j.p.clone().addScaledVector(j.n, -j.p.dot(j.n)).length()

/** The part's joints that fit the target, best first: least turning, real joints before touching faces, then end to end. */
export function rankJoints(target: Joint, joints: Joint[], base: Quaternion): Joint[] {
  const box = [0, 1, 2].map((i) => {
    const v = joints.map((j) => j.p.getComponent(i))
    return Math.max(...v) - Math.min(...v)
  })
  const order = [0, 1, 2].sort((a, b) => box[b] - box[a])
  return joints
    .map((j) => ({ j, mode: joinMode(target, j) }))
    .filter((x): x is { j: Joint; mode: JoinMode } => !!x.mode)
    .map(({ j, mode }) => {
      const cur = j.n.clone().applyQuaternion(base)
      return { j, turn: Math.round(cur.angleTo(wantedDir(target, mode, cur)) / (Math.PI / 4)), rank: MODE_RANK[mode], off: mode === 'axle' ? Math.round(offCentre(j) * 2) : 0 }
    })
    .sort((a, b) => {
      if (a.rank !== b.rank || a.turn !== b.turn) return a.rank - b.rank || a.turn - b.turn
      if (a.off !== b.off) return a.off - b.off // a gear turns on its middle hole
      for (const i of order) {
        const d = a.j.p.getComponent(i) - b.j.p.getComponent(i)
        if (Math.abs(d) > 0.1) return d
      }
      return 0
    })
    .map((x) => x.j)
}

/** Orientation that lays the thinnest side flat, so a part shows its face when it is picked up. */
export function restingQuat([x, y, z]: number[]): Quaternion {
  const q = new Quaternion()
  if (z <= x && z <= y) return q.setFromAxisAngle(AXES[0], -Math.PI / 2)
  if (x < y && x < z) return q.setFromAxisAngle(AXES[2], Math.PI / 2)
  return q
}
