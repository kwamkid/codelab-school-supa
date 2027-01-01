// lib/vex/pneumatics.ts — air: cylinders with a rod that slides, and whether the air really gets to them. Pure maths.
// Air runs from joint to joint: a fitting screwed in (dock 4), a plug pushed in (dock 5), a tube between two push-in openings.

export interface CylinderSpec {
  /** how far the rod comes out, mm */
  stroke: number
  /** the rod starts here and points to -x, part space */
  shoulder: number
  /** thickness of the rod, radius */
  r: number
}
export const CYLINDERS: Record<string, CylinderSpec> = {
  'v5_276-8642': { stroke: 25, shoulder: -36.13, r: 2 },
  'v5_276-8644': { stroke: 50, shoulder: -48.63, r: 2 },
  'v5_276-8750-v8': { stroke: 75, shoulder: -61.13, r: 2 },
}

