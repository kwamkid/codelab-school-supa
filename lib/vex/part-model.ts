// lib/vex/part-model.ts — GLB of one part → scene + joints, cached per id. Pulls in three.js: import it lazily.

import { Color, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { EXTRA_JOINTS, OWN_JOINTS } from './extra-joints'
import { partFileUrl } from './part-files'
import { partTint, type VexPart } from './parts'
import { familyOf, parseJoints, type Joint } from './snap'

export interface PartModel {
  part: VexPart
  /** shared by every copy: clone before adding, never dispose */
  scene: Group
  joints: Joint[]
  size: [number, number, number]
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
/** Colour Onshape gives a part nobody coloured */
const UNPAINTED = 'cad1ee'
/** V5 aluminium comes out of the CAD nearly white and vanishes on a light page: bare aluminium grey instead */
const CAD_ALUMINIUM = 'e7e7e7'
const ALUMINIUM = '#bfc4ca'
const models = new Map<string, Promise<PartModel>>()

export function loadPartModel(part: VexPart): Promise<PartModel> {
  const hit = models.get(part.id)
  if (hit) return hit
  const job = (async () => {
    const url = await partFileUrl(`glb/${part.id}.glb`)
    if (!url) throw new Error(`โหลดโมเดล ${part.name} ไม่สำเร็จ`)
    const { scene } = await loader.loadAsync(url)
    scene.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const m = mesh.material as MeshStandardMaterial
      if (m.name === 'none' || m.color.getHexString() === UNPAINTED) m.color = new Color(partTint(part))
      else if (part.s === 'v5' && (part.c === 'structure' || part.c === 'gusset') && m.color.getHexString() === CAD_ALUMINIUM) m.color = new Color(ALUMINIUM)
      m.roughness = 0.5
      m.metalness = 0.05
    })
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
