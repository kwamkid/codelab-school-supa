// students.allergies is free text typed by parents/admins — many rows say "ไม่มี", "-", "No",
// "ไม่แพ้อาหาร/ไม่แพ้ยา". Those are NOT allergies: every place that shows or counts allergies
// goes through allergyText() so "แพ้: ไม่มี" never appears.

const NONE = /^(?:-+|ไม่มี.*|ไม่แพ้.*|no|none|nil|n\/?a|null)$/i

/** The real allergy text, or null when the field is empty / says "none". */
export function allergyText(raw: string | null | undefined): string | null {
  const t = raw?.trim()
  if (!t || NONE.test(t)) return null
  return t
}
