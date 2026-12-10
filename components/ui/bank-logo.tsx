// Bank logo = white mark on the bank's brand-colour circle (lib/banks.ts + public/banks/*.svg).
// Unknown bank → grey ฿ circle. Sizes/colours = `.bank-logo*` in globals.css.

import { cn } from '@/lib/utils'
import { bankFromName } from '@/lib/banks'

// full class names (Tailwind keeps only classes it can find written out)
const SIZE = { sm: 'bank-logo-sm', md: 'bank-logo-md', lg: 'bank-logo-lg' } as const

export function BankLogo({ name, size = 'md', className }: { name: string | null | undefined; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const bank = bankFromName(name)
  return (
    <span className={cn('bank-logo', SIZE[size], className)} data-bank={bank?.code || 'other'} aria-hidden>
      {bank
        // small svg from /public — no need for the next/image optimizer
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={`/banks/${bank.logo}.svg`} alt="" />
        : '฿'}
    </span>
  )
}
