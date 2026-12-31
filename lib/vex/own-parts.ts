// lib/vex/own-parts.ts — a shape that is not in the library → a part of our own: GLB with joints + picture, sent to the server.
// Browser only, import it lazily (three.js exporter, a small renderer).

import { AmbientLight, Box3, BufferGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Sphere, Vector3, WebGLRenderer } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { authFetch } from '@/lib/auth-fetch'
import { findJoints } from './find-joints'
import { joinTris, type OwnShape } from './import-match'
import { addToCatalog, rememberPicture } from './part-files'
import { PART_TINT, type PartSystem, type VexPart } from './parts'
import type { Tris } from './shape'
import { familyOf } from './snap'

const MAX_TRIS = 60_000
export const MAX_OWN_SHAPES = 60

/** Fewer triangles: points that share a small cell become one. Good enough to look at; joints are found on the full mesh. */
function thin(t: Tris, size: number[], share: number): Tris {
  for (let cells = 420; ; cells *= 0.75) {
    const cell = Math.max(...size) / cells
    const at = new Map<string, number>()
    const key = (i: number) => `${Math.round(t[i] / cell)},${Math.round(t[i + 1] / cell)},${Math.round(t[i + 2] / cell)}`
    const spot = (i: number) => {
      const k = key(i)
      const hit = at.get(k)
      if (hit !== undefined) return hit
      at.set(k, i)
      return i
    }
    const out: number[] = []
    for (let i = 0; i < t.length; i += 9) {
      const [a, b, c] = [spot(i), spot(i + 3), spot(i + 6)]
      if (a !== b && b !== c && a !== c) for (const j of [a, b, c]) out.push(t[j], t[j + 1], t[j + 2])
    }
    if (out.length / 9 <= share || cells < 40) return new Float32Array(out)
  }
}

function sceneOf(shape: OwnShape, system: PartSystem) {
  const total = shape.solids.reduce((s, x) => s + x.tris.length / 9, 0)
  // one mesh per colour
  const by = new Map<string | undefined, Tris[]>()
  for (const s of shape.solids) by.set(s.colour, [...(by.get(s.colour) ?? []), s.tris])
  const scene = new Scene()
  by.forEach((list, colour) => {
    let tris = joinTris(list.map((t) => ({ tris: t })))
    if (total > MAX_TRIS) tris = thin(tris, shape.size, (MAX_TRIS * tris.length) / 9 / total)
    if (!tris.length) return
    const g = mergeVertices(toCreasedNormals(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(tris, 3)), 0.6), 1e-3)
    const m = new MeshStandardMaterial({ color: new Color(colour ?? PART_TINT[system]), roughness: 0.5, metalness: 0.05, side: DoubleSide })
    m.name = colour ?? 'none' // 'none' = takes the colour of the set when loaded
    scene.add(new Mesh(g, m))
  })
  const whole = joinTris(shape.solids)
  scene.userData = { snap: findJoints(whole, familyOf(system)), size: shape.size.map((v) => Math.round(v * 100) / 100) }
  return scene
}

/** Pictures like those of the library: from the front, right and above, see-through background. */
function photographer() {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(256, 256)
  const camera = new PerspectiveCamera(26, 1, 0.1, 1e5)
  const light = new DirectionalLight('#ffffff', 2.6)
  light.position.set(1, 2, 1.5)
  const stage = new Scene().add(new AmbientLight('#ffffff', 1.5), light)
  return {
    shoot: async (part: Scene): Promise<Blob> => {
      const group = new Group().add(...part.children.map((c) => c.clone()))
      stage.add(group)
      const ball = new Box3().setFromObject(group).getBoundingSphere(new Sphere())
      camera.position.copy(ball.center).add(new Vector3(0.75, 0.6, 1).normalize().multiplyScalar(ball.radius / Math.sin((camera.fov / 2) * (Math.PI / 180))))
      camera.lookAt(ball.center)
      renderer.render(stage, camera)
      stage.remove(group)
      return new Promise((done, fail) => renderer.domElement.toBlob((b) => (b ? done(b) : fail(new Error('ทำรูปชิ้นส่วนไม่สำเร็จ'))), 'image/webp', 0.85))
    },
    dispose: () => {
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

async function call<T>(method: 'POST' | 'PUT', body: unknown): Promise<T> {
  const res = await authFetch('/api/admin/vex/own-parts', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'บันทึกชิ้นส่วนไม่สำเร็จ')
  return json
}
async function send(url: string, body: Blob) {
  const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': body.type, 'cache-control': 'max-age=31536000' }, body })
  if (!res.ok) throw new Error('ส่งไฟล์ชิ้นส่วนไม่สำเร็จ ลองอีกครั้ง')
}

/** Save shapes as parts of this set. Comes back in the same order, already in the catalogue of this page. */
export async function saveOwnShapes(shapes: OwnShape[], system: PartSystem, source: string, onProgress?: (done: number, total: number) => void): Promise<VexPart[]> {
  if (!shapes.length) return []
  if (shapes.length > MAX_OWN_SHAPES) throw new Error(`ชิ้นที่ไม่มีในคลังมากเกินไป (สูงสุด ${MAX_OWN_SHAPES} แบบต่อครั้ง)`)
  const { parts: spots } = await call<{ parts: { id: string; glb: string; thumb: string }[] }>('POST', { system, count: shapes.length })
  const photo = photographer()
  const pictures: Blob[] = []
  try {
    for (const [i, shape] of Array.from(shapes.entries())) {
      const scene = sceneOf(shape, system)
      const glb = new Blob([(await new GLTFExporter().parseAsync(scene, { binary: true })) as ArrayBuffer], { type: 'model/gltf-binary' })
      if (glb.size > 5 * 1024 * 1024) throw new Error(`ชิ้น ${shape.name} ละเอียดเกินไป`)
      pictures[i] = await photo.shoot(scene)
      await Promise.all([send(spots[i].glb, glb), send(spots[i].thumb, pictures[i])])
      scene.traverse((o) => (o as Mesh).geometry?.dispose())
      onProgress?.(i + 1, shapes.length)
    }
  } finally {
    photo.dispose()
  }
  const r = (v: number) => Math.round(v * 1000) / 1000
  const { parts } = await call<{ parts: VexPart[] }>('PUT', { parts: shapes.map((s, i) => ({ id: spots[i].id, name: s.name || source, dim: s.size.map(r), sig: s.sig.map(r), hex: s.solids.find((x) => x.colour)?.colour, source })) })
  const byId = new Map(parts.map((p) => [p.id, p]))
  spots.forEach((s, i) => rememberPicture(s.id, URL.createObjectURL(pictures[i])))
  const made = spots.map((s) => byId.get(s.id)!)
  addToCatalog(made)
  return made
}
