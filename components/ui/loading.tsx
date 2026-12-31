'use client'

import { useEffect } from 'react'
import { BrandLoader } from '@/components/ui/brand-loader'
import { cn } from '@/lib/utils'

interface LoadingProps {
  fullScreen?: boolean
  size?: 'sm' | 'md' | 'lg'
  text?: string
  className?: string
}

const sizeConfig = {
  sm: { logo: 'h-10', text: 'text-sm' },
  md: { logo: 'h-16', text: 'text-base' },
  lg: { logo: 'h-20', text: 'text-lg' },
}

export function Loading({
  fullScreen = false,
  size = 'md',
  text,
  className,
}: LoadingProps) {
  // Prevent body scroll when fullScreen
  useEffect(() => {
    if (!fullScreen) return
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [fullScreen])

  const config = sizeConfig[size]

  const content = (
    <div className="text-center">
      <BrandLoader className={cn('mx-auto', config.logo)} />
      {text && (
        <p className={cn('text-muted-foreground mt-3 font-medium', config.text)}>
          {text}
        </p>
      )}
    </div>
  )

  if (fullScreen) {
    return (
      <div className={cn(
        'fixed inset-0 z-[60] flex items-center justify-center bg-background/95 backdrop-blur-sm',
        className
      )}>
        {content}
      </div>
    )
  }

  return (
    <div className={cn('flex items-center justify-center', className)}>
      {content}
    </div>
  )
}

// Full-screen overlay — blocks scroll, covers everything.
// Logo-only by default (no text) so there's only ONE full-screen loading look.
export function PageLoading({ text }: { text?: string } = {}) {
  return <Loading fullScreen size="lg" text={text} />
}

// Inline loading — tiny spinner for table cells / inline text
export function InlineLoading({ className }: { className?: string } = {}) {
  return (
    <svg
      className={cn('animate-spin h-4 w-4 text-muted-foreground/60', className)}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

// Section-level loading — same water-filling logo, centered within parent
export function SectionLoading({ text }: { text?: string } = {}) {
  return <Loading text={text} className="min-h-[200px] py-12" />
}
