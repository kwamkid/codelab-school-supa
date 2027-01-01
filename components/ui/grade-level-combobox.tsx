'use client'

import { useMemo, useCallback } from "react"
import { AutocompleteInput, AutocompleteOption } from "@/components/ui/autocomplete-input"
import { gradeLevels, gradeShown, searchGradeLevels } from "@/lib/constants/grade-levels"
import { tr } from '@/lib/i18n/core'

interface GradeLevelComboboxProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  allowCustom?: boolean
  className?: string
}

export function GradeLevelCombobox({
  value,
  onChange,
  placeholder = tr('พิมพ์ระดับชั้น เช่น ป.4, Grade 3...'),
  className,
}: GradeLevelComboboxProps) {
  const options = useMemo((): AutocompleteOption[] => {
    return gradeLevels.map(g => ({
      value: g.value,
      label: gradeShown(g.label),
      group: tr(g.category),
    }))
  }, [])

  // Custom filter using searchGradeLevels (supports searchTerms aliases)
  const filterFn = useCallback((_opts: AutocompleteOption[], query: string): AutocompleteOption[] => {
    const results = searchGradeLevels(query)
    return results.map(g => ({
      value: g.value,
      label: gradeShown(g.label),
      group: tr(g.category),
    }))
  }, [])

  // Find display label for current value
  const displayValue = useMemo(() => {
    const found = gradeLevels.find(g => g.value === value)
    return gradeShown(found?.label || value)
  }, [value])

  return (
    <AutocompleteInput
      value={displayValue}
      onChange={onChange}
      placeholder={placeholder}
      options={options}
      filterFn={filterFn}
      freeInput={false}
      className={className}
    />
  )
}
