// lib/vex/game/track.ts — the road of a map, cut into spots: where a robot is on it, how high it is there, what it drives on.

import { CatmullRomCurve3, Vector3 } from 'three'
import type { Ground, GameMap } from './maps'

/** spots the road is cut into */
export const SPOTS = 1800
const N = SPOTS

export interface Spot { x: number; y: number; z: number; tx: number; tz: number; w: number; s: number; ground: Ground; bridge: boolean; lean: number }

export class Track {
  spots: Spot[] = []
  length = 0
  constructor(public map: GameMap) {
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
