// lib/vex/part-groups.ts — how the builder's parts bar drills down: category icon → group → parts.
// Groups are read from the part names; a group with nothing in it is not shown.

import { OWN, filterParts, type PartsCatalog, type PartSystem, type VexPart } from './parts'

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
  ['pin', 'หมุด'], ['beam', 'คาน'], ['plate', 'แผ่น'], ['structure', 'โครงโลหะ'], ['gusset', 'แผ่นยึดมุม'], ['screw', 'สกรู'], ['connector', 'ข้อต่อ'], ['standoff', 'เสาค้ำ'],
  ['wheel', 'ล้อ'], ['shaft', 'เพลา'], ['gear', 'เฟือง'], ['electronics', 'ไฟฟ้า'], ['pulley', 'รอก'], ['turntable', 'แท่นหมุน'], ['panel', 'แผง'], ['pneumatic', 'ระบบลม'], ['other', 'อื่น ๆ'], [OWN, 'ชิ้นของเรา'],
]

const TONES: Record<string, string> = {
  [FREQUENT]: 'yellow', pin: 'blue', beam: 'orange', plate: 'aqua', structure: 'blue', gusset: 'aqua', screw: 'violet', connector: 'magenta', standoff: 'green',
  wheel: 'red', shaft: 'blue', gear: 'orange', electronics: 'green', pulley: 'violet', turntable: 'aqua', panel: 'yellow', pneumatic: 'magenta', [OWN]: 'red', other: 'slate',
}

/** First rule that matches the name wins; the last one takes the rest. */
const RULES: Record<string, [string, RegExp][]> = {
  pin: [['หมุดต่อ', /Connector Pin/], ['หมุดหมุนได้', /Idler Pin/], ['อื่น ๆ', /./]],
  beam: [['แถวเดียว 1x', /^1x\d+ (Smooth )?Beam$/], ['สองแถว 2x', /^2x\d+ Beam/], ['มุมและตัวที', /Angle|Tee|Wye|Degree|Corner|Plus|Wedge/], ['ล็อกเพลา', /Lock/], ['อื่น ๆ', /./]],
  plate: [['กว้าง 3', /^3x\d+ Plate$/], ['กว้าง 4', /^4x\d+ Plate$/], ['ใหญ่และรูปพิเศษ', /./]],
  connector: [['กว้าง 1', /^1x/], ['กว้าง 2', /^2x/], ['ต่อหลายด้าน', /^(Double|Triple|Quad)/], ['มุมโครงและอื่น ๆ', /./]],
  standoff: [['เสา', /Pitch Standoff|#8-32 Standoff/], ['ข้อต่อเสา', /./]],
  wheel: [['ล้อ', /Wheel(?! Hub)|Roller|Puck/], ['ดุมล้อ', /Hub(?!\))/], ['ยาง', /Tire/], ['อื่น ๆ', /./]],
  shaft: [['เพลามอเตอร์', /Motor (Snap )?Shaft/], ['เพลาหัวหมวก', /Capped/], ['เพลา', /Pitch (Plastic )?Shaft|^(High Strength|Standard) Shaft$/], ['ปลอกล็อก', /Collar|Lock/], ['แหวนรอง', /Spacer|Washer/], ['บูชและแบริ่ง', /./]],
  gear: [['เฟือง', /Tooth.*Gear|\dT .*Gear|Crank|Worm|Differential/], ['โซ่และสเตอร์', /Sprocket|Chain|Tread|Link/], ['แรคเลื่อน', /Rack/], ['ลูกเบี้ยวและอื่น ๆ', /./]],
  pulley: [['รอก', /Pulley|Spool/], ['สายพานและหนังยาง', /Belt|Band/], ['เชือก', /Rope/], ['อื่น ๆ', /./]],
  panel: [['แบน', /Smooth|Flat Panel/], ['ลาดเอียง', /Slope/], ['โค้งและอื่น ๆ', /./]],
  electronics: [['สมองและแบต', /Brain|Battery|Radio|Controller|Cable|Expander/], ['มอเตอร์', /Motor/], ['เซนเซอร์', /./]],
  screw: [['สกรู', /Screw/], ['น็อต', /Nut/], ['อื่น ๆ', /./]],
  structure: [['ซีแชนแนล', /Channel/], ['ฉาก', /^Angle/], ['แผ่นและแท่ง', /Plate|Bar/], ['อื่น ๆ', /./]],
  gusset: [['แบบพับ', /Bent/], ['แบบแบน', /Flat/], ['อื่น ๆ', /./]],
}

/** What nearly every robot uses (part number without 228-2500- for IQ and GO). */
const OFTEN: Record<PartSystem, [string, string[]][]> = {
  iq: [
    ['หมุด', ['060', '061', '062', '073', '084', '087']],
    ['คานและแผ่น', ['019', '020', '021', '023', '026', '005', '007', '011', '040', '043', '045']],
    ['ข้อต่อ', ['127', '129', '132', '128', '134', '137', '145', '150']],
    ['ล้อ', ['1208', '209', '1953', '1958', '1211', '212']],
    ['เพลา', ['2234', '2236', '2238', '2223', '143', '114']],
    ['เฟือง', ['213', '227', '214', '215']],
    ['เสาค้ำ', ['065', '067', '070', '1061']],
    ['สมองและมอเตอร์', ['228-6480', '228-7045', '228-2560', '228-2540']],
  ],
  go: [
    ['หมุด', ['2260', '2261', '2258']],
    ['คานและแผ่น', ['019', '021', '023', '026', '005', '007', '032', '043']],
    ['ข้อต่อ', ['2288', '2295', '2296', '277']],
    ['ล้อ', ['1383', '1384', '207']],
    ['เพลา', ['328', '2234', '2238', '2221', '143']],
    ['เฟือง', ['2180', '2181', '2182']],
    ['สมองและมอเตอร์', ['269-6685-000', '269-6690-000', '269-6686-000', '269-6687-000']],
  ],
  v5: [
    ['โครงโลหะ', ['276-2289', '276-4359', '276-2298', '276-6484', '276-2311']],
    ['สกรูและน็อต', ['#8-32 Star Drive Screw · 1/2"', '#8-32 Star Drive Screw · 3/4"', '#8-32 Star Drive Screw · 1"', '275-1027', '275-1026', '276-2013']],
    ['ล้อ', ['276-3526', '276-3525', '276-2185', '276-8026']],
    ['เพลา', ['276-1149', '276-7465', '276-2010', '276-1209', '276-3521']],
    ['เฟือง', ['276-5034', '276-5035', '276-7573', '276-3438']],
    ['สมองและมอเตอร์', ['276-4810', '276-4840', '276-4842', '276-4811']],
  ],
}

const homeOf = (p: VexPart) => (/\bTire\b/.test(p.name) ? 'wheel' : p.c) // the catalogue files some tyres under gears ("Tread")

function split(cat: string, parts: VexPart[]): PartGroup[] {
  const rules = RULES[cat] ?? [['ทั้งหมด', /./] as [string, RegExp]]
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
    { key: FREQUENT, label: 'ใช้บ่อย', tone: TONES[FREQUENT], groups: often.filter((g) => g.parts.length) },
    ...SHORT.map(([key, label]) => ({ key, label, tone: TONES[key] ?? 'slate', groups: split(key, mine.filter((p) => homeOf(p) === key)) })).filter((c) => c.groups.length),
  ]
}
