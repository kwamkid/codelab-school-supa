// components/vex/builder/field.ts — the competition field a robot drives on in motion mode.
// Real sizes: V5 12 × 12 ft of 2 ft foam tiles, IQ 8 × 6 ft of 1 ft tiles (GO robots drive on that one too).

import * as T from 'three'
import type { PartSystem } from '@/lib/vex/parts'

const FOOT = 304.8
const SIZES = {
  v5: { x: 12, z: 12, tile: 2, wall: 290, tiles: '#9aa0a6', seam: '#7f858c', frame: '#3d434a' },
  iq: { x: 8, z: 6, tile: 1, wall: 65, tiles: '#b3b9c0', seam: '#969da5', frame: '#565d66' },
} as const
const RED = '#d22630'
const BLUE = '#0077c8'
const TAPE = 25

export class Field {
  obj = new T.Group()
  /** half of the inside, mm */
  half: { x: number; z: number }
  private trash: { dispose: () => void }[] = []

  constructor(system: PartSystem, middle: T.Vector3) {
    const s = SIZES[system === 'v5' ? 'v5' : 'iq']
    const [w, d] = [s.x * FOOT, s.z * FOOT]
    this.half = { x: w / 2, z: d / 2 }
    this.obj.position.set(middle.x, 0, middle.z)

    const floor = this.mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ map: this.tiles(s, s.x / s.tile, s.z / s.tile), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 60 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -0.6

    // tape: a middle line and a start corner per alliance
    const box = (x: number, y: number, z: number, px: number, py: number, pz: number, m: T.Material) => {
      const b = this.mesh(new T.BoxGeometry(x, y, z), m)
      b.position.set(px, py, pz)
      return b
    }
    const white = this.paint('#f4f5f6')
    const [red, blue] = [this.paint(RED), this.paint(BLUE)]
    box(TAPE, 0.4, d, 0, -0.4, 0, white)
    const park = s.tile * FOOT
    for (const [side, m] of [[-1, red], [1, blue]] as const) {
      const edge = side * (w / 2 - park)
      box(TAPE, 0.4, park * 2, edge, -0.35, 0, m)
      for (const end of [-1, 1]) box(park, 0.4, TAPE, side * (w / 2 - park / 2), -0.35, end * park, m)
    }

    // walls: frame with clear panels; the two alliance sides carry their colour
    const frame = this.paint(s.frame)
    const clear = new T.MeshStandardMaterial({ color: '#dfe7ee', transparent: true, opacity: 0.22, roughness: 0.2, depthWrite: false })
    this.trash.push(clear)
    const rail = Math.min(26, s.wall / 2)
    for (const side of [-1, 1]) {
      const m = side < 0 ? red : blue
      const x = side * (w / 2 + rail / 2)
      const z = side * (d / 2 + rail / 2)
      box(rail, rail, d + rail * 2, x, rail / 2, 0, frame)
      box(rail, rail, d + rail * 2, x, s.wall - rail / 2, 0, m)
      box(w, rail, rail, 0, rail / 2, z, frame)
      box(w, rail, rail, 0, s.wall - rail / 2, z, frame)
      if (s.wall < 100) continue
      box(4, s.wall - rail * 2, d, x, s.wall / 2, 0, clear)
      box(w, s.wall - rail * 2, 4, 0, s.wall / 2, z, clear)
      for (let i = 0; i <= s.x / s.tile; i++) box(rail * 0.8, s.wall, rail, (i * s.tile - s.x / 2) * FOOT, s.wall / 2, z, frame)
      for (let i = 0; i <= s.z / s.tile; i++) box(rail, s.wall, rail * 0.8, x, s.wall / 2, (i * s.tile - s.z / 2) * FOOT, frame)
    }
  }

  private paint(color: string) {
    const m = new T.MeshStandardMaterial({ color, roughness: 0.7 })
    this.trash.push(m)
    return m
  }

  private mesh(g: T.BufferGeometry, m: T.Material) {
    this.trash.push(g, m)
    const mesh = new T.Mesh(g, m)
    this.obj.add(mesh)
    return mesh
  }

  /** One foam tile with its teeth, repeated. */
  private tiles(s: { tiles: string; seam: string }, nx: number, nz: number) {
    const size = 256
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')!
    ctx.fillStyle = s.tiles
    ctx.fillRect(0, 0, size, size)
    // a fine grain, so that slow driving shows too
    ctx.fillStyle = s.seam
    ctx.globalAlpha = 0.35
    for (let i = 0; i < 700; i++) ctx.fillRect((i * 97) % size, (i * 61 + ((i * i) % 53)) % size, 1.5, 1.5)
    ctx.globalAlpha = 1
    ctx.strokeStyle = s.seam
    ctx.lineWidth = 3
    ctx.beginPath()
    const teeth = 16
    const step = size / teeth
    for (const turned of [false, true]) {
      for (let i = 0; i < teeth; i++) {
        const out = i % 2 ? 6 : 0
        const line = turned ? [[out, i * step], [out, (i + 1) * step], [6 - out, (i + 1) * step]] : [[i * step, out], [(i + 1) * step, out], [(i + 1) * step, 6 - out]]
        line.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      }
    }
    ctx.stroke()
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(nx, nz)
    map.anisotropy = 8
    this.trash.push(map)
    return map
  }

  dispose() {
    this.trash.forEach((x) => x.dispose())
  }
}
