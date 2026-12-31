// lib/vex/import-match.ts — a CAD file as a tree of solids → which of our parts each one is, and where it stands.
// Pure: gets the library meshes through `load`. What is not in the library comes back as `own` shapes.
//
// From the top of the tree down: a branch that looks like one of our parts (a motor made of 9 solids) is that part. A sub-assembly in
// which nothing is known stays one piece. The first of several equal solids is searched for, the others follow from sameMesh().

import { Quaternion, Vector3 } from 'three'
import { mend } from './import-mend'
import type { VexPart } from './parts'
import { applyMods, LONGEST, modsId, modsText, noMods, type Mods } from './shape-mods'
import { FIT_TOL, fitBox, fitPart, sameMesh, shapeOf, sigGap, straighten, targetOf, type Pose, type ShapeSig, type Target, type Tris } from './shape'

export interface Solid {
  tris: Tris
  /** '#rrggbb' when the file gives one */
  colour?: string
}
export interface CadNode {
  name: string
  solids: Solid[]
  children: CadNode[]
}

/** A shape that is not in the library. `solids` are turned straight and centred on the origin. */
export interface OwnShape {
  name: string
  solids: Solid[]
  size: [number, number, number]
  sig: ShapeSig
  copies: Pose[]
}
export interface MatchResult {
  found: { part: VexPart; pose: Pose }[]
  own: OwnShape[]
}

const GOOD = 0.88
/** enough when the name in the file is that of the part too */
const GOOD_WITH_NAME = 0.6
/** share of a motor's outside that has to be there when only the box is the same */
const GOOD_BOX = 0.75
/** parts with things inside that some CAD files leave out */
const HOUSED = /^(electronics|pneumatic)$/
const MAX_TRIES = 8
/** where a sawn piece may begin, mm: at the end of the bar, or through / between holes */
const STARTS = [0, 6.35, 3.175, 9.525]
/** a branch with more solids than this is an assembly, not one part */
const MAX_SOLIDS = 90
const PART_NO = /\d{3}-\d{4}(?:-\d{1,4})?/g

const all = (n: CadNode): Solid[] => [...n.solids, ...n.children.flatMap(all)]
export const countSolids = (n: CadNode): number => n.solids.length + n.children.reduce((s, c) => s + countSolids(c), 0)

export function joinTris(solids: Solid[]): Tris {
  if (solids.length === 1) return solids[0].tris
  const out = new Float32Array(solids.reduce((s, x) => s + x.tris.length, 0))
  let at = 0
  for (const s of solids) {
    out.set(s.tris, at)
    at += s.tris.length
  }
  return out
}

export function moveTris(t: Tris, { p, q }: Pose): Tris {
  const out = new Float32Array(t.length)
  const v = new Vector3()
  for (let i = 0; i < t.length; i += 3) v.fromArray(t, i).applyQuaternion(q).add(p).toArray(out, i)
  return out
}

export function boxOf(t: Tris) {
  const low = new Vector3(Infinity, Infinity, Infinity)
  const high = new Vector3(-Infinity, -Infinity, -Infinity)
  const v = new Vector3()
  for (let i = 0; i < t.length; i += 3) {
    v.fromArray(t, i)
    low.min(v)
    high.max(v)
  }
  return { low, high, mid: low.clone().add(high).divideScalar(2), size: high.clone().sub(low) }
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

interface Known {
  tris: Tris
  sig: ShapeSig
  /** null = looked for, not in the library */
  hit: { part: VexPart; pose: Pose } | null
}

export interface MatchOptions {
  parts: VexPart[]
  load: (part: VexPart) => Promise<Tris>
  /** solids done, of all */
  onProgress?: (done: number, total: number) => void
  /** lets the page breathe */
  rest?: () => Promise<void>
}

export async function matchTree(root: CadNode, { parts, load, onProgress, rest }: MatchOptions): Promise<MatchResult> {
  const known: Known[] = []
  const targets = new Map<string, Promise<Target | null>>()
  const target = (part: VexPart) => {
    let t = targets.get(part.id)
    if (!t) targets.set(part.id, (t = load(part).then(targetOf, () => null)))
    return t
  }
  const byNo = new Map<string, VexPart[]>()
  const byName = new Map<string, VexPart[]>()
  const put = (m: Map<string, VexPart[]>, k: string, p: VexPart) => void (m.get(k)?.push(p) ?? m.set(k, [p]))
  for (const p of parts) {
    for (const no of p.pn.match(PART_NO) ?? []) put(byNo, no, p)
    put(byName, plain(p.name), p)
  }
  const named = (name: string) => new Set([...(name.match(PART_NO) ?? []).flatMap((no) => byNo.get(no) ?? []), ...(byName.get(plain(name.replace(PART_NO, ''))) ?? [])])

  /** The library part these solids are. */
  const identify = async (name: string, tris: Tris): Promise<Known['hit']> => {
    const shape = shapeOf(tris)
    if (!shape) return null
    for (const k of known) {
      if (sigGap(k.sig, shape.sig) > 0.2) continue
      const move = sameMesh(k.tris, tris)
      if (!move) continue
      return k.hit && { part: k.hit.part, pose: { q: move.q.clone().multiply(k.hit.pose.q), p: k.hit.pose.p.clone().applyQuaternion(move.q).add(move.p) } }
    }
    const byLabel = named(name)
    const list = parts
      .filter((p) => p.sig)
      .map((p) => ({ p, gap: sigGap(p.sig!, shape.sig), label: byLabel.has(p) }))
      .filter((x) => x.gap < (x.label ? 6 : 1))
      .sort((x, y) => x.gap - (x.label ? 1 : 0) - (y.gap - (y.label ? 1 : 0)))
      .slice(0, MAX_TRIES)
    let hit: Known['hit'] = null
    let best = 0
    if (list.length) {
      const body = targetOf(tris)!
      for (const { p, label } of list) {
        await rest?.()
        const t = await target(p)
        if (!t) continue
        const fit = fitPart(t, body)
        const score = fit.score + (label ? GOOD - GOOD_WITH_NAME : 0)
        if (score >= GOOD && score > best) {
          best = score
          hit = { part: p, pose: { p: fit.p, q: fit.q } }
        }
        if (fit.score > 0.97) break
      }
    }
    if (!hit && parts.length) {
      const turn = straighten(tris)
      const { mid, size } = boxOf(moveTris(tris, { p: new Vector3(), q: turn }))
      const sorted = size.toArray().sort((x, y) => y - x)
      const alike = parts
        .filter((p) => HOUSED.test(p.c) && p.dim.every((d, i) => Math.abs(d - sorted[i]) < 1))
        .sort((x, y) => Number(byLabel.has(y)) - Number(byLabel.has(x)))
        .slice(0, MAX_TRIES)
      const body = alike.length ? targetOf(tris)! : null
      for (const p of alike) {
        const t = await target(p)
        if (!t) continue
        const fit = fitBox(t, body!, turn, mid, size)
        if (fit.score < GOOD_BOX || fit.score <= best) continue
        best = fit.score
        hit = { part: p, pose: { p: fit.p, q: fit.q } }
      }
    }
    known.push({ tris, sig: shape.sig, hit })
    return hit
  }

  /** A V5 profile or shaft of another length: same cross-section, then the cut (or longer) part is laid over it. */
  const sawn = async (tris: Tris, size: number[], sig: ShapeSig): Promise<Known['hit']> => {
    const [length, wide, high] = [...size].sort((x, y) => y - x)
    const alike = parts.filter((p) => p.s === 'v5' && p.sig && (p.c === 'structure' || LONGEST[p.name]) && Math.abs(p.dim[1] - wide) < 0.4 && Math.abs(p.dim[2] - high) < 0.4 && (LONGEST[p.name] ? length <= LONGEST[p.name] + 0.5 : length < p.dim[0]) && length >= 5)
    let body: Target | null = null
    for (const p of alike) {
      const mesh = await load(p).catch(() => null)
      if (!mesh) continue
      const full = boxOf(mesh).size.toArray()
      const long = full.indexOf(Math.max(...full)) as 0 | 1 | 2
      const ways: Mods[] = []
      if (length > full[long]) ways.push({ ...noMods(), scale: [0, 1, 2].map((k) => (k === long ? length / full[long] : 1)) as Mods['scale'] })
      else for (const from of LONGEST[p.name] ? [0] : STARTS) if (from + length <= full[long] + 0.05) ways.push({ ...noMods(), cut: { [long]: [from, from + length] } })
      for (const mods of ways) {
        const made = joinTris(applyMods([mesh], [], full, mods).meshes.map((t) => ({ tris: t })))
        const shape = shapeOf(made)
        if (!shape || sigGap(shape.sig, sig) > 1) continue
        const fit = fitPart(targetOf(made)!, (body ??= targetOf(tris)!))
        if (fit.score < GOOD) continue
        return { part: { ...p, id: modsId(p.id, mods), name: `${p.name} · ${modsText(p, mods)}`, sig: undefined }, pose: { p: fit.p, q: fit.q } }
      }
    }
    return null
  }

  const found: MatchResult['found'] = []
  const own: (OwnShape & { first: Tris })[] = []
  const total = Math.max(1, countSolids(root))
  let done = 0
  const step = (n: number) => onProgress?.((done += n), total)

  const keep = (name: string, solids: Solid[]) => {
    const tris = joinTris(solids)
    const shape = shapeOf(tris)
    if (!shape || shape.sig[1] < 0.2) return // a speck the file has no real shape for
    for (const o of own) {
      const move = sigGap(o.sig, shape.sig) < 0.2 && sameMesh(o.first, tris)
      if (!move) continue
      const { p, q } = o.copies[0]
      o.copies.push({ q: move.q.clone().multiply(q), p: p.clone().applyQuaternion(move.q).add(move.p) })
      return
    }
    const turn = straighten(tris)
    const { mid, size } = boxOf(moveTris(tris, { p: new Vector3(), q: turn }))
    const into: Pose = { q: turn, p: mid.clone().negate() }
    const back = turn.clone().invert()
    own.push({
      name, first: tris, sig: shape.sig,
      solids: solids.map((s) => ({ ...s, tris: moveTris(s.tris, into) })),
      size: size.toArray() as [number, number, number],
      copies: [{ q: back, p: mid.applyQuaternion(back) }],
    })
  }

  /** True when something in this branch is one of our parts. `loose` collects the rest until that is known. */
  const walk = async (node: CadNode, name: string, loose: (() => void)[]): Promise<boolean> => {
    const solids = all(node)
    if (!solids.length) return false
    await rest?.()
    const label = node.name && !/^(solid|body|part|mesh|node|object|compound)?[\s_.-]*\d*$/i.test(node.name) ? node.name : name
    if (solids.length <= MAX_SOLIDS) {
      const hit = await identify(label, joinTris(solids))
      if (hit) {
        found.push(hit)
        step(solids.length)
        return true
      }
    }
    const branches: CadNode[] = [...node.children, ...(node.solids.length + node.children.length > 1 ? node.solids.map((s) => ({ name: '', solids: [s], children: [] })) : [])]
    if (!branches.length) {
      loose.push(() => keep(label, solids))
      step(solids.length)
      return false
    }
    // one child only: the same solids again under another name
    if (branches.length === 1) return walk(branches[0], label, loose)
    const mine: (() => void)[] = []
    let any = false
    for (const b of branches) any = (await walk(b, label, mine)) || any
    if (any || node === top) loose.push(...mine)
    else loose.push(() => keep(label, solids))
    return any
  }
  let top = root
  while (!top.solids.length && top.children.length === 1) top = top.children[0]
  const loose: (() => void)[] = []
  await walk(top, root.name, loose)
  loose.forEach((f) => f())

  // what is left may be one of our bars, channels or shafts sawn to length
  const whole: OwnShape[] = []
  for (const { name, solids, size, sig, copies } of own) {
    await rest?.()
    const cut = await sawn(joinTris(solids), size, sig)
    if (cut) copies.forEach((c) => found.push({ part: cut.part, pose: { q: c.q.clone().multiply(cut.pose.q), p: cut.pose.p.clone().applyQuaternion(c.q).add(c.p) } }))
    else whole.push({ name, solids, size, sig, copies })
  }
  // … or belong together: the shells of a motor, the rollers of a wheel
  const more = await mend(whole, parts, load, rest)
  return { found: [...found, ...more.found], own: more.own }
}

/** Which way up. A robot stands on its wheels: their axles and centres lie in one flat layer, whatever way the file was drawn.
 *  Of the two sides of that layer the one with most of the robot is the top. Without wheels: as the program that made it has it. */
export function upright(wheels: { axle: Vector3; at: Vector3 }[], centres: Vector3[], zUp: boolean): Quaternion {
  const y = new Vector3(0, 1, 0)
  const asDrawn = zUp ? new Vector3(0, 0, 1) : y
  if (wheels.length >= 3) {
    const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]
    const ways = [new Vector3(0, 0, 1), y, new Vector3(1, 0, 0)]
    for (const a of wheels) for (const b of wheels) {
      for (const v of [b.axle, b.at.clone().sub(a.at)]) {
        const up = a.axle.clone().cross(v)
        if (up.length() > 0.2 * v.length() && v.length() > 0.5) ways.push(up.normalize())
      }
    }
    let best = { off: Infinity, up: asDrawn }
    for (const up of ways) {
      // a wheel of an intake may stand elsewhere, so not all have to agree
      if (wheels.filter((w) => Math.abs(w.axle.dot(up)) < 0.05).length < wheels.length * 0.7) continue
      const level = middle(wheels.map((w) => w.at.dot(up)))
      const off = wheels.reduce((s, w) => s + Math.min(60, Math.abs(w.at.dot(up) - level)), 0) / wheels.length
      if (off < best.off - 0.5) best = { off, up }
    }
    if (best.off < 25) {
      const level = middle(wheels.map((w) => w.at.dot(best.up)))
      const above = centres.reduce((s, c) => s + c.dot(best.up) - level, 0) / Math.max(1, centres.length)
      const flip = Math.abs(above) > 4 ? above < 0 : best.up.dot(asDrawn) < -0.1
      return new Quaternion().setFromUnitVectors(best.up.clone().multiplyScalar(flip ? -1 : 1), y)
    }
  }
  return zUp ? new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2) : new Quaternion()
}
export { FIT_TOL }
