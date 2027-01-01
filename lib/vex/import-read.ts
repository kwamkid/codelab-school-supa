// lib/vex/import-read.ts — CAD / 3D file → tree of solids in mm (browser only, import it lazily).
// STEP · IGES · BREP go through OpenCascade (public/vendor/occt, wasm in a worker: loaded only when such a file is opened).
// STL · OBJ · 3MF · GLB go through the three.js loaders.

import { Color, Mesh, type Material, type MeshStandardMaterial, type Object3D } from 'three'
import { moveTris, type CadNode, type Solid } from './import-match'
import type { Tris } from './shape'
import { splitStep } from './step-split'
import { tr } from '@/lib/i18n'

const OCCT: Record<string, string> = { step: 'step', stp: 'step', iges: 'iges', igs: 'iges', brep: 'brep' }
export const MAX_CAD_BYTES = 200 * 1024 * 1024

/** Files that only their own program can open → what to save instead. */
const CLOSED: Record<string, string> = {
  f3d: tr('Fusion: เมนู File > Export แล้วเลือกชนิด STEP'),
  f3z: tr('Fusion: เมนู File > Export แล้วเลือกชนิด STEP'),
  sldprt: tr('SolidWorks: Save As แล้วเลือก STEP AP214'),
  sldasm: tr('SolidWorks: Save As แล้วเลือก STEP AP214'),
  ipt: tr('Inventor: Export > CAD Format แล้วเลือก STEP'),
  iam: tr('Inventor: Export > CAD Format แล้วเลือก STEP'),
  x_t: tr('Onshape: คลิกขวาที่แท็บ > Export แล้วเลือก STEP'),
  gltf: tr('ส่งออกเป็น GLB (ไฟล์เดียว) แทน GLTF'),
  dwg: tr('ส่งออกเป็น STEP แทน'),
  skp: tr('SketchUp: File > Export > 3D Model แล้วเลือก STL'),
}

type ReadTell = (text: string, share?: number) => void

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

interface OcctFile {
  success: boolean
  root: OcctNode
  meshes: OcctMesh[]
}
const TOO_MUCH = tr('ไฟล์นี้ใหญ่หรือซับซ้อนเกินกว่าที่เบราว์เซอร์จะเปิดได้ ลองส่งออกเป็น GLB แทน')
/** A piece of this size is read in about 15 s; the reader itself gives up (empty shapes) somewhere above 40 MB */
const PIECE_BYTES = 8_000_000

function askOcct(format: string, buffer: Uint8Array): Promise<OcctFile> {
  return new Promise((done, fail) => {
    const worker = new Worker('/vendor/occt/occt-import-js-worker.js')
    worker.onerror = () => {
      worker.terminate()
      fail(new Error(TOO_MUCH))
    }
    worker.onmessage = ({ data }: MessageEvent<OcctFile>) => {
      worker.terminate()
      if (!data?.success || !data.meshes?.length) fail(new Error(tr('อ่านไฟล์นี้ไม่ได้ หรือในไฟล์ไม่มีชิ้นงาน 3D')))
      else done(data)
    }
    worker.postMessage({ format, buffer, params: { linearUnit: 'millimeter', linearDeflectionType: 'absolute_value', linearDeflection: 0.15, angularDeflection: 0.5 } }, [buffer.buffer])
  })
}

const shapeOf = (n: OcctNode): string => `${n.meshes.join()}(${n.children.map(shapeOf).join('')})`

async function readOcct(format: string, bytes: ArrayBuffer, tell?: ReadTell): Promise<CadNode> {
  const whole = new Uint8Array(bytes)
  const pieces = (format === 'step' && (await splitStep(whole, PIECE_BYTES, () => new Promise((r) => setTimeout(r, 0))))) || [whole]
  const total = pieces.length
  // side by side, but leave the computer some room
  const lanes = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2)))
  let file: OcctFile | null = null
  let tree = ''
  let next = 0
  let done = 0
  const lane = async () => {
    while (next < total) {
      const k = next++
      const got = await askOcct(format, pieces[k])
      if (!file) {
        file = got
        tree = shapeOf(got.root)
      } else {
        if (got.meshes.length !== file.meshes.length || shapeOf(got.root) !== tree) throw new Error(TOO_MUCH)
        // same solids in the same order: the real one is where it is more than the tiny stand-in
        got.meshes.forEach((m, i) => {
          if (m.index.array.length > file!.meshes[i].index.array.length) file!.meshes[i] = m
        })
      }
      if (total > 1) tell?.(tr('อ่านไฟล์ {0}/{1}', ++done, total), done / total)
    }
  }
  await Promise.all(Array.from({ length: Math.min(lanes, total) }, lane))
  const { root, meshes } = file!
  if (meshes.every((m) => !m.index.array.length)) throw new Error(TOO_MUCH) // it ran out of room
  const node = (n: OcctNode): CadNode => ({ name: n.name, solids: n.meshes.flatMap((i) => occtSolids(meshes[i])), children: n.children.map(node) })
  return node(root)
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

export async function readCad(file: File, tell?: ReadTell): Promise<CadFile> {
  const [, name, ext] = file.name.match(/^(.*)\.([^.]+)$/) ?? [null, file.name, '']
  const kind = ext.toLowerCase()
  if (CLOSED[kind]) throw new Error(tr('เปิดไฟล์ .{0} ตรง ๆ ไม่ได้ ให้ส่งออกใหม่ก่อน ({1})', kind, CLOSED[kind]))
  if (!file.size) throw new Error(tr('ไฟล์นี้ว่างเปล่า'))
  if (file.size > MAX_CAD_BYTES) throw new Error(tr('ไฟล์ใหญ่เกิน 200 MB'))
  const bytes = await file.arrayBuffer()
  if (OCCT[kind]) return { name, root: await readOcct(OCCT[kind], bytes, tell), zUp: true, unitless: false }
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
  } else throw new Error(tr('ยังไม่รองรับไฟล์ .{0} ใช้ STEP, STL, OBJ, 3MF หรือ GLB', kind || '?'))
  root.updateMatrixWorld(true)
  // GLB is in metres by its own rules, 3MF in mm unless it says otherwise
  return { name, root: scaleTree(threeTree(root, coloured), kind === 'glb' ? 1000 : 1), zUp: kind !== 'glb', unitless: kind === 'stl' || kind === 'obj' }
}
export { moveTris }
