'use client';

// Subject picker = the central FormSelect (searchable popover, search box focused on open,
// arrow keys + Enter) fed with subjects. Search matches name, code, category and level.
import { useMemo } from 'react';
import { Subject } from '@/types/models';
import { Label } from '@/components/ui/label';
import { FormSelect, type FormSelectOption } from '@/components/ui/form-select';

interface SubjectSearchSelectProps {
  subjects: Subject[];
  value?: string;
  onValueChange: (value: string) => void;
  /** shown on the button when nothing is picked */
  placeholder?: string;
  disabled?: boolean;
  label?: string;
  required?: boolean;
  /** adds a first option with value '' (e.g. "ทุกวิชา") — for filters where empty = all */
  allLabel?: string;
  className?: string;
}

export default function SubjectSearchSelect({
  subjects,
  value = '',
  onValueChange,
  placeholder = 'เลือกวิชา',
  disabled = false,
  label,
  required = false,
  allLabel,
  className,
}: SubjectSearchSelectProps) {
  const options = useMemo<FormSelectOption[]>(() => {
    const list: FormSelectOption[] = subjects.map(s => ({
      value: s.id,
      label: s.name,
      color: s.color,
      hint: s.code,
      keywords: `${s.category || ''} ${s.level || ''}`,
    }));
    return allLabel ? [{ value: '', label: allLabel }, ...list] : list;
  }, [subjects, allLabel]);

  return (
    <div className="space-y-2">
      {label && (
        <Label>
          {label} {required && <span className="text-red-500">*</span>}
        </Label>
      )}
      <FormSelect
        value={value}
        onValueChange={onValueChange}
        options={options}
        placeholder={placeholder}
        disabled={disabled}
        className={className}
        searchThreshold={0}
        searchPlaceholder="พิมพ์ชื่อวิชา รหัส หรือหมวด..."
      />
    </div>
  );
}
