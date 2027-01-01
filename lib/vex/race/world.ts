// lib/vex/race/world.ts — draws a race map from its data: road, kerbs, bridge, trees, start arch, team bays, signs.

import * as T from 'three'
import type { RivalLook } from './racer'
import type { RaceModel } from './model'
import type { Ground, SignTone } from './maps'
import type { Track } from './sim'

/** colours of the 3D world (not the app's page colours) */
const INK = '#1c2340', RED = '#d8321f', CREAM = '#efe7d6', GRASS = '#a5cf87'
export const SKY = '#bfe3f5'
export const TEAM = ['#e8392b', '#f5b301', '#8b5cf6', '#14b8a6'] as const
const SIGN: Record<SignTone, string> = { hill: RED, bend: '#0a66b5', rough: '#7a4a24', sand: '#a36a00', fast: '#12783f' }
const ROAD: Record<Ground, [string, string]> = { tile: ['#8d97a8', '#7f899b'], rough: ['#9a6b43', '#8a5d38'], sand: ['#ecc873', '#e2bb60'] }
export const ON_MAP: Record<Ground | 'bridge', string> = { tile: '#ffffff', rough: '#c08552', sand: '#f2cd6c', bridge: '#ff9d8f' }

type P3 = [number, number, number]
export const paint = (c: string, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.8, ...o })
export function mesh(g: T.BufferGeometry, m: T.Material | T.Material[], x: number, y: number, z: number, to: T.Object3D) {
  const o = new T.Mesh(g, m)
  o.position.set(x, y, z)
  o.castShadow = o.receiveShadow = true
  to.add(o)
  return o
}
/** Rows of points joined into a band. */
function strip(rows: P3[][], colors: T.Color[][]) {
  const p: number[] = [], c: number[] = [], ix: number[] = [], w = rows[0].length
  rows.forEach((r, a) => r.forEach((v, b) => { p.push(...v); c.push(...colors[a][b].toArray()) }))
  for (let a = 0; a < rows.length - 1; a++) for (let b = 0; b < w - 1; b++) { const k = a * w + b; ix.push(k, k + w, k + 1, k + 1, k + w, k + w + 1) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  return g
}
/** Words on a board, in the page's own font. */
function words(text: string, w: number, h: number, size: number, back: string, round = 0) {
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  const x = cv.getContext('2d')!
  x.fillStyle = back
  x.roundRect(0, 0, w, h, round); x.fill()
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'
  x.font = `700 ${size}px ${getComputedStyle(document.body).fontFamily}`
  x.fillText(text, w / 2, h * 0.53, w - 30)
  const t = new T.CanvasTexture(cv)
  t.colorSpace = T.SRGBColorSpace
  return new T.MeshStandardMaterial({ map: t, transparent: round > 0, roughness: 0.8 })
}

export function buildWorld(track: Track) {
  const g = new T.Group(), n = track.n, col = (c: string) => new T.Color(c)
  const road = Object.fromEntries(Object.entries(ROAD).map(([k, v]) => [k, v.map(col)])) as Record<Ground, T.Color[]>
  const kerb = [col(RED), col('#ffffff')], wall = col(CREAM), dark = col('#cbbfa6')
  const vc = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: T.DoubleSide })

  // road, kerbs, and the wall under it down to the grass
  const top: P3[][] = [], tc: T.Color[][] = [], sides: P3[][][] = [[], []], sc: T.Color[][][] = [[], []], skirt: P3[][][] = [[], []], kc: T.Color[][] = []
  for (let k = 0; k <= n; k++) {
    const i = k % n, q = track.spot(i), h = q.w / 2, at = (l: number, y: number): P3 => [q.x + q.tz * l, y, q.z - q.tx * l], row: P3[] = [], rc: T.Color[] = []
    for (let b = 0; b <= 12; b++) {
      const l = -h + (q.w * b) / 12
      row.push(at(l, q.y + q.lean * l + track.stones(i, l)))
      rc.push(road[q.ground][(Math.floor(q.s) + Math.floor((b / 12) * 3)) % 2])
    }
    top.push(row); tc.push(rc); kc.push([wall, dark])
    const kcol = kerb[Math.floor(q.s / 0.6) % 2]
    ;[1, -1].forEach((s, j) => {
      const e = q.y + q.lean * s * h
      sides[j].push([at(s * (h - 0.02), e - 0.06), at(s * (h - 0.02), e + 0.1), at(s * (h + 0.14), e + 0.1), at(s * (h + 0.14), e - 0.14)])
      sc[j].push([kcol, kcol, kcol, kcol])
      skirt[j].push([at(s * (h + 0.1), e), at(s * (h + 0.1), q.bridge ? q.y - 0.16 : -0.6)])
    })
  }
  mesh(strip(top, tc), vc, 0, 0, 0, g)
  for (const j of [0, 1]) { mesh(strip(sides[j], sc[j]), vc, 0, 0, 0, g); mesh(strip(skirt[j], kc), vc, 0, 0, 0, g) }

  // bridges: underside and pillars, never on a road below
  for (const b of track.map.bridges) {
    const on = track.spots.slice(track.index(b.from), track.index(b.to) + 1)
    if (on.length < 2) continue
    mesh(strip(on.map((q) => [-1, 1].map((s): P3 => [q.x + q.tz * s * (q.w / 2 + 0.1), q.y - 0.16, q.z - q.tx * s * (q.w / 2 + 0.1)])), on.map(() => [dark, dark])), vc, 0, 0, 0, g)
  }
  const post = new T.CylinderGeometry(0.09, 0.11, 1, 10), cream = paint(CREAM)
  let last = -9
  for (const q of track.spots) {
    if (!q.bridge || q.s - last < 1.5) continue
    for (const s of [-1, 1]) {
      const x = q.x + q.tz * s * (q.w / 2), z = q.z - q.tx * s * (q.w / 2)
      if (track.spots.some((o) => o.y < q.y - 1 && Math.hypot(o.x - x, o.z - z) < o.w / 2 + 0.25)) continue
      last = q.s
      mesh(post, cream, x, (q.y - 0.6) / 2, z, g).scale.y = q.y + 0.4
    }
  }

  // grass and trees
  const q = track.spots[0], facing = Math.atan2(q.tx, q.tz), bays = { x: q.x - q.tz * (q.w / 2 + 2), z: q.z + q.tx * (q.w / 2 + 2) }
  const ground = mesh(new T.CircleGeometry(90, 48), paint(GRASS, { roughness: 1 }), 0, -0.5, 0, g)
  ground.rotation.x = -Math.PI / 2
  ground.castShadow = false
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const free = (x: number, z: number) => Math.hypot(x - bays.x, z - bays.z) > 7 && !track.spots.some((o, i) => i % 6 === 0 && Math.hypot(o.x - x, o.z - z) < o.w / 2 + 1.1)
  const leaf = ['#4f9a54', '#67ad58', '#3f8a5a'].map((c) => paint(c)), trunk = paint('#8a6242')
  const [stem, low, high] = [new T.CylinderGeometry(0.1, 0.13, 0.6, 7), new T.ConeGeometry(0.62, 1.1, 8), new T.ConeGeometry(0.46, 0.9, 8)]
  for (let k = 0, put = 0; k < 700 && put < 90; k++) {
    const x = (rnd() - 0.5) * 64, z = (rnd() - 0.5) * 52
    if (!free(x, z)) continue
    const s = 0.7 + rnd() * 0.9, green = leaf[put++ % 3]
    for (const [shape, m, y] of [[stem, trunk, 0.25], [low, green, 1], [high, green, 1.55]] as const) mesh(shape, m, x, y * s - 0.5, z, g).scale.setScalar(s)
  }

  // start line, arch and the base: four team bays beside it
  const start = new T.Group(), ink = paint(INK), white = paint('#ffffff'), red = paint(RED)
  start.position.set(q.x, q.y, q.z)
  start.rotation.y = facing
  g.add(start)
  const check = new T.BoxGeometry(q.w / 12, 0.01, 0.2)
  for (let a = 0; a < 2; a++) for (let b = 0; b < 12; b++) mesh(check, (a + b) % 2 ? ink : white, -q.w / 2 + (q.w / 12) * (b + 0.5), 0.006, a * 0.2, start)
  for (const s of [-1, 1]) mesh(new T.BoxGeometry(0.16, 2.1, 0.16), ink, s * (q.w / 2 + 0.3), 1.05, 0, start)
  const face = words('START', 1024, 128, 72, RED)
  mesh(new T.BoxGeometry(q.w + 0.9, 0.46, 0.14), [red, red, red, red, face, face], 0, 2.1, 0, start)
  const side = -(q.w / 2 + 2)
  mesh(new T.BoxGeometry(2.8, 0.56, 9), paint('#dfe4ec'), side, -0.22, 1.5, start)
  TEAM.forEach((c, k) => {
    const z = -1.8 + k * 2.2
    mesh(new T.BoxGeometry(2.2, 0.08, 1.8), paint(c), side + 0.1, 1.35, z, start)
    for (const a of [-1, 1]) for (const b of [-1, 1]) mesh(new T.CylinderGeometry(0.035, 0.035, 1.3, 6), white, side + 0.1 + a, 0.7, z + b * 0.8, start)
    mesh(new T.BoxGeometry(0.5, 0.45, 1.2), ink, side - 0.7, 0.28, z, start)
  })

  // a sign where a part begins; its back is plain
  for (const { at, text, tone } of track.map.signs) {
    const o = track.spot(track.index(at)), s = new T.Group(), out = o.w / 2 + 0.75
    s.position.set(o.x + o.tz * out, o.y + o.lean * (o.w / 2), o.z - o.tx * out)
    s.rotation.y = Math.atan2(o.tx, o.tz) + Math.PI - 0.25
    g.add(s)
    mesh(new T.PlaneGeometry(1.3, 0.38), words(text, 512, 150, 64, SIGN[tone], 34), 0, 0.95, 0.03, s)
    mesh(new T.BoxGeometry(1.14, 0.3, 0.03), paint(SIGN[tone]), 0, 0.95, 0, s)
    mesh(new T.CylinderGeometry(0.035, 0.035, 1.4, 8), ink, 0, 0.12, 0, s)
  }
  return g
}

/** Simple robots for the computer's drivers. */
export function rivalModel(kind: RivalLook, color: string): RaceModel {
  const g = new T.Group(), big = kind === 'big', low = kind === 'low', R = big ? 0.1 : low ? 0.065 : 0.078
  const grey = paint('#3b4254'), body = paint(color, { roughness: 0.5 }), lamp = paint('#fff6c8', { emissive: '#ffe48a', emissiveIntensity: 0.6 }), rubber = paint('#23262e'), metal = paint('#c9ced8'), bar = paint('#e9ecf2')
  const wheels: RaceModel['wheels'] = []
  mesh(new T.BoxGeometry(0.2, 0.035, 0.34), grey, 0, R + 0.02, 0, g)
  mesh(new T.BoxGeometry(0.17, low ? 0.05 : 0.09, 0.22), body, 0, R + (low ? 0.06 : 0.085), -0.02, g)
  mesh(new T.BoxGeometry(0.11, 0.02, 0.09), paint('#dff3ff', { roughness: 0.2 }), 0, R + (low ? 0.095 : 0.14), 0.01, g)
  for (const s of [-1, 1]) {
    mesh(new T.BoxGeometry(0.02, 0.03, 0.38), bar, s * 0.115, R + 0.03, 0, g)
    mesh(new T.BoxGeometry(0.035, 0.03, 0.02), lamp, s * 0.06, R + 0.045, 0.175, g)
    for (const e of [-1, 1]) {
      const obj = new T.Group()
      obj.position.set(s * 0.15, R, e * 0.12)
      g.add(obj)
      mesh(new T.CylinderGeometry(R, R, big ? 0.07 : 0.05, 20), rubber, 0, 0, 0, obj).rotation.z = Math.PI / 2
      mesh(new T.CylinderGeometry(R * 0.55, R * 0.55, big ? 0.075 : 0.055, 6), metal, 0, 0, 0, obj).rotation.z = Math.PI / 2
      wheels.push({ obj, axle: new T.Vector3(1, 0, 0), r: R })
    }
  }
  if (low) {
    mesh(new T.BoxGeometry(0.24, 0.012, 0.07), body, 0, R + 0.15, -0.17, g)
    for (const s of [-1, 1]) mesh(new T.BoxGeometry(0.012, 0.08, 0.03), grey, s * 0.07, R + 0.11, -0.17, g)
  }
  return { group: g, wheels, half: { x: 0.18, z: 0.2 }, high: R + 0.16 }
}

/** Everything drawn here is made here: free it all. */
export function freeAll(root: T.Object3D) {
  root.traverse((o) => {
    const m = o as T.Mesh
    if (!m.isMesh) return
    m.geometry.dispose()
    for (const x of [m.material].flat()) { (x as T.MeshStandardMaterial).map?.dispose(); x.dispose() }
  })
}
