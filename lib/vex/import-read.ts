// lib/vex/import-read.ts — CAD / 3D file → tree of solids in mm (browser only, import it lazily).
// STEP · IGES · BREP go through OpenCascade (public/vendor/occt, wasm in a worker: loaded only when such a file is opened).
// STL · OBJ · 3MF · GLB go through the three.js loaders.

import { Color, Mesh, type Material, type MeshStandardMaterial, type Object3D } from 'three'
import { moveTris, type CadNode, type Solid } from './import-match'
import type { Tris } from './shape'

const OCCT: Record<string, string> = { step: 'step', stp: 'step', iges: 'iges', igs: 'iges', brep: 'brep' }
export const MAX_CAD_BYTES = 200 * 1024 * 1024

/** Files that only their own program can open → what to save instead. */
const CLOSED: Record<string, string> = {
  f3d: 'Fusion: เมนู File > Export แล้วเลือกชนิด STEP',
  f3z: 'Fusion: เมนู File > Export แล้วเลือกชนิด STEP',
  sldprt: 'SolidWorks: Save As แล้วเลือก STEP AP214',
  sldasm: 'SolidWorks: Save As แล้วเลือก STEP AP214',
  ipt: 'Inventor: Export > CAD Format แล้วเลือก STEP',
  iam: 'Inventor: Export > CAD Format แล้วเลือก STEP',
  x_t: 'Onshape: คลิกขวาที่แท็บ > Export แล้วเลือก STEP',
  gltf: 'ส่งออกเป็น GLB (ไฟล์เดียว) แทน GLTF',
  dwg: 'ส่งออกเป็น STEP แทน',
  skp: 'SketchUp: File > Export > 3D Model แล้วเลือก STL',
}

export interface CadFile {
  name: string
  root: CadNode
  /** the program that made it points Z up */
  zUp: boolean
  /** the file does not say what its numbers mean */
  unitless: boolean
}

const hex = (c?: number[] | null) => (c ? `#${new Color().setRGB(c[0], c[1], c[2], 'srgb').getHexString('srgb')}` : undefined)

interface OcctMesh {
  color?: number[]
  attributes: { position: { array: number[] } }
  index: { array: number[] }
  brep_faces?: { first: number; last: number; color: number[] | null }[]
}
interface OcctNode {
  name: string
  meshes: number[]
  children: OcctNode[]
}

/** One solid per colour: a painted face stays painted. */
function occtSolids(m: OcctMesh): Solid[] {
  const p = m.attributes.position.array
  const ix = m.index.array
  const by = new Map<string | undefined, [number, number][]>()
  const own = hex(m.color)
  let at = 0
  const add = (colour: string | undefined, from: number, to: number) => {
    if (to <= from) return
    const list = by.get(colour)
    if (list) list.push([from, to])
    else by.set(colour, [[from, to]])
  }
  for (const f of m.brep_faces ?? []) {
    if (!f.color) continue
    add(own, at, f.first)
    add(hex(f.color), f.first, f.last + 1)
    at = f.last + 1
  }
  add(own, at, ix.length / 3)
  return Array.from(by, ([colour, spans]) => {
    const tris = new Float32Array(spans.reduce((s, [a, b]) => s + (b - a) * 9, 0))
    let n = 0
    for (const [a, b] of spans) for (let i = a * 3; i < b * 3; i++) for (let k = 0; k < 3; k++) tris[n++] = p[ix[i] * 3 + k]
    return { tris, colour }
  })
}

function readOcct(format: string, bytes: ArrayBuffer): Promise<CadNode> {
  return new Promise((done, fail) => {
    const worker = new Worker('/vendor/occt/occt-import-js-worker.js')
    const stop = (e: string) => {
      worker.terminate()
      fail(new Error(e))
    }
    worker.onerror = () => stop('ไฟล์นี้ใหญ่หรือซับซ้อนเกินกว่าที่เบราว์เซอร์จะเปิดได้ ลองส่งออกเป็น GLB แทน')
    worker.onmessage = ({ data }: MessageEvent<{ success: boolean; root: OcctNode; meshes: OcctMesh[] }>) => {
      worker.terminate()
      if (!data?.success || !data.meshes?.length) return fail(new Error('อ่านไฟล์นี้ไม่ได้ หรือในไฟล์ไม่มีชิ้นงาน 3D'))
      const node = (n: OcctNode): CadNode => ({ name: n.name, solids: n.meshes.flatMap((i) => occtSolids(data.meshes[i])), children: n.children.map(node) })
      done(node(data.root))
    }
    const buffer = new Uint8Array(bytes)
    worker.postMessage({ format, buffer, params: { linearUnit: 'millimeter', linearDeflectionType: 'absolute_value', linearDeflection: 0.15, angularDeflection: 0.5 } }, [buffer.buffer])
  })
}

function trisOf(mesh: Mesh): Tris {
  const pos = mesh.geometry.attributes.position
  const ix = mesh.geometry.index
  const e = mesh.matrixWorld.elements
  const count = ix ? ix.count : pos.count
  const out = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const j = ix ? ix.getX(i) : i
    const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j)
    for (let k = 0; k < 3; k++) out[i * 3 + k] = e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k]
  }
  return out
}

function threeTree(o: Object3D, coloured: boolean): CadNode {
  const solids: Solid[] = []
  if ((o as Mesh).isMesh) {
    const m = o as Mesh
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as Material as MeshStandardMaterial
    solids.push({ tris: trisOf(m), colour: coloured && mat?.color ? `#${mat.color.getHexString()}` : undefined })
  }
  return { name: o.name, solids, children: o.children.map((c) => threeTree(c, coloured)) }
}

export function scaleTree(n: CadNode, by: number): CadNode {
  return by === 1 ? n : { ...n, solids: n.solids.map((s) => ({ ...s, tris: s.tris.map((v) => v * by) })), children: n.children.map((c) => scaleTree(c, by)) }
}

export async function readCad(file: File): Promise<CadFile> {
  const [, name, ext] = file.name.match(/^(.*)\.([^.]+)$/) ?? [null, file.name, '']
  const kind = ext.toLowerCase()
  if (CLOSED[kind]) throw new Error(`เปิดไฟล์ .${kind} ตรง ๆ ไม่ได้ ให้ส่งออกใหม่ก่อน (${CLOSED[kind]})`)
  if (!file.size) throw new Error('ไฟล์นี้ว่างเปล่า')
  if (file.size > MAX_CAD_BYTES) throw new Error('ไฟล์ใหญ่เกิน 200 MB')
  const bytes = await file.arrayBuffer()
  if (OCCT[kind]) return { name, root: await readOcct(OCCT[kind], bytes), zUp: true, unitless: false }
  let root: Object3D
  let coloured = true
  if (kind === 'stl') {
    const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js')
    root = new Mesh(new STLLoader().parse(bytes))
    coloured = false
  } else if (kind === 'obj') {
    const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js')
    root = new OBJLoader().parse(new TextDecoder().decode(bytes))
    coloured = false // its colours live in another file
  } else if (kind === '3mf') {
    const { ThreeMFLoader } = await import('three/examples/jsm/loaders/3MFLoader.js')
    root = new ThreeMFLoader().parse(bytes)
  } else if (kind === 'glb') {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')])
    root = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '')).scene
  } else throw new Error(`ยังไม่รองรับไฟล์ .${kind || '?'} ใช้ STEP, STL, OBJ, 3MF หรือ GLB`)
  root.updateMatrixWorld(true)
  // GLB is in metres by its own rules, 3MF in mm unless it says otherwise
  return { name, root: scaleTree(threeTree(root, coloured), kind === 'glb' ? 1000 : 1), zUp: kind !== 'glb', unitless: kind === 'stl' || kind === 'obj' }
}
export { moveTris }
