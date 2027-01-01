// lib/vex/shape.ts — is this the same solid, and how is it turned? Pure maths on triangle lists (9 numbers per triangle, mm).
// Used to find the parts of a CAD file in our library (import-match.ts); scripts/add-part-shapes.mjs runs shapeOf over the library.

import { Quaternion, Vector3 } from 'three'

export type Tris = Float32Array

export const QUARTERS: Quaternion[] = []
for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) {
  const up = new Vector3().setComponent(i % 3, i < 3 ? 1 : -1)
  const face = i === 4 ? new Quaternion(1, 0, 0, 0) : new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up)
  QUARTERS.push(face.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (k * Math.PI) / 2)))
}

