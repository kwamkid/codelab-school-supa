// lib/vex/snap.ts — how VEX parts join, as pure maths (no scene, no DOM). Fitting parts together happens in VEX Builder (repo vex-builder).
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

/** Orientation that lays the thinnest side flat, so a part shows its face when it is picked up. */
export function restingQuat([x, y, z]: number[]): Quaternion {
  const q = new Quaternion()
  if (z <= x && z <= y) return q.setFromAxisAngle(AXES[0], -Math.PI / 2)
  if (x < y && x < z) return q.setFromAxisAngle(AXES[2], Math.PI / 2)
  return q
}
