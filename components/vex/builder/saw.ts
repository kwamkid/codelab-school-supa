// components/vex/builder/saw.ts — the fun part of cutting: a saw blade flies in, sparks, "ชึบ!", the two pieces hop apart.
// Only looks: the cut itself happens in `swap`. People who asked their device for less motion get the word and the result.

import * as T from 'three'
import { tr } from '@/lib/i18n'

interface Stage {
  scene: T.Scene
  camera: T.PerspectiveCamera
  box: HTMLElement
  draw: () => void
}
interface Cut {
  at: T.Vector3
  /** the way the part runs through the cut */
  dir: T.Vector3
  /** the two directions across it, and how far the part reaches in each */
  sides: T.Vector3[]
  size: number[]
}

const IN_MS = 260
const THROUGH_MS = 420
const OUT_MS = 420
const SPARKS = 70

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const ease = (t: number) => 1 - (1 - t) ** 3

/** A word that pops up over a place in the model. */
export function shout({ camera, box }: Pick<Stage, 'camera' | 'box'>, at: T.Vector3, word: string, look: 'cut' | 'bend') {
  const p = at.clone().project(camera)
  const el = document.createElement('span')
  el.className = 'shop-shout'
  el.dataset.look = look
  el.textContent = word
  el.setAttribute('aria-hidden', 'true')
  el.style.setProperty('--x', `${((p.x + 1) / 2) * 100}%`)
  el.style.setProperty('--y', `${((1 - p.y) / 2) * 100}%`)
  box.append(el)
  setTimeout(() => el.remove(), 1100)
}

function shake(box: HTMLElement) {
  box.classList.add('shop-shake')
  setTimeout(() => box.classList.remove('shop-shake'), 450)
}

/** Buzz while it goes through, a "shing" when it is out. */
function sawSound() {
  try {
    const ctx = new AudioContext()
    const t = ctx.currentTime
    const out = ctx.createGain()
    out.gain.value = 0.16
    out.connect(ctx.destination)
    const buzz = ctx.createOscillator()
    const loud = ctx.createGain()
    buzz.type = 'sawtooth'
    buzz.frequency.setValueAtTime(150, t)
    buzz.frequency.linearRampToValueAtTime(420, t + IN_MS / 1000)
    buzz.frequency.linearRampToValueAtTime(260, t + (IN_MS + THROUGH_MS) / 1000)
    loud.gain.setValueAtTime(0.05, t)
    loud.gain.linearRampToValueAtTime(0.5, t + IN_MS / 1000)
    loud.gain.setTargetAtTime(0, t + (IN_MS + THROUGH_MS) / 1000, 0.03)
    buzz.connect(loud).connect(out)
    buzz.start(t)
    buzz.stop(t + 1)
    for (const f of [2300, 3450]) {
      const ring = ctx.createOscillator()
      const g = ctx.createGain()
      const at = t + (IN_MS + THROUGH_MS) / 1000
      ring.type = 'triangle'
      ring.frequency.setValueAtTime(f * 0.7, at)
      ring.frequency.exponentialRampToValueAtTime(f, at + 0.09)
      g.gain.setValueAtTime(0, t)
      g.gain.setValueAtTime(0.35, at)
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.5)
      ring.connect(g).connect(out)
      ring.start(at)
      ring.stop(at + 0.55)
    }
    setTimeout(() => ctx.close(), 1700)
  } catch {
    /* no sound on this device: nothing is lost */
  }
}

function blade(r: number) {
  const teeth = 28
  const outline = new T.Shape()
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2
    const b = ((i + 0.72) / teeth) * Math.PI * 2
    const p = [Math.cos(a) * r, Math.sin(a) * r] as const
    if (i) outline.lineTo(...p)
    else outline.moveTo(...p)
    outline.lineTo(Math.cos(b) * r * 0.9, Math.sin(b) * r * 0.9)
  }
  outline.closePath()
  const steel = new T.MeshStandardMaterial({ color: '#d7dde5', metalness: 0.35, roughness: 0.3 })
  const red = new T.MeshStandardMaterial({ color: '#e23b2e', roughness: 0.5 })
  const obj = new T.Group()
  obj.add(new T.Mesh(new T.ExtrudeGeometry(outline, { depth: 1.2, bevelEnabled: false }).translate(0, 0, -0.6), steel))
  const hub = new T.Mesh(new T.CylinderGeometry(r * 0.34, r * 0.34, 3.4, 32).rotateX(Math.PI / 2), red)
  const bolt = new T.Mesh(new T.CylinderGeometry(r * 0.1, r * 0.1, 5, 6).rotateX(Math.PI / 2), steel)
  obj.add(hub, bolt)
  // slots that show how fast it turns
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    obj.add(new T.Mesh(new T.CylinderGeometry(r * 0.07, r * 0.07, 1.6, 16).rotateX(Math.PI / 2).translate(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0), red))
  }
  return obj
}

function trash(o: T.Object3D) {
  o.traverse((x) => {
    const m = x as T.Mesh
    m.geometry?.dispose()
    if (m.material) (m.material as T.Material).dispose()
  })
}

/** Runs the show. `swap` puts the two pieces in the model when the blade is through and returns them, low end first. */
export async function sawThrough(stage: Stage, cut: Cut, swap: () => Promise<T.Object3D[] | null>) {
  if (calm()) {
    if (await swap()) shout(stage, cut.at, tr('ชึบ!'), 'cut')
    return
  }
  const { scene, camera, box, draw } = stage
  // comes from above when it can, else from the right of the screen
  const up = new T.Vector3(0, 1, 0)
  const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
  const rate = (v: T.Vector3) => Math.max(Math.abs(v.dot(up)), Math.abs(v.dot(right)) * 0.6)
  const k = rate(cut.sides[0]) >= rate(cut.sides[1]) ? 0 : 1
  const way = cut.sides[k].clone()
  if (Math.abs(way.dot(up)) > 0.3 ? way.dot(up) < 0 : way.dot(right) < 0) way.negate()
  // big on the screen, however far away the camera is
  const r = Math.max(24, Math.max(...cut.size) * 0.75, camera.position.distanceTo(cut.at) * 0.085)
  const half = cut.size[k] / 2
  const saw = blade(r)
  saw.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), cut.dir)
  const straight = saw.quaternion.clone()
  const spot = (d: number) => saw.position.copy(cut.at).addScaledVector(way, d)
  const [far, touch, gone] = [half + r * 5, half + r, -half + r * 0.35]

  const at = new Float32Array(SPARKS * 3).fill(1e6)
  const speed = Array.from({ length: SPARKS }, () => new T.Vector3())
  const born = new Float32Array(SPARKS).fill(-1)
  const dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(at, 3)), new T.PointsMaterial({ color: '#ffa51f', size: 5, sizeAttenuation: false, transparent: true }))
  dust.frustumCulled = false
  scene.add(saw, dust)
  sawSound()

  let pieces: T.Object3D[] | null = null
  let homes: T.Vector3[] = []
  let failed = false
  let swapped = false
  await new Promise<void>((done) => {
    const start = performance.now()
    let last = start
    let next = 0
    const frame = (now: number) => {
      const t = now - start
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const through = between((t - IN_MS) / THROUGH_MS)
      const out = between((t - IN_MS - THROUGH_MS) / OUT_MS)
      if (t < IN_MS) spot(far + (touch - far) * ease(t / IN_MS))
      else if (!out) spot(touch + (gone - touch) * through)
      else spot(gone + (far - gone) * out * out)
      saw.quaternion.copy(straight).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), t * 0.045))
      // sparks fly from where the teeth bite, against the way it turns
      if (t > IN_MS && !out) {
        for (let i = 0; i < 4; i++, next = (next + 1) % SPARKS) {
          born[next] = t
          cut.at.clone().addScaledVector(way, half * (1 - 2 * through)).toArray(at, next * 3)
          speed[next].copy(way).multiplyScalar(90 + Math.random() * 160).addScaledVector(cut.sides[1 - k], (Math.random() - 0.3) * 260).addScaledVector(cut.dir, (Math.random() - 0.5) * 120)
        }
      }
      for (let i = 0; i < SPARKS; i++) {
        if (born[i] < 0) continue
        if (t - born[i] > 480) {
          born[i] = -1
          at.fill(1e6, i * 3, i * 3 + 3)
          continue
        }
        speed[i].y -= 520 * dt
        for (let a = 0; a < 3; a++) at[i * 3 + a] += speed[i].getComponent(a) * dt
      }
      dust.geometry.attributes.position.needsUpdate = true
      if (through >= 1 && !swapped) {
        swapped = true
        swap().then((made) => {
          pieces = made
          failed = !made
          if (!made) return
          homes = made.map((o) => o.position.clone())
          shout(stage, cut.at, tr('ชึบ!'), 'cut')
          shake(box)
        }, () => { failed = true })
      }
      // both pieces hop away from the cut and come back
      if (pieces) {
        const hop = Math.sin(Math.PI * Math.min(1, out))
        pieces.forEach((o, i) => {
          o.position.copy(homes[i]).addScaledVector(cut.dir, (i ? 1 : -1) * 16 * hop)
          o.position.y += 9 * hop
          o.updateMatrixWorld(true)
        })
      }
      draw()
      if (out < 1 || !(pieces || failed)) requestAnimationFrame(frame)
      else done()
    }
    requestAnimationFrame(frame)
  })
  ;(pieces as T.Object3D[] | null)?.forEach((o, i) => {
    o.position.copy(homes[i])
    o.updateMatrixWorld(true)
  })
  scene.remove(saw, dust)
  trash(saw)
  trash(dust)
  draw()
}

const between = (v: number) => Math.min(1, Math.max(0, v))
