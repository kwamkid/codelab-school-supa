// The button catapult drawn from the side (targets are to the right): how to build it and how to shoot it.
// One drawing with shared geometry, so the parts always line up. Also printed on the mission cards
// (scripts/marketing/mission-cards.tsx).

const PIVOT = { x: 240, y: 130 }
const LATCH = { x: 76, y: 226 }

export type CatapultPart = 'post' | 'arm' | 'cup' | 'latch' | 'band'
export type BuildStep = { caption: string; parts: CatapultPart[] }

const ALL: CatapultPart[] = ['post', 'arm', 'cup', 'latch', 'band']
/** Arm angle with nothing pulling it / held by the hook / after firing */
const REST = 28

type Stage = { caption: string; arm: number; latch: number; ball?: 'cup' | 'air'; arrow?: string; parts?: CatapultPart[] }

const SHOOT: Stage[] = [
  { caption: 'ดึงแขนลง', arm: REST, latch: 0, arrow: 'M72 14v70m-14-16 14 16 14-16' },
  { caption: 'แขนล็อกเอง แล้วค่อยวางลูกบอล', arm: 0, latch: 0, ball: 'cup' },
  { caption: 'กดปุ่มสีแดง แขนดีดขึ้น', arm: 104, latch: -24, ball: 'air', arrow: 'M34 124v70m-14-16 14 16 14-16' },
]

function rotate(x: number, y: number, deg: number) {
  const a = (deg * Math.PI) / 180
  const dx = x - PIVOT.x
  const dy = y - PIVOT.y
  return { x: PIVOT.x + dx * Math.cos(a) - dy * Math.sin(a), y: PIVOT.y + dx * Math.sin(a) + dy * Math.cos(a) }
}

function Catapult({ stage: s }: { stage: Stage }) {
  const has = (part: CatapultPart) => (s.parts ?? ALL).includes(part)
  // Front end of the arm: the rubber band pulls it down, so the cup end flies up
  const front = rotate(290, 108, s.arm)
  return (
    <svg viewBox={s.parts ? '0 84 440 206' : '0 -60 440 350'} role="img" aria-label={s.caption} className="cut-view" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="M8 272H432" stroke="currentColor" strokeWidth="3" opacity=".35" />
      <path d="M64 254H372" stroke="var(--tone-slate)" strokeWidth="24" />
      {!s.parts && <path d="M130 240v30M336 240v30" stroke="var(--tone-blue)" strokeWidth="18" strokeLinecap="butt" />}
      {has('post') && <path d={`M${PIVOT.x - 34} 244 ${PIVOT.x} ${PIVOT.y} ${PIVOT.x + 34} 244`} stroke="var(--tone-slate)" strokeWidth="14" />}
      {has('band') && <path d={`M${front.x} ${front.y} 356 244`} stroke="var(--tone-orange)" strokeWidth="6" />}
      {has('arm') && (
        <g transform={`rotate(${s.arm} ${PIVOT.x} ${PIVOT.y})`}>
          <path d="M84 200 290 108" stroke="var(--tone-green)" strokeWidth="14" />
          {has('cup') && (
            <g transform="translate(134 172) rotate(-24)">
              {s.ball === 'cup' && <circle cy="-28" r="20" fill="var(--tone-yellow)" />}
              <path d="M-27-28Q-25 0 0 0T27-28Z" fill="var(--tone-aqua)" />
            </g>
          )}
        </g>
      )}
      {has('post') && <circle cx={PIVOT.x} cy={PIVOT.y} r="9" fill="currentColor" />}
      {has('latch') && (
        <>
          <g transform={`rotate(${s.latch} ${LATCH.x} ${LATCH.y})`}>
            <path d={`M34 ${LATCH.y}H${LATCH.x}V184H96`} stroke="var(--tone-violet)" strokeWidth="11" />
            <path d={`M20 ${LATCH.y - 12}H48`} stroke="var(--tone-red)" strokeWidth="16" />
          </g>
          <circle cx={LATCH.x} cy={LATCH.y} r="6" fill="currentColor" />
        </>
      )}
      {s.ball === 'air' && (
        <>
          <path d="M318 44q34-18 62-8" stroke="currentColor" strokeWidth="3" strokeDasharray="2 10" />
          <circle cx="404" cy="48" r="19" fill="var(--tone-yellow)" />
        </>
      )}
      {s.arrow && <path d={s.arrow} stroke="currentColor" strokeWidth="5" />}
    </svg>
  )
}

/** No `build` = how to shoot; with `build` = how to put it together */
export function CatapultSteps({ build }: { build?: BuildStep[] }) {
  const stages: Stage[] = build ? build.map((b) => ({ ...b, arm: REST, latch: 0 })) : SHOOT
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {stages.map((s, i) => (
        <figure key={s.caption} className="space-y-2">
          <Catapult stage={s} />
          <figcaption className="text-base font-semibold">{i + 1}. {s.caption}</figcaption>
        </figure>
      ))}
    </div>
  )
}
