'use client'

// PIN field (students' 3D builder). `hidden` = dots; type stays "text" so browsers neither offer to save it
// nor fill in somebody else's password.

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { cleanPin } from '@/lib/vex/pin'

type PinInputProps = Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type' | 'hidden'> & {
  value: string
  onChange: (pin: string) => void
  hidden?: boolean
}

export function PinInput({ value, onChange, hidden, className, ...props }: PinInputProps) {
  return (
    <Input
      {...props}
      value={value}
      onChange={(e) => onChange(cleanPin(e.target.value))}
      autoComplete="off"
      autoCapitalize="characters"
      autoCorrect="off"
      spellCheck={false}
      data-hidden={!!hidden}
      className={cn('pin-input', className)}
    />
  )
}
