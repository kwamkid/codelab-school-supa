// Colours of a time slot by what it is — room/teacher availability and their legends. Values: --slot-* in globals.css.
// A normal class uses its subject's colour; `plain` is the fallback when the subject has none.

export const SLOT_COLORS = {
  makeup: { bg: 'var(--slot-makeup)', line: 'var(--slot-makeup-line)', text: 'text-purple-800' },
  trial: { bg: 'var(--slot-trial)', line: 'var(--slot-trial-line)', text: 'text-orange-800' },
  done: { bg: 'var(--slot-done)', line: 'var(--slot-done-line)', text: 'text-white' },
  plain: { bg: 'var(--slot-plain)', line: 'var(--slot-plain-line)', text: 'text-gray-700' },
  free: { bg: 'var(--slot-free)', line: 'var(--slot-free-line)', text: 'text-green-800' },
} as const

export type SlotKind = keyof typeof SLOT_COLORS
