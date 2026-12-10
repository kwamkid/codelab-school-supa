// Thai banks — one list for logos (public/banks/*.svg, omise/banks-logo MIT, white marks on the
// brand colour; colours live in globals.css `.bank-logo[data-bank=…]`). Ported from aoobooking.
// Stored bank names are free text ("ไทยพาณิชย์", "SCB", "ธ.กสิกรไทย") → bankFromName() matches keywords.

export interface ThaiBank { code: string; name: string; logo: string; keywords: string[] }

export const THAI_BANKS: ThaiBank[] = [
  { code: 'kbank', name: 'กสิกรไทย', logo: 'kbank', keywords: ['กสิกร', 'kbank', 'kasikorn', 'k-bank'] },
  { code: 'scb', name: 'ไทยพาณิชย์', logo: 'scb', keywords: ['ไทยพาณิชย์', 'scb', 'siam commercial'] },
  { code: 'bbl', name: 'กรุงเทพ', logo: 'bbl', keywords: ['กรุงเทพ', 'bbl', 'bangkok bank'] },
  { code: 'ktb', name: 'กรุงไทย', logo: 'ktb', keywords: ['กรุงไทย', 'ktb', 'krungthai', 'krung thai'] },
  { code: 'bay', name: 'กรุงศรีอยุธยา', logo: 'bay', keywords: ['กรุงศรี', 'bay', 'krungsri'] },
  { code: 'ttb', name: 'ทีทีบี (ทหารไทยธนชาต)', logo: 'ttb', keywords: ['ttb', 'ทหารไทย', 'ธนชาต', 'tmb', 'thanachart'] },
  { code: 'gsb', name: 'ออมสิน', logo: 'gsb', keywords: ['ออมสิน', 'gsb'] },
  { code: 'baac', name: 'ธ.ก.ส.', logo: 'baac', keywords: ['ธ.ก.ส', 'ธกส', 'baac'] },
  { code: 'ghb', name: 'อาคารสงเคราะห์', logo: 'ghb', keywords: ['อาคารสงเคราะห์', 'ghb', 'ธอส'] },
  { code: 'uob', name: 'ยูโอบี', logo: 'uob', keywords: ['ยูโอบี', 'uob'] },
  { code: 'cimb', name: 'ซีไอเอ็มบี ไทย', logo: 'cimb', keywords: ['ซีไอเอ็มบี', 'cimb'] },
  { code: 'lhb', name: 'แลนด์ แอนด์ เฮ้าส์', logo: 'lhb', keywords: ['แลนด์', 'land and house', 'lh bank', 'lhb'] },
  { code: 'kk', name: 'เกียรตินาคินภัทร', logo: 'kk', keywords: ['เกียรตินาคิน', 'kkp', 'kiatnakin'] },
  { code: 'tisco', name: 'ทิสโก้', logo: 'tisco', keywords: ['ทิสโก้', 'tisco'] },
  { code: 'ibank', name: 'อิสลามแห่งประเทศไทย', logo: 'ibank', keywords: ['อิสลาม', 'ibank', 'islamic'] },
]

/** "ไทยพาณิชย์" / "SCB" / "ธนาคารกสิกรไทย" → the bank, or null when unknown */
export function bankFromName(name: string | null | undefined): ThaiBank | null {
  const n = (name || '').toLowerCase()
  if (!n) return null
  return THAI_BANKS.find((b) => b.keywords.some((k) => n.includes(k))) || null
}
