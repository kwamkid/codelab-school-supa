// lib/vex/motion-keys.ts — which keyboard keys run which part of the model in preview mode. Kept per kind of control
// (first lift, first claw …), so the same keys work on every model. Pure, except for the two storage calls.

export type KeyPair = [string, string]

const STORE = 'vex-motion-keys'
const DEFAULTS: KeyPair[] = [['KeyQ', 'KeyA'], ['KeyW', 'KeyS'], ['KeyE', 'KeyD'], ['KeyR', 'KeyF'], ['KeyT', 'KeyG'], ['KeyY', 'KeyU'], ['KeyI', 'KeyK'], ['KeyO', 'KeyL']]
/** H switches between turning and sliding the view; arrows drive; Esc leaves */
const usable = (code: string) => /^(Key[A-Z]|Digit\d|Numpad\d)$/.test(code) && code !== 'KeyH'

export const keyName = (code: string) => code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ')
export const canUseKey = usable

/** 'lift1', 'claw1', 'lift2' … for a list of control kinds */
export function controlSlots(kinds: string[]): string[] {
  const seen: Record<string, number> = {}
  return kinds.map((k) => `${k}${(seen[k] = (seen[k] ?? 0) + 1)}`)
}

/** Keys of each slot: the chosen ones first, the others get a free default. */
export function resolveKeys(slots: string[], chosen: Record<string, KeyPair>): (KeyPair | undefined)[] {
  const taken = new Set(slots.flatMap((s) => chosen[s] ?? []))
  const free = DEFAULTS.filter((pair) => !pair.some((k) => taken.has(k)))
  return slots.map((s, i) => {
    if (chosen[s]) return chosen[s]
    const own = free.indexOf(DEFAULTS[i])
    // later controls keep their own default when it is still free
    const at = own >= 0 ? own : free.findIndex((pair) => !DEFAULTS.slice(0, slots.length).includes(pair))
    return at < 0 ? undefined : free.splice(at, 1)[0]
  })
}

/** Give one side of a control another key; whoever had it gets the old key. */
export function assignKey(slots: string[], keys: (KeyPair | undefined)[], at: number, side: 0 | 1, code: string): Record<string, KeyPair> {
  const next = keys.map((pair) => (pair ? ([...pair] as KeyPair) : (['', ''] as KeyPair)))
  const old = next[at][side]
  for (const pair of next) for (const n of [0, 1] as const) if (pair[n] === code) pair[n] = old
  next[at][side] = code
  return Object.fromEntries(slots.map((s, i) => [s, next[i]]))
}

export function loadKeys(): Record<string, KeyPair> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, KeyPair>
    return Object.fromEntries(Object.entries(raw).filter(([, p]) => Array.isArray(p) && p.length === 2 && p.every((k) => k === '' || usable(k))))
  } catch {
    return {}
  }
}
export function saveKeys(keys: Record<string, KeyPair> | null) {
  try {
    if (keys) localStorage.setItem(STORE, JSON.stringify(keys))
    else localStorage.removeItem(STORE)
  } catch { /* private window: the keys last until the page is closed */ }
}
