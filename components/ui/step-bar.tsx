'use client'

// Step bar for long forms split into steps (owner 2026-12-10: the trip form was one very long page).
// Dots (step icon, else its number) joined by a line; done = green check, current = brand colour + label, the rest grey.
// On a phone only the current step shows its label so 5–6 steps fit in 390px. Tapping a dot jumps
// (the host decides whether a jump forward is allowed). Styles: .step-bar* in globals.css.

import { Check } from 'lucide-react'
import { Fragment } from 'react'

export interface StepBarStep { key: string; label: string; /** shown in the dot instead of the number (owner 2026-12-10) */ icon?: React.ComponentType<{ className?: string }> }

export function StepBar({ steps, current, done, onPick }: {
  steps: StepBarStep[]
  current: string
  /** keys already completed (check mark) */
  done?: Set<string>
  onPick?: (key: string) => void
}) {
  return (
    <ol className="step-bar">
      {steps.map((s, i) => {
        const state = s.key === current ? 'current' : done?.has(s.key) ? 'done' : 'todo'
        return (
          <Fragment key={s.key}>
            {i > 0 && <li aria-hidden className="step-bar-line" data-state={state === 'todo' ? 'todo' : 'done'} />}
            <li>
              <button type="button" className="step-bar-item press-flat" data-state={state} onClick={() => onPick?.(s.key)} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="step-bar-dot num">{state === 'done' ? <Check className="h-4 w-4" /> : s.icon ? <s.icon className="h-4 w-4" /> : i + 1}</span>
                <span className="step-bar-label">{s.label}</span>
              </button>
            </li>
          </Fragment>
        )
      })}
    </ol>
  )
}
