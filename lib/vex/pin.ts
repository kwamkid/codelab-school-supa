// lib/vex/pin.ts — a student's PIN for the 3D builder: 6 letters + digits made by us, never chosen by anyone.
// No 0 O 1 I L: they look alike when a child copies them.

export const PIN_LENGTH = 6
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'
const DIGITS = '23456789'

/** What was typed → capital letters and digits only */
export const cleanPin = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, PIN_LENGTH)

/** `pick(n)` = random whole number below n (the server passes crypto.randomInt). Letter-digit in turn: mixes both, spells no word. */
export const makePin = (pick: (below: number) => number) => {
  const first = pick(2)
  return Array.from({ length: PIN_LENGTH }, (_, i) => {
    const from = (i + first) % 2 ? DIGITS : LETTERS
    return from[pick(from.length)]
  }).join('')
}
