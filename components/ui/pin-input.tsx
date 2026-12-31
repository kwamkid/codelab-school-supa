'use client'

// 6-digit PIN field (student sign-in, parent sheet). `hidden` = dots; type stays "text" so browsers
// neither offer to save it nor fill in somebody else's password.

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { PIN_LENGTH, cleanPin } from '@/lib/vex/pin'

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
      inputMode="numeric"
      autoComplete="off"
      maxLength={PIN_LENGTH}
      data-hidden={!!hidden}
      className={cn('pin-input', className)}
    />
  )
}
