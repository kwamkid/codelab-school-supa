import { useId } from "react";
import { cn } from "@/lib/utils";

/*
 * CodeLab logo loader: the logo starts as an outline, then a red "water"
 * wave rises inside it until it's full, and loops. Pure SVG (SMIL) — no
 * JS, no CSS keyframes. Same loader as VEX Hub.
 * Paths = public/logo-just-logo.svg (viewBox 311.9 × 278.3).
 */
const PATHS = [
  "M101.8,52.5c1.3-2.3,3.7-3.7,6.3-3.7h16.2c4,0,7.3-3.3,7.3-7.3V7.3c0-4-3.3-7.3-7.3-7.3h-31c-10.9,0-21,5.8-26.5,15.3L4.1,123.8c-5.5,9.5-5.5,21.1,0,30.6l62.7,108.5c5.5,9.5,15.6,15.3,26.5,15.3h31c4,0,7.3-3.3,7.3-7.3v-34.2c0-4-3.3-7.3-7.3-7.3h-16.2c-2.6,0-5-1.4-6.3-3.7l-46.6-80.8-1.3-2.2c-1.3-2.3-1.3-5,0-7.3l47.9-83h0Z",
  "M307.9,154.5l-62.7,108.5c-5.5,9.5-15.6,15.3-26.5,15.3h-31c-4,0-7.3-3.3-7.3-7.3v-34.2c0-4,3.3-7.3,7.3-7.3h16.2c2.6,0,5-1.4,6.3-3.7l47.9-83c.7-1.2,1-2.5,1-3.8s-.4-2.4-1-3.5l-47.9-83c-1.3-2.3-3.7-3.7-6.3-3.7h-16.2c-4,0-7.3-3.3-7.3-7.3V7.3c0-4,3.3-7.3,7.3-7.3h31c10.9,0,21,5.8,26.5,15.3l54.6,94.6,3.8,6.6,4.2,7.4c5.5,9.5,5.5,21.1,0,30.6h.1Z",
  "M237.1,155.1l-34.5,59.7c-.9,1.5-2.5,2.4-4.2,2.4h-84.6c-1.7,0-3.3-.9-4.2-2.4l-41.9-72.6c-.8-1.3-.1-3,1.3-3.5,19-6.5,49-8.8,88.8,13.3,23.9,13.3,50.9,10,76.2-.3,2.2-.9,4.2,1.4,3,3.5h.1Z",
];
const CIRCLES = [
  { cx: 190.2, cy: 121.7, r: 12.6 },
  { cx: 144.3, cy: 90.3, r: 8.1 },
  { cx: 164, cy: 44.6, r: 5.8 },
];

/** One wave period is 156 wide; the path spans 4 periods so it can slide. */
const WAVE =
  "M0,12 Q39,0 78,12 T156,12 T234,12 T312,12 T390,12 T468,12 T546,12 T624,12 V420 H0 Z";

export function BrandLoader({ className }: { className?: string }) {
  // Own id per loader: a clip shared with a hidden one would vanish with it.
  const clip = `water-${useId().replace(/\W/g, "")}`;
  return (
    <svg viewBox="0 0 311.9 278.3" className={cn("h-16 w-auto text-[var(--cl-red)]", className)} role="img" aria-label="Loading">
      <defs>
        <clipPath id={clip}>
          {PATHS.map((d) => (
            <path key={d} d={d} />
          ))}
          {CIRCLES.map((c) => (
            <circle key={c.cx} {...c} />
          ))}
        </clipPath>
      </defs>

      {/* Outline (empty logo) */}
      <g fill="none" stroke="currentColor" strokeWidth="5" opacity="0.45">
        {PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
        {CIRCLES.map((c) => (
          <circle key={c.cx} {...c} />
        ))}
      </g>

      {/* Water: a wave sliding sideways while the level rises, clipped to the logo */}
      <g clipPath={`url(#${clip})`}>
        <g>
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0 290; 0 -14; 0 -14"
            keyTimes="0; 0.85; 1"
            dur="2.6s"
            repeatCount="indefinite"
          />
          <path d={WAVE} fill="currentColor">
            <animateTransform
              attributeName="transform"
              type="translate"
              from="0 0"
              to="-156 0"
              dur="1.1s"
              repeatCount="indefinite"
            />
          </path>
        </g>
      </g>
    </svg>
  );
}
