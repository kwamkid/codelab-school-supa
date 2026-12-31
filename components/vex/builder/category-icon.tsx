// Drawings for the categories of the parts bar. Flat line graphics on purpose (owner 31 Dec 2026): a picture of a
// real part here looked like a part you can pick. Same look as lucide: 24 box, currentColor, soft fill.

const hole = (x: number, y: number, r = 1) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
const soft = { fill: 'currentColor', fillOpacity: 0.18 }

const ICONS: Record<string, React.ReactNode> = {
  frequent: <path {...soft} d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z" />,
  pin: <><path {...soft} d="M10 11.2V5a2 2 0 0 1 4 0v6.2M10 13.8V19a2 2 0 0 0 4 0v-5.2" /><rect {...soft} x="7.5" y="11" width="9" height="3" rx="1.2" /><path d="M12 3v4M12 21v-4" /></>,
  beam: <><rect {...soft} x="1.5" y="8.5" width="21" height="7" rx="3.5" />{[5.25, 9.75, 14.25, 18.75].map((x) => hole(x, 12, 1.2))}</>,
  plate: <><rect {...soft} x="3" y="4.5" width="18" height="15" rx="2.5" />{[7, 12, 17].flatMap((x) => [8.5, 12, 15.5].map((y) => hole(x, y, 0.9)))}</>,
  structure: <><path {...soft} d="M2.5 6.5h19v11h-19z" /><path d="M2.5 9.5h19M2.5 14.5h19" />{[6, 10, 14, 18].map((x) => <path key={x} d={`M${x - 0.7} 12h1.4`} />)}</>,
  gusset: <><path {...soft} d="M4 3.5h6v10.5h10.5v6H4z" />{hole(7, 7)}{hole(7, 12)}{hole(7, 17)}{hole(12.5, 17)}{hole(17.5, 17)}</>,
  screw: <><path {...soft} d="M6.5 7.5a5.5 4.5 0 0 1 11 0z" /><path d="M9.5 7.5v11l2.5 3 2.5-3v-11M9.5 11.5l5-1.5M9.5 15l5-1.5M9.5 18.5l5-1.5" /></>,
  connector: <><path {...soft} d="M3.5 9.5h11v11h-11z" /><path {...soft} d="m3.5 9.5 5-5.5h11l-5 5.5zM14.5 9.5l5-5.5v11l-5 5.5z" />{hole(9, 15, 2)}</>,
  standoff: <><rect {...soft} x="8.5" y="5" width="7" height="14" rx="1" /><path d="M10.5 5V2.5h3V5M10.5 19v2.5h3V19M12 5v14" /></>,
  wheel: <><circle {...soft} cx="12" cy="12" r="9.5" /><circle cx="12" cy="12" r="5.5" />{hole(12, 12, 1.5)}<path d="M12 6.5v4M12 13.5v4M6.5 12h4M13.5 12h4" /></>,
  shaft: <><path {...soft} d="M4.3 16.8 16.8 4.3l2.9 2.9L7.2 19.7z" /><path {...soft} d="m8.2 10.2 5.6 5.6-2.6 2.6-5.6-5.6z" /></>,
  gear: <><path {...soft} d="M10.3 2.5h3.4l.5 2.7 2 .8 2.3-1.5 2.4 2.4-1.5 2.3.8 2 2.7.5v.6l-2.7 2-.8 2 1.5 2.3-2.4 2.4-2.3-1.5-2 .8-.5 2.7h-3.4l-.5-2.7-2-.8-2.3 1.5-2.4-2.4 1.5-2.3-.8-2-2.7-.5v-3.4l2.7-.5.8-2-1.5-2.3 2.4-2.4L7.8 6l2-.8z" />{hole(12, 12, 3)}</>,
  electronics: <><rect {...soft} x="3" y="5" width="18" height="14" rx="2.5" /><rect x="7" y="8" width="10" height="5" rx="1" /><path d="M7.5 16h.01M12 16h.01M16.5 16h.01" /></>,
  pulley: <><circle {...soft} cx="7" cy="12" r="4.5" /><circle {...soft} cx="18" cy="12" r="3" /><path d="m6.5 7.5 11.5 1.5M6.5 16.5 18 15" />{hole(7, 12)}{hole(18, 12, 0.6)}</>,
  turntable: <><ellipse {...soft} cx="12" cy="15" rx="9.5" ry="4.5" /><ellipse {...soft} cx="12" cy="11" rx="6.5" ry="3" /><path d="M8 4.5a7 7 0 0 1 8 0M16.2 2v2.7h-2.7" /></>,
  panel: <><path {...soft} d="M3 18.5V9q0-3.5 3.5-3.5H21v13z" /><path d="M7 14.5h10" /></>,
  pneumatic: <><rect {...soft} x="2" y="8" width="13" height="8" rx="1.5" /><path d="M9 8v8M9 12h12M21 9.5v5M4.5 8V5M12.5 8V5" /></>,
  own: <><path {...soft} d="m12 2.5 8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3z" /><path d="M3.5 7.3 12 12l8.5-4.7M12 12v9.5" /></>,
  other: <><rect {...soft} x="3.5" y="3.5" width="7" height="7" rx="1.5" /><circle {...soft} cx="17" cy="7" r="3.5" /><path {...soft} d="m7 13.5 4 7H3z" /><rect {...soft} x="13.5" y="13.5" width="7" height="7" rx="3.5" /></>,
}

export function CategoryIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[name] ?? ICONS.other}
    </svg>
  )
}
