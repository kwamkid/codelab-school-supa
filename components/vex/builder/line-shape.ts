// components/vex/builder/line-shape.ts — draws a cable or an air tube with its plugs (path: lib/vex/lines.ts).

import * as T from 'three'
import { linePath, type LineEnd, type LineSpec } from '@/lib/vex/lines'

/** One ring of the tube every … mm */
const STEP = 5

export class LineShape {
  obj = new T.Group()
  radius = 0
  length = 0
  /** its way, seen from `obj` */
  private way: T.Vector3[] = []
  private tube: T.Mesh
  private heads: T.Mesh[] = []

  constructor(private spec: LineSpec) {
    this.tube = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: spec.color, roughness: 0.6, metalness: 0 }))
    this.obj.add(this.tube)
    const [w, h, l] = spec.head
    if (!l) return
    const material = new T.MeshStandardMaterial({ color: spec.headColor, roughness: 0.5, metalness: 0 })
    // half of the plug sits inside the port
    const shape = new T.BoxGeometry(w, h, l).translate(0, 0, l * 0.1)
    this.heads = [0, 1].map(() => new T.Mesh(shape, material))
    this.obj.add(...this.heads)
  }

  /** Lay it from a to b. Returns its middle: put `obj` there. */
  fit(a: LineEnd, b: LineEnd, via: T.Vector3[]): T.Vector3 {
    const { spec } = this
    const middle = a.p.clone().lerp(b.p, 0.5)
    const near = (e: LineEnd): LineEnd => ({ p: e.p.clone().sub(middle), n: e.n })
    const { curve, length } = linePath(near(a), near(b), via.map((v) => v.clone().sub(middle)), spec.head[2] * 0.6)
    this.length = length
    this.way = curve.getSpacedPoints(Math.min(400, Math.max(12, Math.round(length / STEP))))
    this.tube.geometry.dispose()
    this.tube.geometry = new T.TubeGeometry(curve, Math.min(400, Math.max(12, Math.round(length / STEP))), spec.thick / 2, 8)
    this.tube.geometry.computeBoundingSphere()
    const ball = this.tube.geometry.boundingSphere!
    this.radius = ball.center.length() + ball.radius
    const ends = [near(a), near(b)]
    this.heads.forEach((head, i) => {
      head.position.copy(ends[i].p)
      head.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), ends[i].n)
    })
    return middle
  }

  /** Points along it, world */
  points(): T.Vector3[] {
    return this.way.map((p) => p.clone().add(this.obj.position))
  }

  dispose() {
    this.tube.geometry.dispose()
    ;(this.tube.material as T.Material).dispose()
    if (!this.heads.length) return
    this.heads[0].geometry.dispose()
    ;(this.heads[0].material as T.Material).dispose()
  }
}
