// Drawings for the robot stats. Same look as category-icon.tsx: 24 box, currentColor, soft fill.

import type { StatKey } from '@/lib/vex/stats'

const soft = { fill: 'currentColor', fillOpacity: 0.2 }

const ICONS: Record<StatKey, React.ReactNode> = {
  // speedometer
  speed: <><path {...soft} d="M3 18a9.5 9.5 0 1 1 18 0z" /><path d="M12 15.5 16 9M6 13.5h1M8 9l.7.7M12 7.2v1M17 13.5h1" /><circle cx="12" cy="15.5" r="1.2" /></>,
  // rocket start
  accel: <><path {...soft} d="M9 14.5c0-5.5 3.5-10 10.5-11.5C21 10 16 14.5 10.5 16z" /><circle cx="15" cy="8.5" r="1.5" /><path d="M9.5 10.5 5.5 11 3.5 14l5 .5M13.5 14.5 13 18.5l-3 2-.5-4.5M6.5 17.5l-3 3M4 16.5l-1.5 1.5M7.5 20l-1.5 1.5" /></>,
  // robot against a box
  push: <><rect {...soft} x="13" y="7" width="8.5" height="12" rx="1.5" /><path d="M13 13h8.5M2 13h8M7 9.5l3.5 3.5L7 16.5M2 9.5h2M2 16.5h2" /></>,
  // wheel pushed from both sides
  side: <><rect {...soft} x="8.5" y="3.5" width="7" height="17" rx="2.5" /><path d="M8.5 8h7M8.5 12h7M8.5 16h7M1.5 12H6M4 9.5 6.2 12 4 14.5M22.5 12H18M20 9.5 17.8 12l2.2 2.5" /></>,
  // turning on the spot
  turn: <><rect {...soft} x="8.5" y="8" width="7" height="8" rx="1.5" /><path d="M20.5 12a8.5 8.5 0 0 1-15 5.5M3.5 12a8.5 8.5 0 0 1 15-5.5M18.8 3v3.7h-3.7M5.2 21v-3.7h3.7" /></>,
  // scales
  balance: <><path d="M12 3.5v16M7.5 20h9M4.5 7l7.5-1.5L19.5 7" /><path {...soft} d="M1.8 14 4.5 7l2.7 7a2.7 2.7 0 0 1-5.4 0zM16.8 14l2.7-7 2.7 7a2.7 2.7 0 0 1-5.4 0z" /></>,
  // battery
  endurance: <><rect {...soft} x="2" y="7" width="17" height="10" rx="2.5" /><path d="M22 10.5v3M11.5 8.8 8.5 12.2h4l-3 3.2" /></>,
  // wrench on a nut
  quality: <><path {...soft} d="M12 2.5 20 6v5.5c0 5-3.5 8.3-8 10-4.5-1.7-8-5-8-10V6z" /><path d="m8.2 12 2.7 2.7 5-5.4" /></>,
}

export function StatIcon({ name }: { name: StatKey }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[name]}
    </svg>
  )
}
