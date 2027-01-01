// lib/vex/game/stage.ts — a game on screen: world, robots, camera, clock. No React and no rules: it is given who drives what
// (`Entry`), steps the runs, and says what to show. The maths is in body.ts / run.ts, the drivers in drivers.ts.

import * as T from 'three'
import { STEP, type Body, type Part } from './body'
import { bump } from './bump'
import type { Driver } from './drivers'
import { copyModel, type RaceModel, type RaceRobot } from './model'
import { ITEM_KINDS, ITEMS, layOut, type ItemKind, type Pick } from './picks'
import { byPlace, Run } from './run'
import type { Track } from './track'
import { buildWorld, freeAll, mesh, ON_MAP, paint, SKY, TEAM } from './world'

const LANES = [0.75, 0.25, -0.25, -0.75]
/** a rocking robot leans this far at most; lying on its side, rad */
const ROCKS = 0.45, LIES = 1.45

export interface Hud {
  place: number; of: number; lap: number; laps: number; time: number; coins: number
  /** real m/s */
  speed: number
  powers: { kind: ItemKind; left: number }[]
  /** share of its force that is used up, 0-1, by what, and whether the wheels slip first */
  load: number; part: Part; slips: boolean
  stuck: boolean; down: boolean
}
/** One robot at the start. The first one is the player: the camera follows it. */
export interface Entry { robot: RaceRobot; driver: Driver; name: string }
export interface Row { name: string; me: boolean; time: number | null; coins: number; score: number }
export interface Outcome {
  place: number; of: number; time: number; coins: number; allCoins: number; score: number; stars: number; falls: number; tows: number
  /** stronger motors than its wheels can hold on the road */
  slips: boolean
  /** % of its own top speed per part */
  rates: { part: Part; rate: number }[]
  board: Row[]
}
export type Call = '3' | '2' | '1' | 'go' | 'last' | 'end' | 'fall' | null
interface Hears { hud: (h: Hud) => void; call: (c: Call) => void; end: (o: Outcome) => void }

interface Runner { run: Run; driver: Driver; model: RaceModel; name: string; obj: T.Group; flag: T.Object3D; tilt: T.Quaternion; lean: { ahead: number; left: number } }

/** The map from above on a canvas; the newest dot is on top. */
export function drawMap(cv: HTMLCanvasElement, track: Track, dots: { x: number; z: number; color: string; r: number }[] = []) {
  const c = cv.getContext('2d')!
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const q of track.spots) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z) }
  const k = Math.min(cv.width / (x1 - x0 + 5), cv.height / (z1 - z0 + 5))
  const at = (x: number, z: number): [number, number] => [cv.width / 2 + (x - (x0 + x1) / 2) * k, cv.height / 2 + (z - (z0 + z1) / 2) * k]
  c.clearRect(0, 0, cv.width, cv.height)
  c.lineCap = 'round'
  for (const high of [false, true]) for (let i = 0; i < track.n; i += 6) {
    const a = track.spot(i), b = track.spot(i + 6)
    if (a.bridge !== high) continue
    c.beginPath(); c.moveTo(...at(a.x, a.z)); c.lineTo(...at(b.x, b.z))
    c.strokeStyle = ON_MAP[high ? 'bridge' : a.ground]; c.lineWidth = k * 1.5; c.stroke()
  }
  for (const d of dots) {
    c.beginPath(); c.arc(...at(d.x, d.z), d.r, 0, 7)
    c.fillStyle = d.color; c.fill(); c.lineWidth = 3; c.strokeStyle = '#1c2340'; c.stroke()
  }
}

export class RaceStage {
  mini: HTMLCanvasElement | null = null
  private gl: T.WebGLRenderer
  private scene = new T.Scene()
  private cam = new T.PerspectiveCamera(60, 1, 0.05, 160)
  private world: T.Group
  private runners: Runner[] = []
  private picks: { obj: T.Object3D; pick: Pick }[] = []
  private pickGroup = new T.Group()
  private coin = new T.CylinderGeometry(0.13, 0.13, 0.035, 20).rotateX(Math.PI / 2)
  private gold = paint('#f5b301', { metalness: 0.1, roughness: 0.35, emissive: '#b37700', emissiveIntensity: 0.4 })
  private gem = new T.IcosahedronGeometry(0.2, 0)
  private gems = Object.fromEntries(ITEM_KINDS.map((k) => [k, ITEMS[k].color]).map(([k, color]) => [k, paint(color, { emissive: color, emissiveIntensity: 0.35, flatShading: true })])) as Record<ItemKind, T.MeshStandardMaterial>
  private mode: 'idle' | 'count' | 'go' | 'over' = 'idle'
  private clock = 0
  private callFor = 0
  private said: Call = null
  private left = 0
  private spin = 0
  private told = 0
  private was = 0
  private raf = 0
  private ending: ReturnType<typeof setTimeout> | undefined
  private eye: T.Vector3 | null = null
  private look = new T.Vector3()
  private watch: ResizeObserver

  private cone = new T.ConeGeometry(0.06, 0.1, 4).rotateX(Math.PI)
  private colors = TEAM.map((c) => paint(c, { emissive: c, emissiveIntensity: 0.4 }))

  /** The robots' models belong to whoever made them: they are not freed here. */
  constructor(private box: HTMLElement, readonly track: Track, private on: Hears) {
    this.gl = new T.WebGLRenderer({ antialias: true })
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = T.PCFSoftShadowMap
    box.appendChild(this.gl.domElement)
    this.scene.background = new T.Color(SKY)
    this.scene.fog = new T.Fog(SKY, 32, 90)
    const sun = new T.DirectionalLight('#fff4df', 2.6)
    sun.position.set(14, 26, 10)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 20, bottom: -20, near: 1, far: 60 })
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.02
    this.world = buildWorld(track)
    this.scene.add(new T.HemisphereLight('#ffffff', '#9fb58a', 1.9), sun, this.world, this.pickGroup)
    this.watch = new ResizeObserver(() => this.size())
    this.watch.observe(box)
    this.size()
    this.idle()
    this.raf = requestAnimationFrame(this.frame)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.ending)
    this.watch.disconnect()
    this.clear()
    freeAll(this.world)
    ;[this.coin, this.gem, this.gold, this.cone, ...this.colors, ...Object.values(this.gems)].forEach((x) => x.dispose())
    this.gl.dispose()
    this.gl.forceContextLoss()
    this.gl.domElement.remove()
  }

  private size() {
    const { clientWidth: w, clientHeight: h } = this.box
    if (!w || !h) return
    this.gl.setSize(w, h)
    this.cam.aspect = w / h
    this.cam.fov = w < h ? 74 : 58
    this.cam.updateProjectionMatrix()
  }

  private clear() {
    for (const r of this.runners) this.scene.remove(r.obj, r.flag)
    this.runners = []
  }

  /** Start page: the map from the air. */
  idle() {
    clearTimeout(this.ending)
    this.clear()
    this.mode = 'idle'
    this.say(null)
    this.drawPicks(layOut(this.track))
  }

  begin(entries: Entry[]) {
    clearTimeout(this.ending)
    this.clear()
    entries.forEach(({ robot, driver, name }, k) => {
      const obj = new T.Group(), { racer } = robot
      // the same robot may race twice: the second one is a copy of the drawing
      const model = entries.findIndex((e) => e.robot === robot) < k ? copyModel(robot.model) : robot.model
      model.group.position.set(0, 0, 0)
      model.group.quaternion.identity()
      const flag = new T.Mesh(this.cone, this.colors[k])
      flag.visible = entries.length > 1
      obj.add(model.group)
      this.scene.add(obj, flag)
      this.runners.push({ run: new Run(this.track, racer, entries.length > 1 ? LANES[k] : 0), driver, model, name, obj, flag, tilt: new T.Quaternion(), lean: { ahead: 0, left: 0 } })
    })
    this.drawPicks(this.runners[0].run.picks)
    this.mode = 'count'
    this.clock = 3
    this.left = this.told = 0
    this.eye = null
    this.tell()
  }

  private say(call: Call, seconds = 0) {
    this.callFor = seconds
    if (call === this.said) return
    this.said = call
    this.on.call(call)
  }

  private drawPicks(picks: Pick[]) {
    this.pickGroup.clear()
    this.picks = picks.map((pick) => ({ pick, obj: mesh(pick.kind === 'coin' ? this.coin : this.gem, pick.kind === 'coin' ? this.gold : this.gems[pick.kind], pick.x, pick.y, pick.z, this.pickGroup) }))
  }

  private tell() {
    const { run } = this.runners[0], { body: b } = run, order = this.order()
    this.on.hud({
      place: order.indexOf(this.runners[0]) + 1, of: order.length, lap: run.lap, laps: this.track.map.laps, time: run.time, coins: run.coins, speed: Math.abs(b.v) / b.robot.pace,
      powers: run.powers.on.map((kind) => ({ kind, left: Math.ceil(run.powers.left[kind]) })),
      load: Math.min(1, b.load), part: b.part, slips: b.slips, stuck: run.stuck, down: b.down > 0,
    })
    if (this.mini) drawMap(this.mini, this.track, this.runners.map(({ run: { body } }, k) => ({ x: body.x, z: body.z, color: TEAM[k], r: k ? 7 : 10 })).reverse())
  }

  private order() { return [...this.runners].sort((a, b) => byPlace(a.run, b.run)) }

  private advance() {
    for (const { run, driver } of this.runners) if (!run.done) run.step(driver.act(run, STEP), STEP)
    bump(this.runners.map((o) => o.run.body), this.gone)
  }
  /** over the line: nobody bumps into it any more */
  private gone = (b: Body) => this.runners.some((o) => o.run.body === b && o.run.done)

  private finish() {
    this.mode = 'over'
    this.ending = setTimeout(() => {
      // the others drive on to the line at once, so that everybody has a time
      for (let t = 0; t < 240 && this.runners.some((o) => !o.run.done); t += STEP) this.advance()
      const me = this.runners[0], { run: r } = me, { body: b } = r, order = this.order()
      this.on.end({
        place: order.indexOf(me) + 1, of: order.length, time: r.time, coins: r.coins, allCoins: r.allCoins, score: r.score, stars: r.stars, falls: b.falls, tows: r.tows, slips: b.robot.push > b.robot.grip * b.robot.kg * 9.81,
        rates: (['flat', 'up', 'rough', 'sand'] as const).filter((p) => r.log[p].time > 0.5).map((part) => ({ part, rate: r.rate(part) })),
        board: order.map((o) => ({ name: o.name, me: o === me, time: o.run.done ? o.run.time : null, coins: o.run.coins, score: o.run.score })),
      })
    }, 1400)
  }

  private step(dt: number) {
    for (this.left += dt; this.left >= STEP; this.left -= STEP) this.advance()
    const { run } = this.runners[0]
    for (const e of run.events) {
      if (e === 'lap') { this.say('last', 1.4); this.drawPicks(run.picks) }
      if (e === 'end') { this.say('end', 1.4); this.finish() }
    }
    if (run.body.events.includes('fall')) this.say('fall', 1.4)
    this.runners.forEach((o) => { o.run.events = []; o.run.body.events = [] })
  }

  private pose(o: Runner, dt: number) {
    const r = o.run.body, { time } = o.run, sn = Math.sin(r.yaw), cs = Math.cos(r.yaw)
    const height = (ahead: number, left: number) => this.track.find(r.x + sn * ahead + cs * left, r.z + cs * ahead - sn * left, r.i).y
    const ahead = new T.Vector3(sn, r.vy * 0.06, cs), left = new T.Vector3(cs, 0, -sn)
    if (r.air < 0.05) { ahead.set(sn * 0.24, height(0.12, 0) - height(-0.12, 0), cs * 0.24); left.set(cs * 0.28, height(0, 0.14) - height(0, -0.14), -sn * 0.28) }
    ahead.normalize(); left.normalize()
    const up = new T.Vector3().crossVectors(ahead, left).normalize()
    left.crossVectors(up, ahead)
    o.tilt.slerp(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(left, up, ahead)), 1 - Math.exp(-dt * 16))
    o.obj.quaternion.copy(o.tilt)
    o.obj.position.set(r.x, r.y, r.z)

    // rocking or lying down: turned about the edge of the wheels it goes over, never through the road
    const far = r.down > 0.5 ? LIES : r.shake * ROCKS * Math.abs(Math.sin(time * 9)), quick = 1 - Math.exp(-dt * (r.down > 0 ? 9 : 14))
    // over whichever side it was thrown to most
    const sideways = Math.abs(r.tipTo.left) >= Math.abs(r.tipTo.ahead), swing = r.down > 0 || Math.sin(time * 4.5) > 0 ? 1 : -1
    o.lean.left += ((sideways ? far * Math.sign(r.tipTo.left) * swing : 0) - o.lean.left) * quick
    o.lean.ahead += ((sideways ? 0 : far * Math.sign(r.tipTo.ahead) * swing) - o.lean.ahead) * quick
    const { group, half } = o.model, turn = new T.Quaternion().setFromEuler(new T.Euler(o.lean.ahead, 0, -o.lean.left))
    const edge = new T.Vector3(Math.sign(o.lean.left) * half.x, 0, Math.sign(o.lean.ahead) * half.z)
    group.quaternion.copy(turn)
    group.position.copy(edge).sub(edge.clone().applyQuaternion(turn))

    o.flag.position.set(r.x, r.y + Math.max(0.3, o.model.high) + 0.12, r.z)
    o.flag.rotation.y = this.spin * 2

    for (const w of o.model.wheels) w.obj.rotateOnAxis(w.axle, (r.v * dt) / w.r)
  }

  private follow(dt: number) {
    const r = this.runners[0].run.body, sn = Math.sin(r.yaw), cs = Math.cos(r.yaw), far = 1.75
    const to = new T.Vector3(r.x - sn * far, 0, r.z - cs * far)
    to.y = Math.max(r.y, this.track.find(to.x, to.z, r.i).y) + 0.95 // just over a hump: still above the road behind
    if (!this.eye) { this.eye = to.clone(); this.look.set(r.x, r.y + 0.2, r.z) }
    this.eye.lerp(to, 1 - Math.exp(-dt * 6))
    this.look.lerp(new T.Vector3(r.x + sn * 1.1, r.y + 0.22, r.z + cs * 1.1), 1 - Math.exp(-dt * 10))
    this.cam.position.copy(this.eye)
    this.cam.lookAt(this.look)
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.1, (now - (this.was || now)) / 1000)
    this.was = now
    this.spin += dt
    if (this.callFor > 0 && (this.callFor -= dt) <= 0) this.say(null)
    if (this.mode === 'count') {
      this.clock -= dt
      if (this.clock > 0) this.say(String(Math.ceil(this.clock)) as Call)
      else { this.mode = 'go'; this.say('go', 0.8) }
    }
    if (this.mode === 'go' || this.mode === 'over') this.step(dt)
    if (this.runners.length) {
      for (const o of this.runners) this.pose(o, dt)
      this.follow(dt)
      if (now - this.told > 100) { this.told = now; this.tell() }
    } else {
      const a = this.spin * 0.08 + 0.6
      this.cam.position.set(Math.sin(a) * 25, 15, Math.cos(a) * 25)
      this.cam.lookAt(0, 0, 1)
    }
    for (const { obj, pick } of this.picks) { obj.visible = !pick.gone; obj.rotation.y = this.spin * 2.4 }
    this.gl.render(this.scene, this.cam)
  }
}
