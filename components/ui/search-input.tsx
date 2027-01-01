'use client'

import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n/core'

interface SearchInputProps {
  placeholder?: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  /** opened by a press on a search button: ready to type at once */
  autoFocus?: boolean
  className?: string
  /** 'onDark' = white text/icon + glassy bg, for use on dark/colored backgrounds */
  variant?: 'default' | 'onDark'
}

export function SearchInput({
  placeholder = tr('ค้นหา...'),
  value,
  onChange,
  disabled = false,
  autoFocus,
  className,
  variant = 'default',
}: SearchInputProps) {
  const onDark = variant === 'onDark'
  return (
    <div className={cn('relative', className)}>
      <Search className={cn('absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4', onDark ? 'text-white/80' : 'text-gray-400')} />
      {/* type=search + no autofill: iOS keyboard shows "search", no AutoFill Contact bar; the native
          Safari ✕ is hidden by .search-input-field (we draw our own clear) — aoocommerce SearchInput */}
      <Input
        type="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            onChange('')
          }
        }}
        className={cn(
          'search-input-field pl-10 pr-8 h-11',
          onDark && 'bg-white/15 border-white/40 text-white placeholder:text-white/70 focus-visible:ring-white/50 focus-visible:border-white/70'
        )}
        disabled={disabled}
        autoFocus={autoFocus}
      />
      {value && (
        <button
          type="button"
          aria-label={tr('ล้างคำค้น')}
          onClick={() => onChange('')}
          className={cn('absolute right-3 top-1/2 transform -translate-y-1/2', onDark ? 'text-white/80 hover:text-white' : 'text-gray-400 hover:text-gray-600')}
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
