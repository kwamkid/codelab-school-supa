// Marketing plans by special day (/marketing/plans, super_admin). One entry per day = one item in the
// page's sub-menu; one track = one tab. New day → add an entry here, no page code needed.
// Rooms/teachers were checked against the 9 Jan timetable on 29 Dec 2026; teachers are proposals.

import type { Tone } from '@/lib/marketing/content'

/** 'track:branch' → chosen start times */
export type PlanRounds = Record<string, string[]>

export interface PlanTrack {
  key: string
  name: string
  tone: Tone
  ages: string
  logo: string
  /** Mood pictures for teachers (AI made, no people) */
  photos: { src: string; alt: string }[]
  tagline: string
  /** Level of effort for a child who never tried it */
  easy: string
  /** How to build the target scene: levels, spread, targets */
  scene: string[]
  /** Lines on the floor nobody may cross while shooting */
  lines: string[]
  /** How a child reloads and shoots; handLatch = show the pull / lock / press drawing */
  launch: { handLatch: boolean; items: string[] }
  teacherPrep: string[]
  kidsBuild: string[]
  rounds: { title: string; detail: string }[]
  timing: { minutes: number; label: string }[]
  kit: string[]
  safety: string
  branches: { key: string; name: string; seats: number; room: string; teachers: string }[]
  /** Shown for a branch that does not run this track */
  branchNote?: string
  /** Known clash with that day's timetable, by 'branch@start' */
  clashes?: Record<string, string>
}

/** Giveaway of the day = its own tab. `files` live in the public bucket, path under GIFT_FILES */
export interface PlanGift {
  name: string
  notes: string[]
  /** GLB in public/, turned by ModelSpinner */
  models: string[]
  mockups: { src: string; alt: string; title: string; detail: string }[]
  /** One plate = one design, many at once */
  plates: { file: string; label: string }[]
  test: { file: string; label: string }[]
  files: { file: string; label: string }[]
  howTo: string[]
  /** Why it turns, read next to the cut-through picture */
  inside: string[]
  print: string[]
  check: string[]
}

export const giftFileUrl = (slug: string, file: string) =>
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/chat-media/shared/${slug}/${file}?download=${file}`

export interface MarketingPlan {
  slug: string
  menu: string
  date: string
  title: string
  game: string
  idea: string
  goals: string[]
  target: string
  /** Rounds the owner can switch on, per branch (each branch keeps its own class times) */
  times: Record<string, { start: string; end: string }[]>
  timesNote: string
  defaultRounds: PlanRounds
  gift: PlanGift
  rules: { points: string; label: string }[]
  tracks: PlanTrack[]
  promo: { when: string; what: string; channel: string }[]
  booking: string[]
  after: string[]
  decide: string[]
  draftPost: (slotText: (trackKey: string) => string) => string
}

const CHILDRENS_DAY: MarketingPlan = {
  slug: 'childrens-day-2570',
  menu: 'วันเด็ก',
  date: '2027-01-09',
  title: 'วันเด็กนี้ มาเป็นนักประดิษฐ์',
  game: 'ยิงถล่มป้อม',
  idea: 'ทุกธีมเล่นเกมเดียวกัน คือต่อเครื่องยิงของตัวเอง แล้วยิงลูกบอลนิ่มใส่ตัวป่วนที่ยืนอยู่บนลังและบนพื้น แก้ว 1 ใบติดตัวป่วน 1 ตัว นับเป็น 1 เป้า ต่างกันที่ขนาดเครื่องและความยาก เด็กที่ไม่เคยเรียนก็เล่นได้ทันที',
  goals: [
    'ให้ครอบครัวใหม่ได้ลองจับหุ่นจริง และได้เห็นห้องเรียนกับครู',
    'ให้นักเรียนชวนพี่น้องหรือเพื่อนมาเล่นด้วยกัน',
    'ได้รูปและเรื่องเล่าใหม่ไว้ทำคอนเทนต์ต่อ',
  ],
  target: 'เป้าที่เสนอ: มาอย่างน้อย 8 ใน 10 ของที่นั่ง และอย่างน้อยครึ่งหนึ่งเป็นครอบครัวใหม่',
  times: {
    muangthong: [
      { start: '09:00', end: '10:30' }, { start: '11:00', end: '12:30' },
      { start: '13:30', end: '15:00' }, { start: '15:30', end: '17:00' },
    ],
    rama2: [
      { start: '08:30', end: '10:00' }, { start: '10:30', end: '12:00' },
      { start: '13:30', end: '15:00' }, { start: '15:30', end: '17:00' },
    ],
  },
  timesNote: 'เริ่มตรงกับรอบเรียนปกติของแต่ละสาขา กิจกรรม 1 ชั่วโมงครึ่ง อีก 30 นาทีไว้คุยกับผู้ปกครองและเปลี่ยนรอบ',
  defaultRounds: {
    'go:muangthong': ['11:00'], 'go:rama2': ['10:30'],
    'iq:muangthong': ['13:30'], 'iq:rama2': ['13:30'],
    'v5:rama2': ['15:30'],
  },
  gift: {
    name: 'ฟิดเจ็ตตัวป่วน',
    notes: [
      'แจกคนละ 1 ตัวตอนจบกิจกรรม',
      'ตัวป่วนจากในเกม ธีมละ 1 ตัว: GO ตาโปนสีเขียว · IQ ตาเดียวสีฟ้า · V5 ขนฟูสีแดง ด้านหลังมีโลโก้ CodeLab',
      'พิมพ์ 50 ตัว: GO 20 · IQ 20 · V5 10 (ที่นั่ง 40 เผื่อไว้ 10) ถ้าเพิ่มรอบให้พิมพ์เพิ่มตามที่นั่ง',
    ],
    models: ['go', 'iq', 'v5'].map((k) => `/marketing/childrens-day-2570/fidget/${k}.glb`),
    mockups: [
      { src: '/marketing/childrens-day-2570/cup-targets.jpg', alt: 'แก้วกระดาษ 3 ใบวางแยกกัน แต่ละใบติดตัวป่วนกระดาษ 1 ตัว', title: 'แก้ว 1 ใบ ติด 1 ตัว', detail: 'กว้างประมาณ 8 ซม. เบา แก้วล้มง่าย ใช้เป็นเป้าให้เด็กยิง มีแต้มบอกในตัว: ตาโปน 2 · ตาเดียว 3 · ขนฟู 4' },
    ],
    plates: [
      { file: 'go-x10.3mf', label: 'ตาโปน GO 10 ตัว · พิมพ์ 2 รอบ' },
      { file: 'iq-x10.3mf', label: 'ตาเดียว IQ 10 ตัว · พิมพ์ 2 รอบ' },
      { file: 'v5-x10.3mf', label: 'ขนฟู V5 10 ตัว · พิมพ์ 1 รอบ' },
    ],
    test: [
      { file: 'go-test-1.3mf', label: 'ตาโปน GO' },
      { file: 'iq-test-1.3mf', label: 'ตาเดียว IQ' },
      { file: 'v5-test-1.3mf', label: 'ขนฟู V5' },
    ],
    files: [
      { file: 'fidget-spinner-all-files.zip', label: 'ไฟล์ 3D ทั้งชุด (zip 8.7 MB)' },
      { file: 'monster-cards-color-a4.pdf', label: 'ตัวกระดาษ พิมพ์สี (PDF 3 หน้า หน้าละ 4 ตัว)' },
    ],
    howTo: [
      'ใช้นิ้วโป้งกับนิ้วชี้จับแกนกลาง แล้วอีกมือปัดให้ทั้งตัวหมุน',
      'หน้าที่แกนกลางอยู่นิ่ง ส่วนตัวหมุนรอบ',
    ],
    inside: [
      'มี 2 ชิ้น: แกนกลาง กับตัวมอนสเตอร์ พิมพ์ออกมาพร้อมกันโดยซ้อนกันอยู่แล้ว',
      'ระหว่าง 2 ชิ้นมีช่องว่าง 0.4 มม. รอบวง จึงไม่ติดกันและหมุนได้',
      'แกนป่องตรงกลาง ตัวมอนสเตอร์เว้ารับพอดี แกนจึงไม่หลุดออกทั้งด้านหน้าและด้านหลัง',
      'น้ำหนักสมดุลรอบแกน หมุนแล้วไม่เหวี่ยงไปข้างใดข้างหนึ่ง',
    ],
    print: [
      'ขนาดประมาณ 6 × 6 ซม. หนา 7.4 มม. พลาสติก PLA',
      'พิมพ์แบบเดียวกันรอบละ 10 ตัว ใช้เวลารอบละประมาณ 2 ชั่วโมงครึ่ง เกือบเต็มฐาน P2S แล้ว',
      'เปลี่ยนสีแค่ 2 ครั้งต่อรอบ ไม่ว่าจะพิมพ์กี่ตัว จึงคุ้มกว่าพิมพ์ทีละตัว',
      'ครบ 50 ตัว พิมพ์ 5 รอบ รวมประมาณ 12 ชั่วโมงครึ่ง ใช้พลาสติกประมาณ 425 กรัม',
      'ไม่ต้องประกอบ พิมพ์เสร็จบิดแกนครั้งแรกแล้วหมุนได้',
      'ตัวเลขจาก Bambu Studio เครื่อง P2S หัวฉีด 0.4 มม.',
    ],
    check: [
      'ยังไม่ได้พิมพ์ชิ้นจริง ให้พิมพ์ลองตัวละ 1 ชิ้นก่อนพิมพ์ครบ 50',
      'ตรวจทุกตัวก่อนแจก: หมุนลื่น และดันแกนแรง ๆ ทั้งสองด้านแล้วต้องไม่หลุด',
      'ไม่แจกเด็กต่ำกว่า 3 ปี เพราะแกนกลางกว้างแค่ 2 ซม.',
    ],
  },
  rules: [
    { points: '2 แต้ม', label: 'แก้วตัวป่วนตาโปน (เขียว) ล้มหรือตกลงมา' },
    { points: '3 แต้ม', label: 'แก้วตัวป่วนตาเดียว (ฟ้า) ล้มหรือตกลงมา' },
    { points: '4 แต้ม', label: 'แก้วตัวป่วนขนฟู (แดง) ล้มหรือตกลงมา ส่วนใหญ่อยู่จุดสูง' },
    { points: '5 แต้ม', label: 'ยิงโดนดาวทองบนผนังหลังป้อม' },
  ],
  tracks: [
    {
      key: 'go', name: 'VEX GO', tone: 'aqua', ages: '4–7 ปี', logo: '/vex/vex-go.webp',
      photos: [
        { src: '/marketing/childrens-day-2570/go-box-1.jpg', alt: 'เครื่องยิง VEX GO หลังเส้นยิง หน้าลังซ้อนสูงต่ำ มีแก้วติดตัวป่วนใบละ 1 ตัววางกระจาย' },
        { src: '/marketing/childrens-day-2570/go-box-2.jpg', alt: 'ฉากป้อมทั้งห้องของ VEX GO มองจากมุมสูง เห็นเส้นยิงบนพื้น' },
      ],
      tagline: 'เครื่องยิงจิ๋ว ใช้แรงหนังยาง',
      easy: 'ง่ายที่สุด ต่อประมาณ 5–6 ขั้น ไม่มีมอเตอร์ ไม่ต้องเขียนโค้ด',
      scene: [
        'ใช้ลังขนาดเดียวกัน 6 ใบ เช่น ลังกระดาษ A4 วางซ้อนเป็น 3 แถว: สูง 1 ใบ 2 ใบ และ 3 ใบ ไม่ต้องตัดหรือเจาะ',
        'ใส่หนังสือหรือกระดาษไว้ในลังใบล่าง และติดเทประหว่างลัง กันล้ม',
        'ใช้แก้ว 12 ใบ ติดตัวป่วนใบละ 1 ตัว แบบละ 4 ตัว แก้วไม่ซ้อนกัน',
        'วางบนลังแถวละ 2 ใบ รวม 6 ใบ อีก 6 ใบวางบนพื้นห่าง ๆ กัน ตัวขนฟูสีแดงอยู่แถวสูง',
        'ติดดาวทองบนผนัง เหนือแถวที่สูงที่สุด',
      ],
      lines: ['เส้นเหลือง ห่างป้อม 1 เมตร: ทุกคนยิงจากหลังเส้นนี้'],
      launch: {
        handLatch: true,
        items: [
          'ฐานติดเทปกับพื้นหลังเส้นยิง เครื่องจึงไม่ขยับและเล็งซ้ำจุดเดิมได้',
          'ดึงแขนลงจนตะขอเกี่ยวปลายแขน ปล่อยมือแล้วแขนต้องค้างอยู่',
          'วางลูกบอลหลังจากแขนล็อกแล้วเท่านั้น',
          'กดคานสีแดง ตะขอหลุด หนังยางดึงแขนดีดขึ้น ลูกบอลลอยไป',
          'หนังยางเส้นเล็กดึงตะขอกลับที่เดิม พร้อมโหลดลูกต่อไป',
          'ตอนกดยิง หน้าและมืออีกข้างต้องอยู่ห่างจากแขน',
        ],
      },
      teacherPrep: ['ต่อฐานพร้อมชุดตะขอและปุ่มยิงไว้ให้ครบทุกคน', 'ต่อต้นแบบ 1 เครื่อง โหลดและกดยิง 20 ครั้ง ตะขอต้องไม่หลุดเอง', 'จัดฉากป้อมและติดเส้นยิง แล้วลองยิงจริงจากหลังเส้น'],
      kidsBuild: ['ยึดเสาและแขนยิงเข้ากับฐานให้แน่น', 'ใส่ถ้วยวางลูกบอลที่แขน', 'เกี่ยวหนังยาง แล้วลองโหลดและกดปุ่มโดยยังไม่ใส่ลูก', 'ติดฐานกับพื้นหลังเส้นยิง', 'เลือกตัวป่วนไปติดบนป้อม'],
      rounds: [
        { title: 'ด่าน 1 เป้าบนพื้น', detail: 'เล็งตัวที่อยู่บนพื้นก่อน ยิงคนละ 3 ลูก ให้ทุกคนได้ลองยิงโดน' },
        { title: 'ด่าน 2 เป้าบนป้อม', detail: 'ขยับไปเล็งตัวที่อยู่บนลัง เลือกเองว่าจะเอาตัวง่ายหรือตัวแต้มเยอะ' },
        { title: 'ด่าน 3 ช่วยกันถล่ม', detail: 'ทุกคนยิงทั้งฉากพร้อมกันตามเสียงนับ 3 2 1' },
      ],
      timing: [{ minutes: 10, label: 'ดูตัวอย่างและติดตัวป่วนบนป้อม' }, { minutes: 35, label: 'ต่อเครื่องยิง' }, { minutes: 35, label: 'เล่น 3 ด่าน' }, { minutes: 10, label: 'เกียรติบัตรและถ่ายรูป' }],
      kit: ['ชุด VEX GO 8 ชุดต่อสาขา', 'หนังยางสำรอง', 'ลูกบอลนิ่มหรือปอมปอม', 'แก้วกระดาษ 20 ใบ (เผื่อบุบ)', 'ลังขนาดเดียวกัน 6 ใบ เช่น ลังกระดาษ A4', 'ตัวป่วนกระดาษ พิมพ์ PDF 2 ชุด (ใช้ 1 ชุด 12 ตัว เผื่อขาด 1 ชุด) และเทปกาวสองหน้า', 'เทปสีเหลืองติดพื้น และเทปยึดฐานเครื่องยิง'],
      safety: 'ยืนหลังเส้นยิง และรอครูให้สัญญาณก่อนเก็บลูก มีชิ้นส่วนเล็ก ให้ผู้ปกครองอยู่ด้วยตลอด และไม่ยิงเข้าหาคน',
      branches: [
        { key: 'muangthong', name: 'เมืองทองธานี', seats: 8, room: 'Competition 2/2 และ VEX GO 2', teachers: 'เชา, เฟรม' },
        { key: 'rama2', name: 'พระราม 2', seats: 8, room: 'V5 1', teachers: 'นุ่น, ป่าน' },
      ],
      clashes: { 'muangthong@09:00': 'ครูเฟรมติดสอนถึง 11:00 น.' },
    },
    {
      key: 'iq', name: 'VEX IQ', tone: 'blue', ages: '8–11 ปี', logo: '/vex/vex-iq-plain.svg',
      photos: [
        { src: '/marketing/childrens-day-2570/iq-box-1.jpg', alt: 'เครื่องยิง VEX IQ หลังเส้นยิง หน้าลังซ้อนสูงต่ำ มีแก้วติดตัวป่วนใบละ 1 ตัววางกระจาย' },
        { src: '/marketing/childrens-day-2570/iq-box-2.jpg', alt: 'ฉากป้อมทั้งห้องของ VEX IQ มองจากมุมสูง เห็นเส้นยิงบนพื้น' },
      ],
      tagline: 'เครื่องยิงที่ปรับแรงเองได้',
      easy: 'ง่ายถึงปานกลาง ต่อนิดหน่อย แล้วสนุกกับการปรับให้ยิงแม่นขึ้น',
      scene: [
        'ใช้ลังขนาดเดียวกัน 6 ใบ เช่น ลังกระดาษ A4 วางซ้อนเป็น 3 แถว: สูง 1 ใบ 2 ใบ และ 3 ใบ ไม่ต้องตัดหรือเจาะ',
        'ใส่หนังสือหรือกระดาษไว้ในลังใบล่าง และติดเทประหว่างลัง กันล้ม',
        'ใช้แก้ว 12 ใบ ติดตัวป่วนใบละ 1 ตัว แบบละ 4 ตัว แก้วไม่ซ้อนกัน',
        'วางบนลังแถวละ 2 ใบ รวม 6 ใบ อีก 6 ใบวางบนพื้นห่าง ๆ กัน ตัวขนฟูสีแดงอยู่แถวสูง',
        'ติดดาวทองบนผนัง เหนือแถวที่สูงที่สุด',
      ],
      lines: [
        'เส้นเหลือง ห่างป้อม 1.5 เมตร: ด่าน 1 และทีมที่ยังยิงไม่ถึง',
        'เส้นน้ำเงิน ห่างป้อม 2.5 เมตร: ด่าน 2 และทีมที่ยิงแม่นแล้ว',
        'ยิงทีละเส้น: ตอนทีมเส้นน้ำเงินยิง ทีมเส้นเหลืองต้องถอยออกมาก่อน',
      ],
      launch: {
        handLatch: true,
        items: [
          'ฐานติดเทปกับพื้นหลังเส้นยิง เครื่องจึงไม่ขยับและเล็งซ้ำจุดเดิมได้',
          'ดึงแขนลงจนตะขอเกี่ยวปลายแขน ปล่อยมือแล้วแขนต้องค้างอยู่',
          'วางลูกบอลหลังจากแขนล็อกแล้วเท่านั้น',
          'กดคานสีแดง ตะขอหลุด หนังยางดึงแขนดีดขึ้น ลูกบอลลอยไป',
          'หนังยางเส้นเล็กดึงตะขอกลับที่เดิม พร้อมโหลดลูกต่อไป',
          'ตอนกดยิง หน้าและมืออีกข้างต้องอยู่ห่างจากแขน',
        ],
      },
      teacherPrep: ['ต่อฐานและแกนหมุนไว้ให้ 4 เครื่องต่อสาขา แยกชิ้นตะขอและปุ่มยิงไว้ให้เด็กต่อเอง', 'ต่อต้นแบบ 1 เครื่อง โหลดและกดยิง 20 ครั้ง ตะขอต้องไม่หลุดเอง', 'จัดฉากป้อมและติดเส้นยิง 2 เส้น แล้วลองยิงจริงจากทั้งสองเส้น'],
      kidsBuild: ['จับคู่ 2 คนต่อ 1 เครื่อง', 'เลือกแขนสั้นหรือแขนยาว แล้วยึดเข้ากับฐานให้แน่น', 'ต่อตะขอและปุ่มยิง แล้วลองกดโดยยังไม่ใส่ลูก', 'เลือกจำนวนหนังยาง เพื่อปรับแรงยิง', 'ลองยิง จดว่าแบบไหนไปไกลกว่า'],
      rounds: [
        { title: 'ด่าน 1 เส้นใกล้', detail: 'ยืนหลังเส้นเหลือง ยิงให้โดนก่อน ทีมละ 3 ลูก' },
        { title: 'ด่าน 2 เส้นไกล', detail: 'ถอยไปหลังเส้นน้ำเงิน ปรับแขนหรือหนังยาง 1 อย่าง แล้วเล็งตัวที่อยู่สูง' },
        { title: 'ด่าน 3 สร้างป้อมสู้กัน', detail: 'แต่ละทีมจัดป้อมของตัวเองด้วยลัง 3 ใบและแก้ว 6 ใบ แล้วผลัดกันยิงป้อมอีกทีม' },
      ],
      timing: [{ minutes: 10, label: 'แบ่งทีมและดูตัวอย่าง' }, { minutes: 30, label: 'ต่อเครื่องยิง' }, { minutes: 40, label: 'ลอง ปรับ และเล่น 3 ด่าน' }, { minutes: 10, label: 'เกียรติบัตรและถ่ายรูป' }],
      kit: ['ชุด VEX IQ 4 ชุดต่อสาขา', 'หนังยางหลายขนาด', 'ลูกบอลนิ่ม', 'แก้วกระดาษ 20 ใบ (เผื่อบุบ)', 'ลังขนาดเดียวกัน 6 ใบ เช่น ลังกระดาษ A4', 'ตัวป่วนกระดาษ พิมพ์ PDF 2 ชุด (ใช้ 1 ชุด 12 ตัว เผื่อขาด 1 ชุด) และเทปกาวสองหน้า', 'เทปสีเหลืองและสีน้ำเงินติดพื้น และเทปยึดฐานเครื่องยิง'],
      safety: 'ยืนหลังเส้นยิง และรอครูให้สัญญาณก่อนเก็บลูก',
      branches: [
        { key: 'muangthong', name: 'เมืองทองธานี', seats: 8, room: 'VEX IQ 1 และ VEX IQ 2', teachers: 'Fluke, เฟรม' },
        { key: 'rama2', name: 'พระราม 2', seats: 8, room: 'Competition 2/2', teachers: 'แจม, เป้' },
      ],
      clashes: {
        'muangthong@09:00': 'ห้อง VEX IQ 1, 2 และครู Fluke, เฟรม ติดสอนถึง 11:00 น.',
        'muangthong@11:00': 'ห้อง VEX IQ 1 ติดสอนถึง 13:00 น. และครู Fluke ติดถึง 12:30 น.',
        'rama2@08:30': 'ครูแจมและครูเป้ติดสอนถึง 10:30 น.',
      },
    },
    {
      key: 'v5', name: 'VEX V5', tone: 'red', ages: '12–18 ปี', logo: '/vex/vex-v5-plain.svg',
      photos: [
        { src: '/marketing/childrens-day-2570/v5-box-1.jpg', alt: 'เครื่องยิง VEX V5 หลังเส้นยิง หน้าลังซ้อนสูงต่ำ มีแก้วติดตัวป่วนใบละ 1 ตัววางกระจาย' },
        { src: '/marketing/childrens-day-2570/v5-box-2.jpg', alt: 'ฉากป้อมทั้งห้องของ VEX V5 มองจากมุมสูง เห็นเส้นยิงบนพื้น' },
      ],
      tagline: 'เครื่องยิงตัวใหญ่ กดยิงด้วยรีโมต',
      easy: 'ปานกลาง ครูต่อตัวเครื่องและใส่โค้ดไว้แล้ว เด็กประกอบแขน ปรับ แล้วกดยิง',
      scene: [
        'ใช้ลังขนาดเดียวกัน 7 ใบ เช่น ลังกระดาษ A4 ไม่ต้องตัดหรือเจาะ',
        'ฝั่งละ 3 ใบ: ซ้อน 2 ใบ และวางเดี่ยวข้าง ๆ 1 ใบ อีก 1 ใบวางตรงกลาง',
        'ใส่หนังสือหรือกระดาษไว้ในลังใบล่าง และติดเทประหว่างลัง กันล้ม',
        'ใช้แก้ว 11 ใบ ติดตัวป่วนใบละ 1 ตัว แก้วไม่ซ้อนกัน',
        'ฝั่งละ 5 ใบ: ขนฟู 1 บนลังซ้อน ตาโปนกับตาเดียวอย่างละ 1 บนลังเดี่ยว และอย่างละ 1 บนพื้น',
        'ใบที่ 11 เป็นขนฟู วางบนลังตรงกลาง ทีมไหนยิงล้มก่อนได้แต้มไป',
        'ติดดาวทองบนผนังฝั่งละ 1 ดวง',
      ],
      lines: ['เส้นแดง ห่างป้อม 3 เมตร: วางเครื่องยิงและยืนหลังเส้นนี้ทุกคน'],
      launch: {
        handLatch: false,
        items: [
          'เครื่องมีฐานและน้ำหนักในตัว วางหลังเส้นแดงแล้วล็อกล้อไม่ให้ไหล',
          'กดปุ่มโหลดบนรีโมต มอเตอร์ดึงแขนลงแล้วหยุดค้างไว้',
          'วางลูกบอล แล้วถอยออกมาหลังเครื่อง',
          'ครูให้สัญญาณ แล้วกดปุ่มยิงบนรีโมต',
        ],
      },
      teacherPrep: ['ต่อเครื่องยิงพร้อมมอเตอร์ไว้ 2 เครื่อง', 'ใส่โค้ด 2 ปุ่ม: ปุ่มโหลดและปุ่มยิง', 'จัดฉากป้อม 2 ฝั่งและติดเส้นยิง แล้วลองยิงจริงจากหลังเส้น'],
      kidsBuild: ['แบ่ง 2 ทีม ทีมละ 4 คน', 'ขันแขนยิงและถ้วยใส่บอลเข้ากับตัวเครื่อง', 'เลือกจำนวนหนังยางและตำแหน่งหยุดของแขน', 'ผลัดกันเป็นคนเล็ง คนกดยิง และคนจดแต้ม'],
      rounds: [
        { title: 'ด่าน 1 หาระยะ', detail: 'ยิง 5 ลูก หาแรงที่พอดีกับป้อม' },
        { title: 'ด่าน 2 ป้อมมีเกราะ', detail: 'ย้ายลัง 1 ใบมาบังด้านหน้า ต้องยิงโด่งข้ามไป' },
        { title: 'ด่าน 3 ศึกสองทีม', detail: 'แต่ละทีมออกแบบป้อม แล้วแข่งกันถล่มใน 2 นาที' },
      ],
      timing: [{ minutes: 10, label: 'แบ่งทีมและดูเครื่อง' }, { minutes: 30, label: 'ประกอบแขนและปรับ' }, { minutes: 40, label: 'เล่น 3 ด่าน' }, { minutes: 10, label: 'เกียรติบัตรและถ่ายรูป' }],
      kit: ['เครื่องยิง V5 พร้อมรีโมต 2 เครื่อง', 'แบตเตอรี่สำรอง', 'ลูกบอลโฟม', 'แก้วกระดาษ 20 ใบ (เผื่อบุบ)', 'ลังขนาดเดียวกัน 7 ใบ เช่น ลังกระดาษ A4', 'ตัวป่วนกระดาษ พิมพ์ PDF 2 ชุด (ใช้ 1 ชุด 12 ตัว เผื่อขาด 1 ชุด) และเทปกาวสองหน้า', 'เทปสีแดงติดพื้น', 'แว่นนิรภัย 8 อัน'],
      safety: 'ใส่แว่นทุกคน ห้ามยื่นมือเข้าไปในระยะแขนยิง และครูเป็นคนให้สัญญาณยิง',
      branches: [
        { key: 'rama2', name: 'พระราม 2', seats: 8, room: 'V5 1', teachers: 'แพรวรุ่ง, อ้อม' },
      ],
      branchNote: 'เมืองทองธานีไม่จัด V5 เพราะในระบบมีคลาส V5 ที่พระราม 2 สาขาเดียว จึงชวนไปรวมกันที่นั่น',
    },
  ],
  promo: [
    { when: 'อังคาร 5 ม.ค. กลางวัน', what: 'ครูลองต่อและลองยิงครบ 3 แบบ เช็คชุดหุ่น แล้วเปิดรับจอง', channel: 'ภายในทีม' },
    { when: 'อังคาร 5 ม.ค. 19:00 น.', what: 'โพสต์ชวนมาเวิร์กช็อป บอก 3 ธีมและรอบ', channel: 'Facebook + Instagram' },
    { when: 'พุธ 6 ม.ค.', what: 'ชวนผู้ปกครองที่เรียนอยู่ ให้พาพี่น้องหรือเพื่อนมา', channel: 'LINE' },
    { when: 'พฤหัส 7 ม.ค.', what: 'บอกรอบที่ยังว่าง และทักคนที่เคยถามคอร์สแต่ยังไม่ได้มาลอง', channel: 'Story + แชท' },
    { when: 'ศุกร์ 8 ม.ค.', what: 'เตือนคนที่จองไว้ บอกเวลา สาขา และแผนที่', channel: 'LINE + แชท' },
    { when: 'เสาร์ 9 ม.ค. 9:00 น.', what: 'อวยพรวันเด็ก และถามว่า "ถ้าสร้างหุ่นยนต์ได้ 1 ตัว อยากให้มันทำอะไร"', channel: 'Facebook + Instagram' },
    { when: 'อังคาร 12 ม.ค. 19:00 น.', what: 'รวมภาพงาน ต่อด้วยเรื่อง "เคยลองแล้วชอบ ต่อยอดยังไง"', channel: 'Facebook + Instagram' },
  ],
  booking: [
    'เข้าร่วมฟรี แต่ต้องจองที่ก่อน',
    'เปิดเป็น 3 กิจกรรมในเมนูกิจกรรม แยกจำนวนที่นั่งรายสาขา',
    'เก็บชื่อเล่น อายุ สาขา รอบ และเบอร์ผู้ปกครอง',
    'ขออนุญาตถ่ายรูปตั้งแต่ตอนจอง',
    'รอบเต็มแล้ว จดรายชื่อสำรองไว้',
  ],
  after: [
    'ใช้ 30 นาทีหลังจบกิจกรรมคุยกับผู้ปกครอง ก่อนรอบถัดไปเข้า',
    'ก่อนกลับ ครูบอกผู้ปกครองว่าน้องชอบหรือถนัดอะไร และเหมาะกับคอร์สไหน',
    'ใครสนใจ จองทดลองเรียนฟรีต่อได้เลยที่หน้างาน',
    'แอดมินส่งรูปของน้องให้ และทักถามต่อภายใน 2 วัน',
    'สรุปจำนวนคนมา ครอบครัวใหม่ คนจองทดลอง และคนสมัคร',
  ],
  decide: [
    'ครูตามรายชื่อที่เสนอมาได้ไหม ยังไม่ได้ถามครู',
    'ชุดหุ่นมีพอไหม และเครื่องยิงทั้ง 3 แบบต่อได้จริงไหม ต้องให้ครูลองก่อนประกาศ',
    'ใครเป็นคนพิมพ์ฟิดเจ็ต ต้องเสร็จก่อนวันศุกร์ 8 ม.ค.',
    'งบของตกแต่ง เกียรติบัตร ฟิดเจ็ต และค่าโปรโมตโพสต์',
  ],
  draftPost: (slotText) => `🎈 วันเด็กนี้ มาเป็นนักประดิษฐ์กัน

เสาร์ที่ 9 มกราคมนี้ CodeLab มีเวิร์กช็อปวันเด็กครับ
เด็ก ๆ จะได้ต่อเครื่องยิงของตัวเอง
แล้วมาช่วยกันยิงถล่มป้อมให้ล้ม 🎯

<======= เข้าร่วมฟรี =======>

เลือกได้ 3 ธีม ตามอายุเลย

🟢 VEX GO (4–7 ปี)
เครื่องยิงจิ๋ว ใช้แรงหนังยาง
⏰ ${slotText('go')}

🔵 VEX IQ (8–11 ปี)
เครื่องยิงที่ปรับแรงเองได้
⏰ ${slotText('iq')}

🔴 VEX V5 (12–18 ปี)
เครื่องยิงตัวใหญ่ กดยิงด้วยรีโมต
⏰ ${slotText('v5')}

📍 สาขาเมืองทองธานี และพระราม 2
ไม่เคยเรียนมาก่อนก็มาได้ มีคุณครูคอยช่วยครับ
🎁 เล่นจบแล้ว รับฟิดเจ็ตตัวป่วน กลับบ้านคนละ 1 ตัว

รับรอบละ 8 คน จองที่ไว้ก่อนนะครับ
ทักมาบอกอายุของน้อง สาขา และรอบที่อยากมาได้เลย
💬 Messenger: m.me/codelabthailand
💚 LINE: line.me/R/ti/p/@codelabthailand`,
}

export const MARKETING_PLANS: MarketingPlan[] = [CHILDRENS_DAY]

export const roundKey = (track: string, branch: string) => `${track}:${branch}`

/** Keep only tracks/branches/times that exist in the plan, times in order */
export function cleanRounds(plan: MarketingPlan, input: unknown): PlanRounds {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const out: PlanRounds = {}
  for (const t of plan.tracks) for (const b of t.branches) {
    const key = roundKey(t.key, b.key)
    const picked = Array.isArray(raw[key]) ? (raw[key] as unknown[]) : []
    out[key] = (plan.times[b.key] ?? []).map((x) => x.start).filter((s) => picked.includes(s))
  }
  return out
}

/** "10:30–12:00 น." · different per branch → "เมืองทองธานี … · พระราม 2 …" */
export function slotText(plan: MarketingPlan, rounds: PlanRounds, trackKey: string): string {
  const track = plan.tracks.find((t) => t.key === trackKey)
  if (!track) return ''
  const rows = track.branches.map((b) => ({
    name: b.name,
    text: (plan.times[b.key] ?? []).filter((x) => rounds[roundKey(track.key, b.key)]?.includes(x.start)).map((x) => `${x.start}–${x.end} น.`).join(' หรือ '),
  }))
  const open = rows.filter((r) => r.text)
  if (open.length === 0) return 'ยังไม่ได้เลือกรอบ'
  const allBranches = new Set(plan.tracks.flatMap((t) => t.branches.map((b) => b.key))).size
  if (open.length === allBranches && open.every((r) => r.text === open[0].text)) return open[0].text
  return open.map((r) => `${r.text} (${open.length === 1 ? 'เฉพาะ' : ''}${r.name})`).join(' · ')
}
