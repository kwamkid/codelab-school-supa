// lib/vex/part-model.ts — GLB of one part → scene + joints, cached per id. Pulls in three.js: import it lazily.

import { Color, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { partFileUrl } from './part-files'
import { partTint, type VexPart } from './parts'
import { familyOf, parseJoints, type Joint } from './snap'

export interface PartModel {
  part: VexPart
  /** shared by every copy: clone before adding, never dispose */
  scene: Group
  joints: Joint[]
  size: [number, number, number]
  /** what a chosen colour replaces; null = printed in several colours, cannot be painted */
  paint: MeshStandardMaterial | null
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const models = new Map<string, Promise<PartModel>>()

export function loadPartModel(part: VexPart): Promise<PartModel> {
  const hit = models.get(part.id)
  if (hit) return hit
  const job = (async () => {
    const url = await partFileUrl(`glb/${part.id}.glb`)
    if (!url) throw new Error(`โหลดโมเดล ${part.name} ไม่สำเร็จ`)
    const { scene } = await loader.loadAsync(url)
    const found = new Set<MeshStandardMaterial>()
    scene.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const m = mesh.material as MeshStandardMaterial
      if (m.name === 'none') m.color = new Color(partTint(part))
      found.add(m)
      m.roughness = 0.5
      m.metalness = 0.05
    })
    const mats = Array.from(found)
    const { snap, size } = scene.userData
    scene.userData = {} // clone() copies it every time
    return {
      part,
      scene,
      joints: parseJoints(snap, familyOf(part.s)),
      size: size ?? [part.dim[0], part.dim[1], part.dim[2]],
      paint: mats.find((m) => m.name === 'none') ?? (mats.length === 1 ? mats[0] : null),
    }
  })()
  job.catch(() => models.delete(part.id))
  models.set(part.id, job)
  return job
}
