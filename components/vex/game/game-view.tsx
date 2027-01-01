'use client'

// The game over the builder: start page → driving → result. Only wires the pieces: what is drawn and worked out is in
// lib/vex/game, each screen has its own file here. The player's robot is the one on the table (RaceRobot from the engine).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Loading } from '@/components/ui/loading'
import { Progress } from '@/components/ui/progress'
import { tr } from '@/lib/i18n'
import { ComputerDriver } from '@/lib/vex/game/drivers'
import { MAPS } from '@/lib/vex/game/maps'
import type { RaceRobot } from '@/lib/vex/game/model'
import { RaceStage, type Call, type Entry, type Hud, type Outcome } from '@/lib/vex/game/stage'
import { Track } from '@/lib/vex/game/track'
import { freeAll } from '@/lib/vex/game/world'
import type { VexPart } from '@/lib/vex/parts'
import { keepBest, readBest } from './best-time'
import { DriveHud } from './drive-hud'
import { ResultPage } from './result-page'
import { RobotMaker } from './robot-maker'
import { StartPage } from './start-page'
import { useHandDriver } from './use-hand-driver'

const RIVALS = 3

interface Props {
  /** null = this model cannot drive, undefined = still being prepared */
  robot: RaceRobot | null | undefined
  name: string
  /** saved build on the table: the computer takes other robots first */
  buildId: string | null
  catalog: Map<string, VexPart>
  /** whose best time: student id, or 'staff' */
  who: string
  onClose: () => void
}

export default function GameView({ robot, name, buildId, catalog, who, onClose }: Props) {
  const map = MAPS[0]
  const track = useMemo(() => new Track(map), [map])
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<RaceStage | null>(null)
  const maker = useRef<RobotMaker | null>(null)
  const [screen, setScreen] = useState<'home' | 'rivals' | 'drive' | 'result'>('home')
  /** share of the computer's robots that are ready */
  const [ready, setReady] = useState(0)
  const [hud, setHud] = useState<Hud | null>(null)
  const [call, setCall] = useState<Call>(null)
  const [result, setResult] = useState<(Outcome & { record: boolean }) | null>(null)
  const [best, setBest] = useState(() => readBest(map.id, who))
  const rivals = useRef<Entry[]>([])

  useEffect(() => {
    const m = new RobotMaker(catalog)
    maker.current = m
    return () => { maker.current = null; m.free() }
  }, [catalog])

  useEffect(() => {
    if (!robot || !box.current) return
    const s = new RaceStage(box.current, track, {
      hud: setHud, call: setCall,
      end: (o) => {
        const before = readBest(map.id, who), record = !before || o.time < before
        if (record) { keepBest(map.id, who, o.time); setBest(o.time) }
        setResult({ ...o, record })
        setScreen('result')
      },
    })
    stage.current = s
    return () => { stage.current = null; s.dispose() }
  }, [robot, track, map, who])
  useEffect(() => () => { if (robot) freeAll(robot.model.group) }, [robot])

  const home = useCallback(() => { stage.current?.idle(); setScreen('home') }, [])
  const { driver, hold } = useHandDriver(screen === 'drive', home)

  const begin = (against: Entry[]) => {
    if (!robot) return
    rivals.current = against
    setScreen('drive')
    stage.current?.begin([{ robot, driver, name }, ...against])
  }
  const meetRivals = async () => {
    if (!robot || !maker.current) return
    setReady(0)
    setScreen('rivals')
    const found = await maker.current.rivals(track, robot, buildId, RIVALS, setReady).catch(() => [])
    if (!stage.current) return // closed meanwhile
    if (found.length) return begin(found.map((r) => ({ robot: r.robot, name: r.name, driver: new ComputerDriver() })))
    toast.error(tr('โหลดหุ่นคู่แข่งไม่สำเร็จ ลองอีกครั้ง'))
    setScreen('home')
  }

  const mini = useCallback((cv: HTMLCanvasElement | null) => { if (stage.current) stage.current.mini = cv }, [])

  return (
    <div className="race" role="region" aria-label={tr('แข่งรถหุ่นยนต์')}>
      <div ref={box} className="race-view" />
      {screen === 'drive' && hud && <DriveHud hud={hud} call={call} mini={mini} hold={hold} onHelp={() => driver.askHelp()} onLeave={home} />}
      {screen !== 'drive' && (
        <div className="race-page">
          {robot === undefined && <div className="race-card"><Loading text={tr('กำลังพาหุ่นลงสนาม')} /></div>}
          {robot === null && (
            <div className="race-card">
              <h2 className="race-title">{tr('หุ่นตัวนี้ยังวิ่งไม่ได้')}</h2>
              <p>{tr('ยังไม่มีมอเตอร์ที่หมุนล้อได้ เช็คเพลาระหว่างมอเตอร์กับล้อ')}</p>
              <Button size="lg" onClick={onClose}><Wrench /> {tr('กลับไปต่อหุ่น')}</Button>
            </div>
          )}
          {robot && screen === 'home' && <StartPage track={track} name={name} best={best} onAlone={() => begin([])} onRivals={meetRivals} onClose={onClose} />}
          {screen === 'rivals' && (
            <div className="race-card" role="status">
              <Loading text={tr('กำลังพาหุ่นคู่แข่งลงสนาม')} />
              <Progress value={Math.round(ready * 100)} aria-label={tr('คืบหน้า')} />
            </div>
          )}
          {screen === 'result' && result && <ResultPage result={result} best={best} par={map.par} onAgain={() => begin(rivals.current)} onHome={home} onClose={onClose} />}
        </div>
      )}
    </div>
  )
}
