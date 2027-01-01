// lib/vex/extra-joints.ts — joints measured by hand, for parts whose own GLB has none for the way they really go together.
// Same row format as scene.extras.snap (header of snap.ts), added on top of it when the part is loaded.
// New pair that fits in one fixed way (a battery in its brain …) = one kind-6 row on each side: same number, opposite sign.

type Row = number[]

/** Round hole you can only lay against another one: slots, retainer posts, thin sheets. */
const face = (x: number, y: number, z: number, n: [number, number, number], r = 2.1): Row => [0, x, y, z, ...n, r, 0, 0]
/** Part that fits its partner in one way: p = meeting point, n = towards the partner, u = lines up with the partner's u. */
const dock = (code: number, p: [number, number, number], n: [number, number, number], u: [number, number, number], turn = 360, travel = 0): Row => [6, ...p, ...n, code, turn, travel, ...u]

const UP: [number, number, number] = [0, 0, 1]
const DOWN: [number, number, number] = [0, 0, -1]

/** Pegs of the V5 brain flanges, along y. */
const flangePegs = (ys: number[], l: number): Row[] => ys.map((y) => [2, -4, y, 0.8, -1, 0, 0, 2.07, 0, l])
/** Mounting slots of the V5 sensors: two, 38.1 apart. */
const sensorSlots = (bottom: number, top: number): Row[] =>
  [-19.05, 19.05].flatMap((x) => [0, -6.35, 6.35].flatMap((y) => [face(x, y, bottom, DOWN), face(x, y, top, UP)]))
/** Holes of a thin IQ sheet: all of them, or only the rim. */
const sheet = (cols: number, rows: number, rim: boolean): Row[] => {
  const out: Row[] = []
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if (rim && c && r && c < cols - 1 && r < rows - 1) continue
      const x = (c - (cols - 1) / 2) * 12.7
      const z = (r - (rows - 1) / 2) * 12.7
      out.push(face(x, 0.13, z, [0, 1, 0], 1.85), face(x, -0.13, z, [0, -1, 0], 1.85))
    }
  }
  return out
}
const posts = [-6.35, 6.35].flatMap((x) => [-6.35, 6.35].map((y) => face(x, y, 1.6, UP)))

/** Square bore of the high strength wheels, gears and sprockets: a shaft insert goes in from either side (middle hole at x = z = 0, axis y). */
const bore = (half: number): Row[] => [1, -1].map((s) => dock(-3, [0, s * half, 0], [0, s, 0], [1, 0, 0], 90))
const insert: Row[] = [dock(3, [0, 0, -1], UP, [1, 0, 0], 90)]
const filler: Row[] = [dock(3, [0, 0, -6.35], UP, [1, 0, 0], 90), dock(3, [0, 0, 6.35], DOWN, [1, 0, 0], 90)]
const HS_BORES: Record<number, string[]> = {
  6.35: [
    '276-8106', '276-8098', '276-8026', '276-7771', '276-3526', '276-3525', '276-8107', '276-8103', '276-8030', '276-2251', '276-8328', '276-7572', '276-8329',
    '276-8330', '276-7747', '276-7573', '276-7748', '276-7573-v2', '276-7749',
  ],
  6.67: ['276-3876', '276-3877', '276-3878', '276-3879', '276-3880'],
  6.99: ['276-2185'],
  8.25: ['276-1489', '276-1496', '276-1497'],
  9.96: ['276-1902'],
  4.94: ['276-5034', '276-5035', '276-3438'],
}

/** Screw holes around the bore of a gear (axis y), both faces. The scan found only some of each ring. */
const rings = (half: number, list: [number, number[]][]): Row[] =>
  [1, -1].flatMap((s) => list.flatMap(([r, at]) => at.map((deg) => {
    const a = (deg * Math.PI) / 180
    return face(r * Math.cos(a), s * half, r * Math.sin(a), [0, s, 0], 2.09)
  })))
const around = (n: number, from = 0) => Array.from({ length: n }, (_, i) => from + (i * 360) / n)
/** 1/2" grid of the V2 gears */
const V2_RINGS: [number, number[]][] = [[12.7, around(4)], [17.96, around(4, 45)], [25.4, around(4)], [28.4, [...around(4, 26.565), ...around(4, 63.435)]]]
const GEAR_HOLES: Record<string, Row[]> = {
  'v5_276-3438': [...rings(6.35, [[38.1, around(12)]]), ...rings(2.29, [[25.4, around(8)], [12.7, around(2)]])],
  'v5_276-7573-v2': rings(6.35, V2_RINGS),
  'v5_276-7749': rings(6.35, [...V2_RINGS, [35.92, around(4, 45)]]),
  'v5_276-3878': rings(2.29, [[12.7, around(4)]]),
}

/** Air: M5 thread of a fitting (4) in the threaded hole of a cylinder, valve, tank or regulator (-4); plug (5) in a push-in opening (-5). */
const thread = (p: [number, number, number], n: [number, number, number] = [0, -1, 0]) => dock(4, p, n, n[0] ? [0, 1, 0] : [1, 0, 0], 45)
const m5 = (p: [number, number, number], n: [number, number, number] = [0, -1, 0]) => dock(-4, p, n, n[0] ? [0, 1, 0] : [1, 0, 0], 45)
const pushIn = (p: [number, number, number], n: [number, number, number]) => dock(-5, p, n, n[0] ? [0, 1, 0] : [1, 0, 0], 45)

export const EXTRA_JOINTS: Record<string, Row[]> = {
  'v5_276-8642': [m5([-20.87, -6, 0]), m5([38.62, -6, 0])],
  'v5_276-8644': [m5([-33.38, -6, 0]), m5([51.13, -6, 0])],
  'v5_276-8750-v8': [m5([-45.88, -6, 0]), m5([63.62, -6, 0])],
  'v5_276-8750-v10': [m5([-6, -18.19, -7.65]), m5([6, -18.19, -7.65]), m5([12.7, -7.69, -7.75], [1, 0, 0]), m5([-12.7, -7.69, -7.75], [-1, 0, 0])],
  'v5_276-8750-v5': [m5([-97.1, -7.69, 0])],
  'v5_276-8750-v6': [m5([-12.53, 9.73, -17.42], [-1, 0, 0]), m5([12.47, 9.73, -17.42], [1, 0, 0])],
  'v5_276-8750': [thread([0, -7, 0]), pushIn([0, 11, 0], [0, 1, 0])],
  'v5_276-8750-v2': [thread([0, -10.05, -6.04]), pushIn([0, 8.45, 11.64], [0, 0, 1])],
  'v5_276-8750-v3': [thread([7.59, -9.7, 0]), pushIn([-12.6, -1.9, 0], [-1, 0, 0])],
  'v5_-old-cylinder-fitting-kq2s04-m5-': [thread([0, -6.25, 0]), pushIn([0, 9.35, 0], [0, 1, 0])],
  'v5_276-8750-v4': [pushIn([0, 12.1, 0], [0, 1, 0]), pushIn([18.7, -6.54, 0], [1, 0, 0]), pushIn([-18.7, -6.54, 0], [-1, 0, 0])],
  'v5_276-8750-v7': [pushIn([-23.2, 0, -9.1], [-1, 0, 0]), pushIn([23.2, 0, -9.1], [1, 0, 0])],
  'v5_276-8750-v9': [dock(5, [0, 1.2, 0], [0, -1, 0], [1, 0, 0], 45)],
  ...Object.fromEntries(Object.entries(HS_BORES).flatMap(([half, ids]) => ids.map((id) => [`v5_${id}`, [...bore(Number(half)), ...(GEAR_HOLES[`v5_${id}`] ?? [])]]))),
  'v5_276-3881': insert,
  'v5_276-3881-v2': insert,
  // High strength shaft adapters are as long as the bore they fill
  'v5_276-8034': filler,
  'v5_276-8235': filler,

  // IQ 2nd gen: the battery slides into the brain from below, its button end sticks out
  'iq_g2-228-6480': [dock(1, [49.45, 0, -5.71], DOWN, [1, 0, 0])],
  'iq_g2-228-7045': [dock(-1, [52.7, 11.95, 0], [0, 1, 0], [1, 0, 0])],

  // V5: the battery sits in clips anywhere along its flat side; the clips are screwed to the robot
  'v5_276-4811': [dock(2, [0, 0, -15.2], DOWN, [1, 0, 0], 180, 144)],
  'v5_276-6020': [dock(-2, [0, 0, -3.6], UP, [0, 1, 0], 180)],

  // V5 brain: flanges push into the holes along its sides
  'v5_274-4810-003': [...flangePegs([-12.7, 12.7], 5.3), ...flangePegs([-38.1, 38.1], 4.1)],
  'v5_276-4810-002': flangePegs([-19.05, 19.05], 5.2),

  // V5 sensors, gusset and retainers
  'v5_276-4852': sensorSlots(-11.6, -7),
  'v5_276-7043': sensorSlots(-12.1, -7.6),
  'v5_276-1110-v2': [-12.7, 0, 12.7].flatMap((a) => [
    face(6.35, 0, a, [1, 0, 0]), face(5.6, 0, a, [-1, 0, 0]), face(-0.7, a, -22.2, DOWN), face(-0.7, a, -21.4, UP),
  ]),
  'v5_276-6482': [face(4.2, 0, 1.6, UP), face(4.2, 0, -4.7, DOWN)],
  'v5_276-8020': [face(5, 0, 1.6, UP), face(5, 0, -4.7, DOWN)],
  'v5_276-6483': posts,
  'v5_276-8022': posts,

  // IQ thin plastic sheets
  'iq_228-2500-2710': sheet(12, 2, false),
  'iq_228-2500-2711': sheet(6, 6, true),
  'iq_228-2500-2712': sheet(12, 6, true),
}

const steps = (n: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 12.7)

const cylinder = (fork: number, shoulder: number): Row[] => [
  ...[[6, 1], [-2, 1], [2, -1], [-6, -1]].map(([z, n]) => [0, fork, 0, z, 0, 0, n, 2.04, 0, 4]),
  [2, shoulder, 0, 0, -1, 0, 0, 2.04, 0, 20],
]

/** IQ plate: big holes every 12.7 mm, smaller ones between them, all the way through */
const plate = (long: number, wide: number): Row[] =>
  [[long, wide], [long - 1, wide - 1]].flatMap(([a, b]) => steps(a).flatMap((x) => steps(b).flatMap((y) => [2.3, -2.3].map((z) => [0, x, y, z, 0, 0, Math.sign(z), 2.09, 0, 0]))))

/** Used instead of what the scan found: for parts where it took inner walls for holes. */
export const OWN_JOINTS: Record<string, Row[]> = {
  // 4x16 plate: the scan missed a third of the holes and took others for square ones, so a shaft was stuck in them
  'iq_228-2500-046': plate(16, 4),
  // Air cylinders: the fork at the far end, and the threaded rod (the scan took it for a hole)
  'v5_276-8642': cylinder(51.38, -36.13),
  'v5_276-8644': cylinder(63.87, -48.63),
  'v5_276-8750-v8': cylinder(76.37, -61.13),
  // Lock nuts: their CAD hole is narrower than the thread of the screw, so the scan's joints refused every screw.
  // One joint only, on the flat side: the nylon ring or the washer always ends up where it belongs (the low profile nut is the same both ways).
  'v5_275-1027': [[0, 0, 0, -2.45, 0, 0, -1, 2.28, 0, 0]],
  'v5_275-1026': [[0, 0, 1.79, 0, 0, 1, 0, 2.28, 0, 0]],
  'v5_276-7767': [2.38, -2.38].map((z) => [0, 0, 0, z, 0, 0, Math.sign(z), 2.28, 0, 0]),
  // V5 brain: seven holes on each long side, four on each end, four screw holes underneath
  'v5_276-4810': [
    ...steps(7).flatMap((x) => [49.91, -49.91].map((y) => [0, x - 1.02, y, -11.5, 0, Math.sign(y), 0, 2, 0, 8.9])),
    ...steps(4).flatMap((y) => [67.94, -69.98].map((x) => [0, x, y, -11.5, Math.sign(x), 0, 0, 2, 0, 7])),
    ...[-39.12, 37.08].flatMap((x) => [-19.05, 19.05].map((y) => [0, x, y, -15.75, 0, 0, -1, 2.1, 0, 6.5])),
  ],
}

/** All joints of a part: what the scan found, put right. */
export function jointRows(id: string, scanned: Row[] | undefined, plain: boolean): Row[] {
  const rows = [...(OWN_JOINTS[id] ?? scanned ?? []), ...(EXTRA_JOINTS[id] ?? [])]
  // no plain IQ beam or plate has a square hole: the scan saw some of the small round ones so
  return plain ? rows.map((r) => (r[0] === 1 ? [0, ...r.slice(1, 7), 2.09, ...r.slice(8)] : r)) : rows
}
/** IQ or GO beam or plate that turns freely on a shaft */
export const isPlain = (p: { s: string; c: string; name: string }) => p.s !== 'v5' && /^(beam|plate)$/.test(p.c) && !/Lock/.test(p.name)
