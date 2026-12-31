// Writes `sig` (lib/vex/shape.ts: what a part looks like however it lies) into parts.json, so CAD files can be matched to the library.
//   node scripts/add-part-shapes.mjs ~/Projects/codelab/vex-parts      then run upload-vex-parts.mjs
// Needs esbuild, @gltf-transform/core, @gltf-transform/extensions and meshoptimizer: set NODE_TOOLS to a folder that has them.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const dir = process.argv[2]
const need = createRequire(path.join(process.env.NODE_TOOLS ?? process.cwd(), 'x.js'))
const { NodeIO } = need('@gltf-transform/core')
const { EXTMeshoptCompression, KHRMeshQuantization } = need('@gltf-transform/extensions')
const { MeshoptDecoder } = need('meshoptimizer')
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const out = need('esbuild').buildSync({ entryPoints: ['lib/vex/shape.ts'], bundle: true, write: false, format: 'cjs', platform: 'node' }).outputFiles[0].text
const mod = { exports: {} }
new Function('module', 'exports', 'require', out)(mod, mod.exports, createRequire(import.meta.url))

export async function trisOf(file) {
  const doc = await io.read(file)
  const all = []
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getWorldMatrix()
    for (const pr of n.getMesh()?.listPrimitives() ?? []) {
      const pos = pr.getAttribute('POSITION')
      const ix = pr.getIndices()
      const v = [0, 0, 0]
      for (let i = 0; i < (ix ?? pos).getCount(); i++) {
        pos.getElement(ix ? ix.getScalar(i) : i, v)
        for (let k = 0; k < 3; k++) all.push(m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k])
      }
    }
  }
  return new Float32Array(all)
}

const file = path.join(dir, 'parts.json')
const catalog = JSON.parse(fs.readFileSync(file, 'utf8'))
const r = (v) => Math.round(v * 1000) / 1000
for (const p of catalog.parts) {
  const s = mod.exports.shapeOf(await trisOf(path.join(dir, 'glb', `${p.id}.glb`)))
  if (s) p.sig = [Math.round(s.sig[0]), r(s.sig[1]), r(s.sig[2]), r(s.sig[3])]
}
fs.writeFileSync(file, JSON.stringify(catalog))
console.log(catalog.parts.filter((p) => p.sig).length, 'of', catalog.parts.length)
