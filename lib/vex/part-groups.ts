// lib/vex/part-groups.ts — how the builder's parts bar drills down: category icon → group → parts.
// Groups are read from the part names; a group with nothing in it is not shown.

import { OWN, filterParts, type PartsCatalog, type PartSystem, type VexPart } from './parts'
import { tr } from '@/lib/i18n'

export const FREQUENT = 'frequent'
export interface PartGroup {
  key: string
  label: string
  parts: VexPart[]
}
export interface PartCategory {
  key: string
  label: string
  /** colour of its picture (data-tone) */
  tone: string
  groups: PartGroup[]
}

/** Short names under the icons. Order = order in the bar. */
const SHORT: [string, string][] = [
  ['pin', tr('หมุด')], ['beam', tr('คาน')], ['plate', tr('แผ่น')], ['structure', tr('โครงโลหะ')], ['gusset', tr('แผ่นยึดมุม')], ['screw', tr('สกรู')], ['connector', tr('ข้อต่อ')], ['standoff', tr('เสาค้ำ')],
  ['wheel', tr('ล้อ')], ['shaft', tr('เพลา')], ['gear', tr('เฟือง')], ['electronics', tr('ไฟฟ้า')], ['pulley', tr('รอก')], ['turntable', tr('แท่นหมุน')], ['panel', tr('แผง')], ['pneumatic', tr('ระบบลม')], ['other', tr('อื่น ๆ')], [OWN, tr('ชิ้นของเรา')],
]

const TONES: Record<string, string> = {
  [FREQUENT]: 'yellow', pin: 'blue', beam: 'orange', plate: 'aqua', structure: 'blue', gusset: 'aqua', screw: 'violet', connector: 'magenta', standoff: 'green',
  wheel: 'red', shaft: 'blue', gear: 'orange', electronics: 'green', pulley: 'violet', turntable: 'aqua', panel: 'yellow', pneumatic: 'magenta', [OWN]: 'red', other: 'slate',
}

/** First rule that matches the name wins; the last one takes the rest. */
const RULES: Record<string, [string, RegExp][]> = {
  pin: [[tr('หมุดต่อ'), /Connector Pin/], [tr('หมุดหมุนได้'), /Idler Pin/], [tr('อื่น ๆ'), /./]],
  beam: [[tr('แถวเดียว 1x'), /^1x\d+ (Smooth )?Beam$/], [tr('สองแถว 2x'), /^2x\d+ Beam/], [tr('มุมและตัวที'), /Angle|Tee|Wye|Degree|Corner|Plus|Wedge/], [tr('ล็อกเพลา'), /Lock/], [tr('อื่น ๆ'), /./]],
  plate: [[tr('กว้าง 3'), /^3x\d+ Plate$/], [tr('กว้าง 4'), /^4x\d+ Plate$/], [tr('ใหญ่และรูปพิเศษ'), /./]],
  connector: [[tr('กว้าง 1'), /^1x/], [tr('กว้าง 2'), /^2x/], [tr('ต่อหลายด้าน'), /^(Double|Triple|Quad)/], [tr('มุมโครงและอื่น ๆ'), /./]],
  standoff: [[tr('เสา'), /Pitch Standoff|#8-32 Standoff/], [tr('ข้อต่อเสา'), /./]],
  wheel: [[tr('ล้อ'), /Wheel(?! Hub)|Roller|Puck/], [tr('ดุมล้อ'), /Hub(?!\))/], [tr('ยาง'), /Tire/], [tr('อื่น ๆ'), /./]],
  shaft: [[tr('เพลามอเตอร์'), /Motor (Snap )?Shaft/], [tr('เพลาหัวหมวก'), /Capped/], [tr('เพลา'), /Pitch (Plastic )?Shaft|^(High Strength|Standard) Shaft$/], [tr('ปลอกล็อก'), /Collar|Lock/], [tr('แหวนรอง'), /Spacer|Washer/], [tr('บูชและแบริ่ง'), /./]],
  gear: [[tr('เฟือง'), /Tooth.*Gear|\dT .*Gear|Crank|Worm|Differential/], [tr('โซ่และสเตอร์'), /Sprocket|Chain|Tread|Link/], [tr('แรคเลื่อน'), /Rack/], [tr('ลูกเบี้ยวและอื่น ๆ'), /./]],
  pulley: [[tr('รอก'), /Pulley|Spool/], [tr('สายพานและหนังยาง'), /Belt|Band/], [tr('เชือก'), /Rope/], [tr('อื่น ๆ'), /./]],
  panel: [[tr('แบน'), /Smooth|Flat Panel/], [tr('ลาดเอียง'), /Slope/], [tr('โค้งและอื่น ๆ'), /./]],
  electronics: [[tr('สมองและแบต'), /Brain|Battery|Radio|Controller|Cable|Expander/], [tr('มอเตอร์'), /Motor/], [tr('เซนเซอร์'), /./]],
  screw: [[tr('สกรู'), /Screw/], [tr('น็อต'), /Nut/], [tr('อื่น ๆ'), /./]],
  structure: [[tr('ซีแชนแนล'), /Channel/], [tr('ฉาก'), /^Angle/], [tr('แผ่นและแท่ง'), /Plate|Bar/], [tr('อื่น ๆ'), /./]],
  gusset: [[tr('แบบพับ'), /Bent/], [tr('แบบแบน'), /Flat/], [tr('อื่น ๆ'), /./]],
}

/** What nearly every robot uses (part number without 228-2500- for IQ and GO). */
const OFTEN: Record<PartSystem, [string, string[]][]> = {
  iq: [
    [tr('หมุด'), ['060', '061', '062', '073', '084', '087']],
    [tr('คานและแผ่น'), ['019', '020', '021', '023', '026', '005', '007', '011', '040', '043', '045']],
    [tr('ข้อต่อ'), ['127', '129', '132', '128', '134', '137', '145', '150']],
    [tr('ล้อ'), ['1208', '209', '1953', '1958', '1211', '212']],
    [tr('เพลา'), ['2234', '2236', '2238', '2223', '143', '114']],
    [tr('เฟือง'), ['213', '227', '214', '215']],
    [tr('เสาค้ำ'), ['065', '067', '070', '1061']],
    [tr('สมองและมอเตอร์'), ['228-6480', '228-7045', '228-2560', '228-2540']],
  ],
  go: [
    [tr('หมุด'), ['2260', '2261', '2258']],
    [tr('คานและแผ่น'), ['019', '021', '023', '026', '005', '007', '032', '043']],
    [tr('ข้อต่อ'), ['2288', '2295', '2296', '277']],
    [tr('ล้อ'), ['1383', '1384', '207']],
    [tr('เพลา'), ['328', '2234', '2238', '2221', '143']],
    [tr('เฟือง'), ['2180', '2181', '2182']],
    [tr('สมองและมอเตอร์'), ['269-6685-000', '269-6690-000', '269-6686-000', '269-6687-000']],
  ],
  v5: [
    [tr('โครงโลหะ'), ['276-2289', '276-4359', '276-2298', '276-6484', '276-2311']],
    [tr('สกรูและน็อต'), ['#8-32 Star Drive Screw · 1/2"', '#8-32 Star Drive Screw · 3/4"', '#8-32 Star Drive Screw · 1"', '275-1027', '275-1026', '276-2013']],
    [tr('ล้อ'), ['276-3526', '276-3525', '276-2185', '276-8026']],
    [tr('เพลา'), ['276-1149', '276-7465', '276-2010', '276-1209', '276-3521']],
    [tr('เฟือง'), ['276-5034', '276-5035', '276-7573', '276-3438']],
    [tr('สมองและมอเตอร์'), ['276-4810', '276-4840', '276-4842', '276-4811']],
  ],
}

const homeOf = (p: VexPart) => (/\bTire\b/.test(p.name) ? 'wheel' : p.c) // the catalogue files some tyres under gears ("Tread")

function split(cat: string, parts: VexPart[]): PartGroup[] {
  const rules = RULES[cat] ?? [[tr('ทั้งหมด'), /./] as [string, RegExp]]
  const groups = rules.map(([label], i) => ({ key: `${cat}-${i}`, label, parts: [] as VexPart[] }))
  for (const p of parts) groups[rules.findIndex(([, re]) => re.test(p.name))]?.parts.push(p)
  return groups.filter((g) => g.parts.length)
}

export function partCategories(catalog: PartsCatalog, system: PartSystem): PartCategory[] {
  const mine = filterParts(catalog, { system, category: 'all', query: '' })
  const often = OFTEN[system].map(([label, ids], i) => ({
    key: `${FREQUENT}-${i}`,
    label,
    parts: ids.flatMap((id) => mine.find((p) => p.pn === `228-2500-${id}` || p.pn === id || p.name === id) ?? []),
  }))
  return [
    { key: FREQUENT, label: tr('ใช้บ่อย'), tone: TONES[FREQUENT], groups: often.filter((g) => g.parts.length) },
    ...SHORT.map(([key, label]) => ({ key, label, tone: TONES[key] ?? 'slate', groups: split(key, mine.filter((p) => homeOf(p) === key)) })).filter((c) => c.groups.length),
  ]
}
