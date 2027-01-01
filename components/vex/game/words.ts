// Every name and sentence of the game's parts and items, in one place.

import { CircleDot, Magnet, Zap, type LucideIcon } from 'lucide-react'
import { tr } from '@/lib/i18n'
import type { Part } from '@/lib/vex/game/body'
import type { ItemKind } from '@/lib/vex/game/picks'
import type { Call } from '@/lib/vex/game/stage'

export const ITEM: Record<ItemKind, { label: string; icon: LucideIcon }> = { turbo: { label: tr('เร่งแรง'), icon: Zap }, magnet: { label: tr('ดูดเหรียญ'), icon: Magnet }, grip: { label: tr('ล้อหนึบ'), icon: CircleDot } }
export const CALL: Record<NonNullable<Call>, string> = { 3: '3', 2: '2', 1: '1', go: tr('ไป!'), last: tr('รอบสุดท้าย'), end: tr('เข้าเส้นชัย!'), fall: tr('หุ่นล้ม!') }
/** `why` while driving, `tip` after it */
export const PART: Record<Part, { label: string; why: string; tip: string }> = {
  flat: { label: tr('ทางตรง'), why: tr('แรงที่ใช้ไป'), tip: tr('ทางตรงตัดสินด้วยความเร็วสูงสุด อยากเร็วขึ้นลองทดเฟืองให้ล้อหมุนเร็วกว่ามอเตอร์') },
  bend: { label: tr('ทางโค้ง'), why: tr('แรงที่ใช้ไป'), tip: '' },
  up: { label: tr('เนินชัน'), why: tr('เนินชันกินแรง'), tip: tr('แรงมอเตอร์ไม่พอดันน้ำหนักขึ้นเนิน ลองทดเฟืองให้แรงขึ้น เพิ่มมอเตอร์ขับ หรือทำหุ่นให้เบาลง') },
  rough: { label: tr('ทางขรุขระ'), why: tr('ทางขรุขระกินแรง'), tip: tr('ล้อเสียแรงไปกับก้อนหิน ล้อใหญ่และล้อยางผ่านได้ดีกว่า') },
  sand: { label: tr('ทราย'), why: tr('ทรายกินแรง'), tip: tr('ล้อจมทรายแล้วกินแรง ล้อใหญ่ผ่านได้ดีกว่า หรือทดเฟืองให้แรงขึ้น') },
}
/** under this % of its own speed a part counts as slow */
export const SLOW = 75
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`
