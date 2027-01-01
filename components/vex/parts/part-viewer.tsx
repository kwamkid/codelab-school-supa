'use client'

// One part in 3D: drag = turn, pinch / wheel = zoom. Loaded with next/dynamic (three.js).

import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { loadPartModel } from '@/lib/vex/part-model'
import type { VexPart } from '@/lib/vex/parts'
import { restingQuat } from '@/lib/vex/snap'
import { SectionLoading } from '@/components/ui/loading'
import { tr } from '@/lib/i18n'

export default function PartViewer({ part }: { part: VexPart }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    const el = box.current
    if (!el) return
    let alive = true
    let frame = 0
    setState('loading')
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    el.append(renderer.domElement)
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(28, 1, 0.1, 10000)
    scene.add(new T.HemisphereLight('#ffffff', '#9aa3b5', 2.1), camera)
    const key = new T.DirectionalLight('#ffffff', 2.4)
    key.position.set(1, 2, 1.5)
    camera.add(key)
    const orbit = new OrbitControls(camera, renderer.domElement)
    orbit.enableDamping = true
    orbit.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    orbit.autoRotateSpeed = 1.6
    orbit.addEventListener('start', () => { orbit.autoRotate = false })

    const resize = () => {
      if (!el.clientWidth || !el.clientHeight) return
      renderer.setSize(el.clientWidth, el.clientHeight)
      camera.aspect = el.clientWidth / el.clientHeight
      camera.updateProjectionMatrix()
    }
    const watcher = new ResizeObserver(resize)
    watcher.observe(el)
    resize()

    loadPartModel(part)
      .then((model) => {
        if (!alive) return
        const obj = model.scene.clone()
        obj.quaternion.copy(restingQuat(model.size))
        scene.add(obj)
        const radius = Math.hypot(...model.size) / 2
        const dist = (radius / Math.sin((14 * Math.PI) / 180) / Math.min(1, camera.aspect)) * 1.02
        camera.position.set(0.62, 0.62, 0.85).normalize().multiplyScalar(dist)
        orbit.minDistance = dist * 0.2
        orbit.maxDistance = dist * 3
        const loop = () => {
          frame = requestAnimationFrame(loop)
          orbit.update()
          renderer.render(scene, camera)
        }
        loop()
        setState('ready')
      })
      .catch(() => alive && setState('error'))

    return () => {
      alive = false
      cancelAnimationFrame(frame)
      watcher.disconnect()
      orbit.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [part])

  return (
    <div ref={box} className="part-view" role="img" aria-label={tr('โมเดล 3D ของ {0}', part.name)}>
      {state !== 'ready' && (
        <div className="absolute inset-0 grid place-items-center text-base text-slate-600">
          {state === 'error' ? tr('โหลดโมเดลไม่สำเร็จ ลองเปิดใหม่อีกครั้ง') : <SectionLoading />}
        </div>
      )}
    </div>
  )
}
