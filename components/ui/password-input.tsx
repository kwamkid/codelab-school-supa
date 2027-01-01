'use client'

// Password field with the show/hide eye. Same props as Input.

import { forwardRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export const PasswordInput = forwardRef<HTMLInputElement, Omit<React.ComponentProps<'input'>, 'type' | 'ref'>>(({ className, ...props }, ref) => {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Input ref={ref} {...props} type={shown ? 'text' : 'password'} className={cn('pr-11', className)} />
      <Button variant="bare" size="icon" className="absolute right-0 top-0" aria-label={shown ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'} onClick={() => setShown(!shown)}>
        {shown ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  )
})
PasswordInput.displayName = 'PasswordInput'
