import { tr } from '@/lib/i18n/parent'

/** 'โอม' → 'น้องโอม' · already starts with น้อง → unchanged · other languages: the name as it is */
export const kidName = (name: string) => (name.trim().startsWith('น้อง') ? name.trim() : tr('น้อง{0}', name.trim()))
