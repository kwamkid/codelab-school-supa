// Best time on this device, per map and per child. For fun only: results that count will come from the room's referee.

const key = (map: string, who: string) => `vex-race-best:${map}:${who}`
export function readBest(map: string, who: string): number | null {
  try { return Number(localStorage.getItem(key(map, who))) || null } catch { return null }
}
export function keepBest(map: string, who: string, time: number) {
  try { localStorage.setItem(key(map, who), String(time)) } catch { /* storage blocked: no best time then */ }
}
