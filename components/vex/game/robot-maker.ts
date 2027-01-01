// Robots that are not on the table: a saved build → RaceRobot, worked out by the same engine as the builder, out of sight.
// Used for the computer's robots, later for the other children in a room. Each build is made once and kept until free().

import { BuilderEngine } from '@/components/vex/builder/engine'
import { authFetch } from '@/lib/auth-fetch'
import { vexApi } from '@/lib/vex/builder-api'
import { STEP } from '@/lib/vex/game/body'
import { ComputerDriver } from '@/lib/vex/game/drivers'
import type { RaceRobot } from '@/lib/vex/game/model'
import { Run } from '@/lib/vex/game/run'
import type { Track } from '@/lib/vex/game/track'
import { freeAll } from '@/lib/vex/game/world'
import type { BuildLists, VexPart } from '@/lib/vex/parts'

export interface NamedRobot { robot: RaceRobot; name: string }

/** seen from behind, a few metres away: details under this are not visible, m of the real robot */
const FAR_CELL = 0.005
/** models tried for one race, lightest first; enough good ones = stop looking */
const TRIES = 8, ENOUGH = 5

async function read<T>(path: string): Promise<T> {
  const res = await authFetch(vexApi(path))
  if (!res.ok) throw new Error(`${res.status}`)
  return res.json()
}

export class RobotMaker {
  private made = new Map<string, Promise<NamedRobot | null>>()
  private engine: BuilderEngine | null = null
  /** the engine has one table: one model after the other */
  private queue: Promise<unknown> = Promise.resolve()
  private gone = false
  constructor(private catalog: Map<string, VexPart>) {}

  /** null = it cannot drive, or could not be loaded. */
  make(id: string): Promise<NamedRobot | null> {
    const known = this.made.get(id)
    if (known) return known
    const next = this.queue.then(() => this.build(id)).catch(() => null)
    this.queue = next
    this.made.set(id, next)
    // a bad line is no reason to never ask again
    next.then((r) => { if (!r) this.made.delete(id) })
    return next
  }

  private async build(id: string): Promise<NamedRobot | null> {
    const { build } = await read<{ build: { name: string; data: Parameters<BuilderEngine['open']>[0] } }>(`/builds/${id}`)
    if (this.gone) return null
    this.engine ??= new BuilderEngine(document.createElement('div'), this.catalog, () => {}, () => {})
    if (!(await this.engine.open(build.data))) return null
    const robot = await this.engine.racer(FAR_CELL)
    if (!robot) return null
    if (this.gone) { freeAll(robot.model.group); return null }
    return { robot, name: build.name }
  }

  /** Robots for the computer to drive: templates of the same set that get round this track by themselves, those closest to the
   *  player's own robot. Fewer than `count` → some race twice. Empty = none could be loaded. */
  async rivals(track: Track, me: RaceRobot, own: string | null, count: number, done: (share: number) => void): Promise<NamedRobot[]> {
    const { templates } = await read<BuildLists>('/builds')
    const fits = templates.filter((b) => (b.system === 'v5') === (me.stats.facts.set === 'v5')).sort((a, b) => +(a.id === own) - +(b.id === own) || a.part_count - b.part_count).slice(0, TRIES)
    const good: (NamedRobot & { off: number })[] = []
    const mine = timeAlone(track, me) ?? track.map.par
    for (const [k, b] of fits.entries()) {
      if (good.length === ENOUGH || this.gone) break
      const r = await this.make(b.id)
      const time = r && timeAlone(track, r.robot)
      if (r && time) good.push({ ...r, off: b.id === own ? Infinity : Math.abs(time - mine) })
      done(Math.max((k + 1) / fits.length, good.length / ENOUGH))
    }
    good.sort((a, b) => a.off - b.off)
    return good.length ? Array.from({ length: count }, (_, k) => good[k % good.length]) : []
  }

  free() {
    this.gone = true
    this.made.forEach((p) => p.then((r) => r && freeAll(r.robot.model.group)))
    this.made.clear()
    this.queue.then(() => this.engine?.dispose())
  }
}

/** Driven once without drawing (a few hundredths of a second), s. null = it has to be carried or takes for ever: no good rival. */
function timeAlone(track: Track, { racer }: RaceRobot): number | null {
  const run = new Run(track, racer), driver = new ComputerDriver(), most = track.map.par * 1.8
  while (!run.done && run.time < most) run.step(driver.act(run), STEP)
  return run.done && !run.tows ? run.time : null
}
