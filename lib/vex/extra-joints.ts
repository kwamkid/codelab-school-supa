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

export const EXTRA_JOINTS: Record<string, Row[]> = {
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

/** Used instead of what the scan found: for parts where it took inner walls for holes. */
export const OWN_JOINTS: Record<string, Row[]> = {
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
