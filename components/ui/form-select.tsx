'use client'

import * as React from 'react'
import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { tr } from '@/lib/i18n/core'

export interface FormSelectOption {
  value: string
  label: string
  color?: string
  /** small grey text after the label (e.g. a code) — also searchable */
  hint?: string
  /** extra words the search box matches but does not show (category, level …) */
  keywords?: string
  /** leading visual (avatar, flag …) shown in the list and on the trigger */
  icon?: React.ReactNode
}

interface FormSelectProps {
  value: string
  onValueChange: (value: string) => void
  options: FormSelectOption[]
  placeholder?: string
  disabled?: boolean
  className?: string
  searchThreshold?: number
  searchPlaceholder?: string
}

export function FormSelect({
  value,
  onValueChange,
  options,
  placeholder = tr('เลือก...'),
  disabled = false,
  className,
  searchThreshold = 7,
  searchPlaceholder = tr('ค้นหา...'),
}: FormSelectProps) {
  const useSearch = options.length > searchThreshold

  if (useSearch) {
    return (
      <SearchableSelect
        value={value}
        onValueChange={onValueChange}
        options={options}
        placeholder={placeholder}
        disabled={disabled}
        className={className}
        searchPlaceholder={searchPlaceholder}
      />
    )
  }

  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger className={cn('w-full', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            <span className="flex items-center gap-2">
              {opt.icon}
              {opt.color && (
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: opt.color }}
                />
              )}
              {opt.label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function SearchableSelect({
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  className,
  searchPlaceholder,
}: Omit<FormSelectProps, 'searchThreshold'>) {
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [highlighted, setHighlighted] = React.useState(0)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const listRef = React.useRef<HTMLDivElement>(null)

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  )

  const filtered = React.useMemo(() => {
    if (!search.trim()) return options
    const q = search.toLowerCase()
    return options.filter((opt) =>
      `${opt.label} ${opt.hint || ''} ${opt.keywords || ''}`.toLowerCase().includes(q))
  }, [options, search])

  React.useEffect(() => {
    if (open) {
      setSearch('')
      // Start on the currently-selected option, if any.
      const idx = options.findIndex((o) => o.value === value)
      setHighlighted(idx >= 0 ? idx : 0)
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [open, options, value])

  // Reset highlight to the top whenever the filtered set changes.
  React.useEffect(() => {
    setHighlighted(0)
  }, [search])

  // Keep the highlighted item scrolled into view.
  React.useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${highlighted}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [highlighted, open])

  const commit = (opt: FormSelectOption) => {
    onValueChange(opt.value)
    setOpen(false)
  }

  const onInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlighted((p) => (filtered.length ? (p + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlighted((p) => (filtered.length ? (p - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (filtered[highlighted]) commit(filtered[highlighted])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'w-full h-11 justify-between font-normal text-base',
            !value && 'text-muted-foreground',
            className
          )}
        >
          <span className="truncate flex items-center gap-2">
            {selectedOption?.icon}
            {selectedOption?.color && (
              <span
                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: selectedOption.color }}
              />
            )}
            {selectedOption?.label || placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="min-w-[--radix-popover-trigger-width] w-auto p-0"
        align="start"
        collisionPadding={8}
        style={{ maxHeight: '320px', overflow: 'hidden', minWidth: '240px' }}
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Search className="size-4 shrink-0 opacity-50" />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder={searchPlaceholder}
            className="flex h-8 w-full bg-transparent py-1 text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        {/* Scrollable options list */}
        <div
          ref={listRef}
          className="p-1"
          style={{ maxHeight: '260px', overflowY: 'scroll', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
        >
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              {tr('ไม่พบข้อมูล')}
            </div>
          ) : (
            filtered.map((opt, idx) => (
              <button
                key={opt.value}
                type="button"
                data-idx={idx}
                onClick={() => commit(opt)}
                onMouseEnter={() => setHighlighted(idx)}
                className={cn(
                  'relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none',
                  idx === highlighted && 'bg-accent text-accent-foreground',
                  value === opt.value && 'font-medium'
                )}
              >
                <Check
                  className={cn(
                    'mr-1 h-4 w-4 shrink-0',
                    value === opt.value ? 'opacity-100' : 'opacity-0'
                  )}
                />
                {opt.icon}
                {opt.color && (
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: opt.color }}
                  />
                )}
                <span className="truncate">{opt.label}</span>
                {opt.hint && <span className="ml-auto pl-2 shrink-0 text-muted-foreground">{opt.hint}</span>}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
