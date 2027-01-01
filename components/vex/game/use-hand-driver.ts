// The player's hands: arrow keys, W A S D and the buttons on the screen all hold down the same four things of a HandDriver.

import { useCallback, useEffect, useRef, useState } from 'react'
import { HandDriver } from '@/lib/vex/game/drivers'

export type Hold = 'gas' | 'back' | 'left' | 'right'
const KEY: Record<string, Hold> = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'back', KeyS: 'back', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }

export function useHandDriver(active: boolean, onLeave: () => void) {
  const [driver] = useState(() => new HandDriver())
  const held = useRef(new Set<Hold>())
  const hold = useCallback((k: Hold, down: boolean) => {
    if (down) held.current.add(k)
    else held.current.delete(k)
    const on = (h: Hold) => +held.current.has(h)
    driver.held = { gas: on('gas') - on('back') * 0.6, steer: on('left') - on('right') }
  }, [driver])
  useEffect(() => {
    if (!active) return
    const press = (e: KeyboardEvent) => {
      if (e.code === 'Escape') return onLeave()
      if (!KEY[e.code] || e.metaKey || e.ctrlKey || e.altKey) return
      e.preventDefault()
      hold(KEY[e.code], true)
    }
    const lift = (e: KeyboardEvent) => { if (KEY[e.code]) hold(KEY[e.code], false) }
    const drop = () => (['gas', 'back', 'left', 'right'] as const).forEach((k) => hold(k, false))
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', lift)
    window.addEventListener('blur', drop)
    return () => {
      drop()
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', lift)
      window.removeEventListener('blur', drop)
    }
  }, [active, hold, onLeave])
  return { driver, hold }
}
