// lib/vex/import-mend.ts — second look at what matchTree() did not know, for files that are one flat heap of solids.
// 1. A motor, brain or wheel comes as loose shells, caps and screws. The biggest solid of it is laid on the skin of each library part
//    of about that size; when all solids in that box together make up the part, they are that part (with its own colours).
// 2. What lies inside a round shape (rollers and their pins in an omni wheel) belongs to it.

import { Vector3 } from 'three'
import type { MatchResult, OwnShape } from './import-match'
import type { VexPart } from './parts'
import { boxSize, fitPart, QUARTERS, samples, shapeOf, sigGap, Surface, targetOf, type Pose, type Target, type Tris } from './shape'

const MADE_OF_MANY = /^(electronics|pneumatic|wheel)$/
/** mm two boxes may differ */
const SAME = 0.9
/** mm between skins that lie on each other: CAD of the same part is drawn more or less finely */
const SKIN = 0.6
/** share of the library part's skin that has to be there */
const ENOUGH = 0.6
/** this many equal pieces in a round shape: rollers of an omni wheel */
const ROLLERS = 8
export const OMNI = 'Omni Wheel'

interface Piece {
  kind: number
  /** place in the copies of its kind */
  no: number
  pose: Pose
}
const joined = (list: Tris[]) => {
  const out = new Float32Array(list.reduce((s, x) => s + x.length, 0))
  let at = 0
  for (const x of list) {
    out.set(x, at)
    at += x.length
  }
  return out
}
const moved = (t: Tris, { p, q }: Pose) => {
  const out = new Float32Array(t.length)
  const v = new Vector3()
  for (let i = 0; i < t.length; i += 3) v.fromArray(t, i).applyQuaternion(q).add(p).toArray(out, i)
  return out
}
/** b as seen from a */
const seen = (a: Pose, b: Pose): Pose => {
  const inv = a.q.clone().invert()
  return { q: inv.clone().multiply(b.q), p: b.p.clone().sub(a.p).applyQuaternion(inv) }
}
const after = (a: Pose, b: Pose): Pose => ({ q: a.q.clone().multiply(b.q), p: b.p.clone().applyQuaternion(a.q).add(a.p) })

/** Round shapes take in what lies inside them. */
function gather(own: OwnShape[]): OwnShape[] {
  let pieces: Piece[] = own.flatMap((o, kind) => o.copies.map((pose, no) => ({ kind, no, pose })))
  const bulk = (k: number) => own[k].size[0] * own[k].size[1] * own[k].size[2]
  const order = own.map((_, i) => i).sort((a, b) => bulk(b) - bulk(a))
  const made: OwnShape[] = []
  for (const kind of order) {
    const { size, solids, name, sig } = own[kind]
    const [a, b, c] = [...size].sort((x, y) => y - x)
    if (a < 25 || a - b > 1.5 || c > 60 || c < 5) continue
    const groups = new Map<string, OwnShape>()
    for (const host of pieces.filter((x) => x.kind === kind)) {
      const heap = within(pieces, host.pose, size, 0.5, host).filter((x) => bulk(x.kind) < bulk(kind) / 4)
      if (!heap.length) continue
      const count = new Map<number, number>()
      heap.forEach((x) => count.set(x.kind, (count.get(x.kind) ?? 0) + 1))
      const key = Array.from(count).sort((x, y) => x[0] - y[0]).join(';')
      pieces = pieces.filter((x) => x !== host && !heap.includes(x))
      const known = groups.get(key)
      if (known) {
        known.copies.push(host.pose)
        continue
      }
      const all = [...solids, ...heap.flatMap((x) => own[x.kind].solids.map((s) => ({ ...s, tris: moved(s.tris, seen(host.pose, x.pose)) })))]
      const tris = joined(all.map((s) => s.tris))
      const shape: OwnShape = {
        name: Math.max(...Array.from(count.values())) >= ROLLERS ? OMNI : name, solids: all, copies: [host.pose],
        sig: shapeOf(tris)?.sig ?? sig, size: boxSize(tris).toArray() as [number, number, number],
      }
      groups.set(key, shape)
      made.push(shape)
    }
  }
  const left = own.map((o, kind) => ({ ...o, copies: pieces.filter((x) => x.kind === kind).map((x) => x.pose) })).filter((o) => o.copies.length)
  return [...made, ...left]
}

/** Pieces whose middle lies in a box around `at`. */
const within = (pieces: Piece[], at: Pose, box: number[], room: number, but?: Piece) => pieces.filter((x) => {
  if (x === but) return false
  const { p } = seen(at, x.pose)
  return Math.abs(p.x) < box[0] / 2 + room && Math.abs(p.y) < box[1] / 2 + room && Math.abs(p.z) < box[2] / 2 + room
})

/** The same shape drawn anew every time (a robot modelled as one body): one kind with several copies again. */
async function same(own: OwnShape[], rest?: () => Promise<void>): Promise<OwnShape[]> {
  const out: { shape: OwnShape; box: number[]; target: Target }[] = []
  for (const shape of own) {
    await rest?.()
    const box = [...shape.size].sort((a, b) => b - a)
    const target = targetOf(joined(shape.solids.map((s) => s.tris)))
    if (!target) continue
    const twin = out.flatMap((o) => {
      if (o.shape.solids.length !== shape.solids.length || sigGap(o.shape.sig, shape.sig) > 1 || box.some((d, i) => Math.abs(d - o.box[i]) > 0.4)) return []
      const fit = fitPart(o.target, target)
      return fit.score > 0.9 ? [{ o, fit }] : []
    })[0]
    if (twin) twin.o.shape.copies.push(...shape.copies.map((c) => after(c, twin.fit)))
    else out.push({ shape: { ...shape, copies: [...shape.copies] }, box, target })
  }
  return out.map((o) => o.shape)
}

export async function mend(own: OwnShape[], parts: VexPart[], load: (p: VexPart) => Promise<Tris>, rest?: () => Promise<void>): Promise<MatchResult> {
  const first = await assemble(await same(own, rest), parts, load, rest)
  const second = await assemble(gather(first.own), parts, load, rest)
  return { found: [...first.found, ...second.found], own: second.own }
}

async function assemble(own: OwnShape[], parts: VexPart[], load: (p: VexPart) => Promise<Tris>, rest?: () => Promise<void>): Promise<MatchResult> {
  const found: MatchResult['found'] = []
  const tris = own.map((o) => joined(o.solids.map((s) => s.tris)))
  let pieces: Piece[] = own.flatMap((o, kind) => o.copies.map((pose, no) => ({ kind, no, pose })))
  const bulk = (k: number) => own[k].size[0] * own[k].size[1] * own[k].size[2]
  const order = own.map((_, i) => i).sort((a, b) => bulk(b) - bulk(a))
  const skins = new Map<string, { points: Vector3[]; surface: Surface; box: Vector3 }>()

  for (const kind of order) {
    const size = own[kind].size
    if (Math.max(...size) < 25 || !pieces.some((x) => x.kind === kind)) continue
    const mine = [...size].sort((a, b) => b - a)
    const alike = parts.filter((p) => {
      if (!MADE_OF_MANY.test(p.c) || mine.some((d, i) => d > p.dim[i] + SAME)) return false
      const left = [...p.dim]
      return mine.filter((d) => {
        const at = left.findIndex((x) => Math.abs(x - d) < SAME)
        if (at >= 0) left.splice(at, 1)
        return at >= 0
      }).length >= 2
    })
    if (!alike.length) continue
    const points = samples(tris[kind], 120)
    const v = new Vector3()
    let best: { part: VexPart; pose: Pose; score: number } | null = null
    const first = pieces.find((x) => x.kind === kind)!
    for (const part of alike) {
      await rest?.()
      if (!skins.has(part.id)) {
        const t = await load(part).catch(() => null)
        if (!t) continue
        skins.set(part.id, { points: samples(t, 260), surface: new Surface(t, 1.5), box: boxSize(t) })
      }
      const skin = skins.get(part.id)!
      const ways: { pose: Pose; score: number }[] = []
      for (const q of QUARTERS) {
        const s = skin.box.clone().applyQuaternion(q)
        const room = [Math.abs(s.x) - size[0], Math.abs(s.y) - size[1], Math.abs(s.z) - size[2]]
        if (room.some((r) => r < -SAME)) continue
        const [xs, ys, zs] = room.map((r) => (r < SAME ? [0] : [-r / 2, 0, r / 2]))
        const inv = q.clone().invert()
        for (const x of xs) for (const y of ys) for (const z of zs) {
          const pose = { q, p: new Vector3(x, y, z) }
          const on = points.filter((p) => skin.surface.near(v.copy(p).sub(pose.p).applyQuaternion(inv)) < SKIN).length
          ways.push({ pose, score: on / points.length })
        }
      }
      ways.sort((a, b) => b.score - a.score)
      // a whole wheel may be turned any way around its axle
      if (part.c === 'wheel' && mine.every((d, i) => Math.abs(d - part.dim[i]) < 1.5)) {
        const [a, b] = [targetOf(await load(part)), targetOf(tris[kind])]
        if (a && b) ways.unshift({ pose: fitPart(a, b), score: 1 })
      }
      for (const { pose } of ways.slice(0, 6)) {
        const at = after(first.pose, pose)
        const heap = within(pieces, at, skin.box.toArray(), 1)
        const body = new Surface(joined(heap.map((x) => moved(tris[x.kind], seen(at, x.pose)))), 1.5)
        const score = skin.points.filter((p) => body.near(p) < SKIN).length / skin.points.length
        if (score >= ENOUGH && score > (best?.score ?? 0)) best = { part, pose, score }
      }
    }
    if (!best) continue
    const { part, pose } = best
    const box = skins.get(part.id)!.box.toArray()
    for (const x of pieces.filter((y) => y.kind === kind)) {
      if (!pieces.includes(x)) continue
      const at = after(x.pose, pose)
      const gone = new Set(within(pieces, at, box, 1))
      pieces = pieces.filter((y) => !gone.has(y))
      found.push({ part, pose: at })
    }
  }

  const left = own.map((o, kind) => ({ ...o, copies: pieces.filter((x) => x.kind === kind).map((x) => x.pose) })).filter((o) => o.copies.length)
  return { found, own: left }
}
