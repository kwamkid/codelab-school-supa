// lib/vex/pin.ts — what a student's 6-digit PIN may be (used by the parent sheet and the server).

export const PIN_LENGTH = 6
export const cleanPin = (v: unknown) => String(v ?? '').replace(/\D/g, '').slice(0, PIN_LENGTH)

/** Why this PIN is refused (Thai), or null. `birthdate` = YYYY-MM-DD. */
export function pinProblem(pin: string, birthdate?: string | null): string | null {
  if (!/^\d{6}$/.test(pin)) return `PIN ต้องเป็นตัวเลข ${PIN_LENGTH} ตัว`
  const steps = new Set([...pin].slice(1).map((d, i) => Number(d) - Number(pin[i])))
  const easy = (steps.size === 1 && [0, 1, -1].includes([...steps][0])) || /^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin)
  if (easy) return 'PIN นี้เดาง่ายเกินไป ลองเลขอื่น'
  if (birthdate) {
    const [y, m, d] = birthdate.slice(0, 10).split('-')
    const years = [y.slice(2), String(Number(y) + 543).slice(2)]
    if (years.some((yy) => [d + m + yy, yy + m + d, m + d + yy].includes(pin))) return 'อย่าใช้วันเกิดเป็น PIN'
  }
  return null
}
