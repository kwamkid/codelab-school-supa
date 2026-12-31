// components/vex/builder/loop-shape.ts — draws a chain or belt over two wheels (path: lib/vex/loops.ts).

import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { loopPath, loopRadius, type LoopSpec, type LoopWheel } from '@/lib/vex/loops'

const CHAIN = '#3b3e44'
const BELT = '#26282c'
const BELT_STEPS = 96

/** One link, x = along the chain, y = out from the wheel, z = across. */
function linkShape({ pitch, width, thick }: LoopSpec) {
  const side = width * 0.2
  const plates = [-1, 1].map((s) => new T.BoxGeometry(pitch * 1.18, thick * 0.78, side).translate(0, 0, s * (width - side) * 0.5))
  const roller = new T.CylinderGeometry(thick * 0.27, thick * 0.27, width * 0.7, 10).rotateX(Math.PI / 2).translate(pitch / 2, 0, 0)
  const geometry = mergeGeometries([...plates, roller])!
  ;[...plates, roller].forEach((g) => g.dispose())
  return geometry
}

export class LoopShape {
  obj = new T.Group()
  radius = 0
  private mesh: T.Mesh | null = null
  private material: T.MeshStandardMaterial

  constructor(private spec: LoopSpec) {
    this.material = new T.MeshStandardMaterial({ color: spec.kind === 'chain' ? CHAIN : BELT, roughness: 0.55, metalness: 0.1 })
  }

  /** Lay it over the wheels, `run` mm further than at rest. Returns its middle: put `obj` there. */
  fit(a: LoopWheel, b: LoopWheel, run = 0): T.Vector3 {
    const { spec } = this
    const middle = a.p.clone().lerp(b.p, 0.5)
    const path = loopPath(a.p.clone().sub(middle), b.p.clone().sub(middle), a.n, loopRadius(spec, a.name), loopRadius(spec, b.name))
    this.radius = path.length / 4 + 20
    const [p, along, out, across] = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()]
    const m = new T.Matrix4()
    if (spec.kind === 'chain') {
      const links = Math.max(3, Math.round(path.length / spec.pitch))
      let mesh = this.mesh as T.InstancedMesh | null
      if (!mesh || mesh.count !== links) {
        this.clear()
        mesh = new T.InstancedMesh(linkShape(spec), this.material, links)
        this.show(mesh)
      }
      for (let i = 0; i < links; i++) {
        path.at((i / links) * path.length + run, p, along, out)
        across.crossVectors(along, out)
        mesh.setMatrixAt(i, m.makeBasis(along, out, across).setPosition(p))
      }
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingBox()
      mesh.computeBoundingSphere()
      return middle
    }
    // belt: a flat band
    const points: number[] = []
    const index: number[] = []
    for (let i = 0; i < BELT_STEPS; i++) {
      path.at((i / BELT_STEPS) * path.length, p, along, out)
      for (const [o, z] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        const v = p.clone().addScaledVector(out, o * spec.thick).addScaledVector(a.n, z * spec.width)
        points.push(v.x, v.y, v.z)
      }
      const j = (i + 1) % BELT_STEPS
      for (let k = 0; k < 4; k++) {
        const [x, y, z, w] = [i * 4 + k, i * 4 + ((k + 1) % 4), j * 4 + ((k + 1) % 4), j * 4 + k]
        index.push(x, y, z, x, z, w)
      }
    }
    const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    if (this.mesh) {
      this.mesh.geometry.dispose()
      this.mesh.geometry = geometry
    } else {
      this.material.side = T.DoubleSide
      this.show(new T.Mesh(geometry, this.material))
    }
    return middle
  }

  private show(mesh: T.Mesh) {
    this.mesh = mesh
    this.obj.add(mesh)
  }

  private clear() {
    if (!this.mesh) return
    this.obj.remove(this.mesh)
    this.mesh.geometry.dispose()
    if (this.mesh instanceof T.InstancedMesh) this.mesh.dispose()
    this.mesh = null
  }

  dispose() {
    this.clear()
    this.material.dispose()
  }
}
