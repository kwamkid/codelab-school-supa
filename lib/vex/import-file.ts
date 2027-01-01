// lib/vex/import-file.ts — the steps of "import a 3D file" for the builder: read → recognise our parts → save what is new → placed parts.
// Browser only, import it lazily.

import { Mesh, Quaternion, Vector3 } from 'three'
import { addAxles, placed, type AxleItem } from './add-axles'
import { countSolids, matchTree, upright, type CadNode, type MatchResult } from './import-match'
import { readCad, scaleTree, type CadFile } from './import-read'
import { MAX_OWN_SHAPES, saveOwnShapes } from './own-parts'
import { loadCatalog } from './part-files'
import { loadPartModel, meshTris } from './part-model'
import { USABLE_IN, type PartSystem, type PlacedPart, type VexPart } from './parts'
import type { Tris } from './shape'
import { PartMap } from './shape-mods'
import { tr } from '@/lib/i18n'

export interface Recognised extends MatchResult {
  file: CadFile
  system: PartSystem
  /** mm per unit of the file this was read with */
  unit: number
}
type Tell = (text: string, share?: number) => void

const meshes = new Map<string, Promise<Tris>>()
/** Mesh of a library part in its own space. */
function trisOfPart(part: VexPart): Promise<Tris> {
  let t = meshes.get(part.id)
  if (!t) {
    t = loadPartModel(part).then(({ scene }) => {
      scene.updateMatrixWorld(true)
      const list: Tris[] = []
      scene.traverse((o) => (o as Mesh).isMesh && list.push(meshTris(o as Mesh)))
      const out = new Float32Array(list.reduce((s, x) => s + x.length, 0))
      let at = 0
      for (const x of list) {
        out.set(x, at)
        at += x.length
      }
      return out
    })
    t.catch(() => meshes.delete(part.id))
    meshes.set(part.id, t)
  }
  return t
}

const breathe = () => {
  let last = performance.now()
  return async () => {
    if (performance.now() - last < 40) return
    await new Promise((r) => setTimeout(r, 0))
    last = performance.now()
  }
}

/** `prefer` = the set of the model on the table: used when the file fits it as well as any other set. Otherwise the file decides. */
export async function recognise(file: CadFile, parts: VexPart[], { prefer, unit = 1, tell }: { prefer?: PartSystem; unit?: number; tell?: Tell }): Promise<Recognised> {
  const root = scaleTree(file.root, unit)
  if (!countSolids(root)) throw new Error(tr('ในไฟล์นี้ไม่มีชิ้นงาน 3D'))
  const run = (sets: PartSystem[]) =>
    matchTree(root, {
      parts: parts.filter((p) => sets.includes(p.s) && !p.hidden),
      load: trisOfPart,
      rest: breathe(),
      onProgress: (done, total) => tell?.(tr('หาชิ้นส่วนในคลัง {0}/{1}', done, total), done / total),
    })
  let result = await run(['iq', 'go', 'v5'])
  const count = (s: PartSystem) => result.found.filter((f) => f.part.s === s).length
  let system: PartSystem = prefer ?? 'v5'
  if (result.found.length) {
    const [v5, iq, go] = [count('v5'), count('iq'), count('go')]
    system = v5 >= iq + go ? 'v5' : go > iq ? 'go' : 'iq'
    // a few look-alikes from the other world: search again without it
    if (v5 && iq + go) result = await run(USABLE_IN[system])
    if (prefer && !USABLE_IN[prefer].includes(system)) {
      const mine = await run(USABLE_IN[prefer])
      if (mine.found.length >= result.found.length) {
        result = mine
        system = prefer
      }
    } else if (prefer) system = prefer
  }
  // the three V5 motors look alike: without a word in the file it is the one that comes with the motor
  const usual = parts.find((p) => p.id === 'v5_276-4840')
  const says = (n: CadNode): boolean => /(^|\D)(6:1|36:1)|\b(100|600)\s?rpm/i.test(n.name) || n.children.some(says)
  if (usual && !says(root)) result.found.forEach((f) => { if (/^v5_276-4840-v[23]$/.test(f.part.id)) f.part = usual })
  // the biggest first: when there are too many shapes the small ones are left out
  const volume = (s: number[]) => s[0] * s[1] * s[2]
  const own = result.own.sort((a, b) => volume(b.size) - volume(a.size))
  // "Assembly 1" twelve times helps nobody
  own.forEach((o, i) => { if (!o.name || o.name === root.name || /^(assembly|part|document)?[\s_-]*\d*$/i.test(o.name)) o.name = own.length > 1 ? `${file.name} ${i + 1}` : file.name })
  return { ...result, own, file, system, unit }
}

/** Saves the shapes that are new and returns everything as placed parts, standing on the floor around the middle. */
export async function toParts(r: Recognised, { system, withOwn, tell }: { system: PartSystem; withOwn: boolean; tell?: Tell }): Promise<PlacedPart[]> {
  const fresh = withOwn ? r.own.slice(0, MAX_OWN_SHAPES) : []
  const own = fresh.length ? await saveOwnShapes(fresh, system, r.file.name, (done, total) => tell?.(tr('เก็บชิ้นใหม่เข้าคลัง {0}/{1}', done, total), done / total)) : []
  const all = [...r.found, ...own.flatMap((part, i) => fresh[i].copies.map((pose) => ({ part, pose })))]
  if (!all.length) return []
  const models = new Map(await Promise.all(Array.from(new Set(all.map((x) => x.part)), async (part) => [part.id, (await loadPartModel(part)).size] as const)))
  const corners = all.map(({ part, pose }) => {
    const s = models.get(part.id)!
    return [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z) => new Vector3(x * s[0], y * s[1], z * s[2]).applyQuaternion(pose.q).add(pose.p))))
  })
  // how far down a part reaches; a wheel lying askew must not reach with the corners of its box: its half diameter counts
  const low = (up: Vector3, i: number) => {
    const { part, pose } = all[i]
    if (part.c !== 'wheel') return Math.min(...corners[i].map((c) => c.dot(up)))
    const s = models.get(part.id)!
    return pose.p.dot(up) - Math.max(...s) / 2
  }
  const wheels = all.flatMap(({ part, pose }) => {
    if (part.c !== 'wheel' || !/Wheel(?! Hub)/.test(part.name)) return []
    const s = models.get(part.id)!
    const thin = s.indexOf(Math.min(...s))
    return [{ axle: new Vector3(+(thin === 0), +(thin === 1), +(thin === 2)).applyQuaternion(pose.q), at: pose.p }]
  })
  const turn = upright(wheels, all.map((x) => x.pose.p), r.file.zUp)
  const box = corners.flat().map((c) => c.applyQuaternion(turn))
  const min = new Vector3(Infinity, Infinity, Infinity), max = min.clone().negate()
  box.forEach((c) => { min.min(c); max.max(c) })
  const up = new Vector3(0, 1, 0).applyQuaternion(turn.clone().invert())
  const floor = Math.min(...all.map((_, i) => low(up, i)))
  const shift = new Vector3(-(min.x + max.x) / 2, -floor, -(min.z + max.z) / 2)
  const items: AxleItem[] = await Promise.all(all.map(async ({ part, pose }) => ({
    id: part.id, name: part.name, c: part.c,
    p: pose.p.clone().applyQuaternion(turn).add(shift),
    q: new Quaternion().copy(turn).multiply(pose.q).normalize(),
    model: await modelOf(part),
  })))
  // CAD files mostly leave the axles out; without them no wheel turns
  try {
    tell?.(tr('เติมเพลาที่ไฟล์ไม่ได้ใส่มา'))
    const known = new PartMap((await loadCatalog()).parts.map((p) => [p.id, p] as const))
    const done = await addAxles(items, system, async (id) => {
      const part = known.get(id)
      if (!part) throw new Error(`no part ${id}`)
      return modelOf(part)
    })
    return done.items.map(placed)
  } catch (e) {
    console.warn('axles not added', e)
    return items.map(placed)
  }
}
async function modelOf(part: VexPart) {
  const [{ joints, size }, tris] = await Promise.all([loadPartModel(part), trisOfPart(part)])
  return { joints, size, tris }
}
export { readCad }
