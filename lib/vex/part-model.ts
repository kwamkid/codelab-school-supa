// lib/vex/part-model.ts — GLB of one part → scene + joints, cached per id. Pulls in three.js: import it lazily.

import { BufferGeometry, Color, DoubleSide, CylinderGeometry, Float32BufferAttribute, Mesh, Vector3, Group, type MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { EXTRA_JOINTS, OWN_JOINTS } from './extra-joints'
import { cachedFile } from './file-cache'
import { partFileUrl } from './part-files'
import { partTint, type VexPart } from './parts'
import { CYLINDERS, type CylinderSpec } from './pneumatics'
import { applyMods, baseOf, isChanged, parseMods, type Changed } from './shape-mods'
import { familyOf, parseJoints, type Joint } from './snap'
import { tr } from '@/lib/i18n'

export interface PartModel {
  part: VexPart
  /** shared by every copy: clone before adding, never dispose */
  scene: Group
  joints: Joint[]
  size: [number, number, number]
  /** cut, bent or stretched part: where its material went */
  frameAt?: Changed['frameAt']
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
/** Colour Onshape gives a part nobody coloured */
const UNPAINTED = 'cad1ee'
/** V5 aluminium comes out of the CAD nearly white and vanishes on a light page: bare aluminium grey instead */
const CAD_ALUMINIUM = 'e7e7e7'
const ALUMINIUM = '#bfc4ca'
/** Name of the mesh that slides in a cylinder */
export const ROD = 'rod'
/** The CAD of a cylinder is one mesh: take the rod out as a mesh of its own, long enough to be seen when it is out. */
function splitRod(scene: Group, { shoulder, stroke, r }: CylinderSpec) {
  const meshes: Mesh[] = []
  scene.updateMatrixWorld(true)
  scene.traverse((o) => (o as Mesh).isMesh && meshes.push(o as Mesh))
  const v = new Vector3()
  for (const mesh of meshes) {
    const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
    const pos = flat.attributes.position
    const keep: number[] = []
    const rod: number[] = []
    for (let i = 0; i < pos.count; i += 3) {
      const points = [0, 1, 2].map((k) => v.fromBufferAttribute(pos, i + k).applyMatrix4(mesh.matrixWorld).toArray())
      ;(points.every((p) => p[0] < shoulder + 0.1) ? rod : keep).push(...points.flat())
    }
    if (!rod.length) continue
    const shape = (points: number[]) => {
      const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3))
      g.computeVertexNormals()
      return g
    }
    const inner = new CylinderGeometry(r, r, stroke + 4, 20).rotateZ(Math.PI / 2).translate(shoulder + stroke / 2 + 2, 0, 0).toNonIndexed()
    const steel = (mesh.material as MeshStandardMaterial).clone()
    steel.color = new Color(ALUMINIUM)
    const moving = new Mesh(shape([...rod, ...Array.from(inner.attributes.position.array)]), steel)
    moving.name = ROD
    mesh.removeFromParent()
    scene.add(new Mesh(shape(keep), mesh.material), moving)
  }
}

const models = new Map<string, Promise<PartModel>>()

/** Triangles of a mesh in the part's own space. */
export function meshTris(mesh: Mesh): Float32Array {
  const { position } = mesh.geometry.attributes
  const ix = mesh.geometry.index
  const out = new Float32Array((ix ?? position).count * 3)
  const v = new Vector3()
  for (let i = 0; i * 3 < out.length; i++) v.fromBufferAttribute(position, ix ? ix.getX(i) : i).applyMatrix4(mesh.matrixWorld).toArray(out, i * 3)
  return out
}

/** A part cut, bent or stretched: made from the model of the whole part. */
export function changeModel(base: PartModel, part: VexPart): PartModel {
  const meshes: Mesh[] = []
  base.scene.updateMatrixWorld(true)
  base.scene.traverse((o) => (o as Mesh).isMesh && meshes.push(o as Mesh))
  const made = applyMods(meshes.map(meshTris), base.joints, base.size, parseMods(part.id))
  const scene = new Group()
  made.meshes.forEach((tris, i) => {
    if (!tris.length) return
    const g = toCreasedNormals(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(tris, 3)), 0.5)
    const m = (meshes[i].material as MeshStandardMaterial).clone()
    m.side = DoubleSide
    scene.add(new Mesh(g, m))
  })
  return { part, scene, joints: made.joints, size: made.size, frameAt: made.frameAt }
}

export function loadPartModel(part: VexPart): Promise<PartModel> {
  const hit = models.get(part.id)
  if (hit) return hit
  const job = isChanged(part.id) ? loadPartModel({ ...part, id: baseOf(part.id) }).then((base) => changeModel(base, part)) : (async () => {
    const file = `glb/${part.id}.glb`
    const bytes = await cachedFile(file, part.own || part.v, () => partFileUrl(file))
    if (!bytes) throw new Error(tr('โหลดโมเดล {0} ไม่สำเร็จ', part.name))
    const { scene } = await loader.parseAsync(bytes, '')
    scene.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const m = mesh.material as MeshStandardMaterial
      if (m.name === 'none' || m.color.getHexString() === UNPAINTED) m.color = new Color(partTint(part))
      else if (part.s === 'v5' && (part.c === 'structure' || part.c === 'gusset') && m.color.getHexString() === CAD_ALUMINIUM) m.color = new Color(ALUMINIUM)
      m.roughness = 0.5
      m.metalness = 0.05
    })
    if (CYLINDERS[part.id]) splitRod(scene, CYLINDERS[part.id])
    const { snap, size } = scene.userData
    scene.userData = {} // clone() copies it every time
    return {
      part,
      scene,
      joints: parseJoints([...(OWN_JOINTS[part.id] ?? snap ?? []), ...(EXTRA_JOINTS[part.id] ?? [])], familyOf(part.s)),
      size: size ?? [part.dim[0], part.dim[1], part.dim[2]],
    }
  })()
  job.catch(() => models.delete(part.id))
  models.set(part.id, job)
  return job
}
