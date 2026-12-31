/** 'โอม' → 'น้องโอม' · already starts with น้อง → unchanged */
export const kidName = (name: string) => (name.trim().startsWith('น้อง') ? name.trim() : `น้อง${name.trim()}`)
