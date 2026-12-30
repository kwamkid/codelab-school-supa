'use client'

// 3D models shown side by side: tap one = it spins, drag = look around, buttons = front/back, pull the hub out.
// GLB files, millimetres, centred on the pivot: nodes named "hub…" stay still, the rest turn.
// three.js loads only when this component is on screen.

import { useEffect, useRef, useState } from 'react'
import type { Group, Mesh, Object3D } from 'three'
import { Combine, FlipHorizontal2, RotateCw, Ungroup } from 'lucide-react'
import { Button } from '@/components/ui/button'

type View = 'front' | 'back' | 'apart'
const VIEWS: Record<View, { tilt: number; turn: number; pull: number }> = {
  front: { tilt: 0.12, turn: -0.28, pull: 0 },
  back: { tilt: 0.12, turn: Math.PI - 0.28, pull: 0 },
  apart: { tilt: 0.3, turn: -0.85, pull: 26 }, // mm the hub slides out
}
const GAP = 72 // mm between models
const PUSH = 0.34 // radians per frame at 60 fps

interface Stage { spinAll: () => void; show: (view: View) => void; dispose: () => void }

async function createStage(box: HTMLElement, urls: string[], alive: () => boolean): Promise<Stage | null> {
  const T = await import('three')
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const loader = new GLTFLoader()
  const files = await Promise.all(urls.map((u) => loader.loadAsync(u)))
  if (!alive()) return null

  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const el = renderer.domElement
  box.append(el)

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(22, 1, 1, 3000)
  scene.add(new T.HemisphereLight('#ffffff', '#f3e6d8', 2.3))
  const light = new T.DirectionalLight('#ffffff', 1.9)
  light.position.set(-90, 130, 190)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  Object.assign(light.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, far: 600 })
  scene.add(light)
  const wall = new T.Mesh(new T.PlaneGeometry(2000, 2000), new T.ShadowMaterial({ opacity: 0.14 }))
  wall.position.z = -16
  wall.receiveShadow = true
  scene.add(wall)

  const items = files.map((f) => {
    const group: Group = new T.Group()
    const turning: Group = new T.Group()
    const still: Group = new T.Group()
    group.add(turning, still)
    const parts: Object3D[] = []
    f.scene.traverse((o) => { if ((o as Mesh).isMesh) parts.push(o) })
    parts.forEach((o) => {
      o.castShadow = o.receiveShadow = true
      const isHub = o.name.startsWith('hub') || o.parent?.name.startsWith('hub')
      ;(isHub ? still : turning).add(o)
    })
    scene.add(group)
    return { group, turning, still, parts, speed: 0 }
  })

  let { tilt, turn, pull } = VIEWS.front
  let tiltTo = tilt
  let turnTo = turn
  let pullTo = pull
  let frame = 0
  let last = 0
  // Draws only while something moves
  const tick = (now: number) => {
    const d = last ? Math.min((now - last) / 16.7, 3) : 1
    last = now
    const ease = Math.min(1, 0.12 * d)
    turn += (turnTo - turn) * ease
    tilt += (tiltTo - tilt) * ease
    pull += (pullTo - pull) * ease
    let moving = Math.abs(turnTo - turn) > 0.001 || Math.abs(tiltTo - tilt) > 0.001 || Math.abs(pullTo - pull) > 0.05
    for (const it of items) {
      it.turning.rotation.z -= it.speed * d
      it.speed *= Math.pow(0.988, d)
      if (it.speed < 0.002) it.speed = 0
      if (it.speed) moving = true
      it.still.position.z = pull
      it.group.rotation.set(tilt, turn, 0)
    }
    renderer.render(scene, camera)
    frame = moving ? requestAnimationFrame(tick) : 0
    if (!moving) last = 0
  }
  const draw = () => { if (!frame) frame = requestAnimationFrame(tick) }

  const layout = () => {
    const w = box.clientWidth
    const h = box.clientHeight
    if (!w || !h) return
    const narrow = w / h < 1.35 && items.length === 3
    items.forEach((it, i) => narrow
      ? it.group.position.set([-34, 34, 0][i], [34, 34, -34][i], 0)
      : it.group.position.set((i - (items.length - 1) / 2) * GAP, 0, 0))
    const needW = narrow ? 142 : items.length * GAP + 6
    const needH = narrow ? 142 : 82
    const view = Math.tan((11 * Math.PI) / 180) * 2
    camera.position.z = Math.max(needH / view, needW / view / (w / h)) + 10
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    draw()
  }
  const resize = new ResizeObserver(layout)
  resize.observe(box)

  let from: { x: number; y: number } | null = null
  let moved = 0
  const down = (e: PointerEvent) => { from = { x: e.clientX, y: e.clientY }; moved = 0 }
  const move = (e: PointerEvent) => {
    if (!from) return
    const dx = e.clientX - from.x
    const dy = e.clientY - from.y
    moved += Math.abs(dx) + Math.abs(dy)
    from = { x: e.clientX, y: e.clientY }
    if (moved <= 8) return
    turnTo += dx * 0.009
    tiltTo = Math.max(-0.7, Math.min(0.7, tiltTo + dy * 0.005))
    draw()
  }
  const up = (e: PointerEvent) => {
    if (from && moved <= 8) {
      const r = el.getBoundingClientRect()
      const ray = new T.Raycaster()
      ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera)
      const hit = ray.intersectObjects(items.flatMap((it) => it.parts), false)[0]
      const it = hit && items.find((x) => x.parts.includes(hit.object))
      if (it) { it.speed = PUSH; draw() }
    }
    from = null
  }
  const cancel = () => { from = null }
  el.addEventListener('pointerdown', down)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)

  return {
    spinAll: () => { items.forEach((it) => { it.speed = PUSH }); draw() },
    show: (view) => { turnTo = VIEWS[view].turn; tiltTo = VIEWS[view].tilt; pullTo = VIEWS[view].pull; draw() },
    dispose: () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      scene.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); ([] as { dispose: () => void }[]).concat(m.material).forEach((x) => x.dispose()) } })
      renderer.dispose()
      el.remove()
    },
  }
}

export function ModelSpinner({ models, label }: { models: string[]; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [view, setView] = useState<View>('front')
  const key = models.join('|')

  useEffect(() => {
    let alive = true
    setState('loading')
    setView('front')
    createStage(box.current!, key.split('|'), () => alive)
      .then((s) => { if (s) { stage.current = s; setState('ready') } })
      .catch(() => { if (alive) setState('failed') })
    return () => { alive = false; stage.current?.dispose(); stage.current = null }
  }, [key])

  const show = (v: View) => { stage.current?.show(v); setView(v) }

  return (
    <div className="space-y-3">
      <div ref={box} role="img" aria-label={label} aria-busy={state === 'loading'} className="model-stage">
        {state !== 'ready' && <p className="model-stage-note">{state === 'loading' ? 'กำลังโหลดโมเดล 3D' : 'เครื่องนี้แสดงโมเดล 3D ไม่ได้'}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => stage.current?.spinAll()} disabled={state !== 'ready'}><RotateCw className="h-4 w-4" /> หมุนทุกตัว</Button>
        <Button variant="outline" onClick={() => show(view === 'back' ? 'front' : 'back')} disabled={state !== 'ready'}><FlipHorizontal2 className="h-4 w-4" /> {view === 'back' ? 'ดูด้านหน้า' : 'ดูด้านหลัง'}</Button>
        <Button variant="outline" onClick={() => show(view === 'apart' ? 'front' : 'apart')} disabled={state !== 'ready'}>
          {view === 'apart' ? <><Combine className="h-4 w-4" /> ประกอบกลับ</> : <><Ungroup className="h-4 w-4" /> แยกชิ้นส่วน</>}
        </Button>
      </div>
    </div>
  )
}
