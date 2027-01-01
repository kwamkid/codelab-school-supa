// lib/vex/game/model.ts — the robot on the builder's table as a light model for the race: metres, front = +z, wheels on y 0,
// one mesh per colour. Everything here is a copy, so it can be thrown away; the builder's own shapes are never touched.

import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix3, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Material, type Object3D } from 'three'
import type { RobotStats } from '../stats'
import type { Racer } from './racer'

export interface RaceWheel { obj: Group; axle: Vector3; r: number }
export interface RaceModel { group: Group; wheels: RaceWheel[]; /** half width and half length, top, m */ half: { x: number; z: number }; high: number }
/** what the builder hands over */
export interface RaceRobot { racer: Racer; model: RaceModel; stats: RobotStats }

/** every robot is drawn this long or wide, m: a small IQ base would be a dot on the road, a V5 robot would fill it */
const DRAWN = 0.42

interface Heap { material: MeshStandardMaterial; p: number[]; n: number[] }
/** Details smaller than `cell` melt together: corners go to the nearest point of a grid, triangles that became a line are left
 *  out. Faces get a flat light again. A V5 robot goes from hundreds of thousands of triangles to what a school laptop can draw. */
function coarse(p: number[], cell: number) {
  const at = (v: number) => Math.round(v / cell)
  const out: number[] = [], n: number[] = [], seen = new Set<string>()
  const [ab, ac] = [new Vector3(), new Vector3()]
  for (let k = 0; k < p.length; k += 9) {
    const c = [0, 3, 6].map((d) => `${at(p[k + d])},${at(p[k + d + 1])},${at(p[k + d + 2])}`)
    if (c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) continue
    const first = c.indexOf([...c].sort()[0]), key = `${c[first]}|${c[(first + 1) % 3]}|${c[(first + 2) % 3]}`
    if (seen.has(key)) continue
    seen.add(key)
    const q = p.slice(k, k + 9).map((v) => at(v) * cell)
    ab.set(q[3] - q[0], q[4] - q[1], q[5] - q[2]); ac.set(q[6] - q[0], q[7] - q[1], q[8] - q[2])
    ab.cross(ac)
    if (ab.lengthSq() === 0) continue
    ab.normalize()
    for (const v of q) out.push(v)
    for (let i = 0; i < 3; i++) n.push(ab.x, ab.y, ab.z)
  }
  return { p: out, n }
}

/** All meshes under `objs` in one group, one mesh per material. */
function melt(objs: Object3D[], to: Matrix4, cell: number): Group {
  const heaps = new Map<Material, Heap>()
  const v = new Vector3(), m = new Matrix4(), one = new Matrix4(), turn = new Matrix3()
  const add = (mesh: Mesh, at: Matrix4) => {
    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as MeshStandardMaterial
    let heap = heaps.get(material)
    if (!heap) heaps.set(material, (heap = { material: material.clone(), p: [], n: [] }))
    const { position, normal } = mesh.geometry.attributes, { index } = mesh.geometry
    turn.getNormalMatrix(at)
    for (let k = 0, all = index ? index.count : position.count; k < all; k++) {
      const i = index ? index.getX(k) : k
      v.fromBufferAttribute(position, i).applyMatrix4(at); heap.p.push(v.x, v.y, v.z)
      if (normal) { v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize(); heap.n.push(v.x, v.y, v.z) }
    }
  }
  for (const obj of objs) {
    obj.updateMatrixWorld(true)
    obj.traverse((o) => {
      if (!(o as Mesh).isMesh || !o.visible) return
      m.multiplyMatrices(to, o.matrixWorld)
      const many = o as InstancedMesh
      if (!many.isInstancedMesh) return add(many, m)
      for (let k = 0; k < many.count; k++) { many.getMatrixAt(k, one); add(many, one.premultiply(m)) }
    })
  }
  const group = new Group()
  heaps.forEach(({ material, ...fine }) => {
    const { p, n } = cell ? coarse(fine.p, cell) : fine
    if (!p.length) return material.dispose()
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(p, 3))
    if (n.length === p.length) g.setAttribute('normal', new Float32BufferAttribute(n, 3))
    else g.computeVertexNormals()
    material.map = null // no picture coordinates kept
    const mesh = new Mesh(g, material)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  })
  return group
}

/** `cell` = size of the smallest detail kept, m of the real robot, 0 = all. `pivot`, `forward` of the chassis and `floor` in the builder's mm; every wheel with what turns with it. */
export function raceModel(body: Object3D[], wheels: { objs: Object3D[]; p: Vector3; n: Vector3; r: number }[], { pivot, forward, floor, cell }: { pivot: Vector3; forward: Vector3; floor: number; cell: number }): RaceModel {
  const ahead = forward.clone().setY(0).normalize(), up = new Vector3(0, 1, 0), left = up.clone().cross(ahead)
  const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(left, up, ahead)).invert()
  const at = (q: Vector3) => q.clone().sub(new Vector3(pivot.x, floor, pivot.z)).applyQuaternion(turn).multiplyScalar(0.001)
  const to = new Matrix4().compose(at(new Vector3()), turn, new Vector3(0.001, 0.001, 0.001))
  const group = new Group()
  group.add(melt(body, to, cell))
  const spun = wheels.map((w): RaceWheel => {
    const mid = at(w.p), obj = melt(w.objs, new Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z).multiply(to), cell), axle = w.n.clone().applyQuaternion(turn).normalize()
    obj.position.copy(mid)
    group.add(obj)
    return { obj, axle: axle.x < 0 ? axle.negate() : axle, r: w.r / 1000 }
  })
  // size, read from the points: boxes round turned parts would be too wide
  const half = { x: 0, z: 0 }
  let high = 0
  group.updateMatrixWorld(true)
  const v = new Vector3()
  group.traverse((o) => {
    if (!(o as Mesh).isMesh) return
    const { position } = (o as Mesh).geometry.attributes
    for (let i = 0; i < position.count; i++) { v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld); half.x = Math.max(half.x, Math.abs(v.x)); half.z = Math.max(half.z, Math.abs(v.z)); high = Math.max(high, v.y) }
  })
  const k = DRAWN / 2 / Math.max(half.x, half.z, 0.01)
  group.scale.setScalar(k)
  spun.forEach((w) => { w.r *= k })
  const all = new Group()
  all.add(group)
  return { group: all, wheels: spun, half: { x: half.x * k, z: half.z * k }, high: high * k }
}

/** The same drawing once more (shapes and colours are shared, wheels turn on their own). */
export function copyModel({ group, wheels, half, high }: RaceModel): RaceModel {
  const spun = new Map(wheels.map((w, k) => [w.obj as Object3D, k])), found: RaceWheel[] = []
  const again = group.clone()
  const pair = (a: Object3D, b: Object3D) => {
    const k = spun.get(a)
    if (k !== undefined) found[k] = { ...wheels[k], obj: b as Group }
    a.children.forEach((c, i) => pair(c, b.children[i]))
  }
  pair(group, again)
  return { group: again, wheels: found, half, high }
}
