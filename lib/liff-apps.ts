// lib/liff-apps.ts — what "เพิ่มเติม" of the parent app offers besides the VEX team, each with its own page
// /liff/apps/<key> (what it is, real screenshots, how to get in). New app = one entry + icon in public/apps +
// screenshots in public/apps/shots (demo or public data only, never a real child's name).

import type { DeviceKind } from '@/components/ui/device-frame'
import { VEX_HUB_URL } from '@/lib/vex/hub-link'

export interface AppShot {
  title: string
  text: string
  image: string
}
export interface CodeLabApp {
  key: string
  name: string
  /** one line in the menu */
  text: string
  /** first words on its page: what it is and who uses it */
  intro: string
  /** picture icon; none = drawn by the menu */
  icon?: string
  /** none = has its own way in (VEX 3D: code + PIN) */
  url?: string
  /** what is needed to get in, also in the message to the child */
  access?: string
  /** what it is shown on; default phone (shots 780x1696, top 100px = status bar), computer = 1536x960 */
  device?: DeviceKind
  shots: AppShot[]
}

const shot = (name: string) => `/apps/shots/${name}.webp`
export const VEX_3D = 'vex-3d'
/** opened with the kids' team numbers in the link (vexHubLink) */
export const VEX_HUB = 'vex-hub'

export const CODELAB_APPS: CodeLabApp[] = [
  {
    key: VEX_3D, name: 'VEX 3D', text: 'ต่อหุ่นยนต์ 3 มิติบนหน้าจอ',
    intro: 'ลูกลองต่อหุ่นยนต์ VEX บนหน้าจอได้ที่บ้าน ไม่ต้องมีชุดหุ่นยนต์ แนะนำให้เปิดบนคอมพิวเตอร์',
    device: 'computer',
    shots: [
      { title: 'ต่อทีละชิ้น หมุนดูได้รอบตัว', text: 'หยิบชิ้นส่วนมาประกอบเหมือนของจริง', image: shot('vex-3d-build') },
      { title: 'หุ่นแข่ง V5 ก็ต่อได้', text: 'มีโครงโลหะ มอเตอร์ เฟือง และสกรูครบ', image: shot('vex-3d-v5') },
      { title: 'เลือกชุดที่เรียนอยู่', text: 'มี VEX GO, IQ และ V5 บันทึกไว้แล้วกลับมาต่อได้', image: shot('vex-3d-home') },
    ],
  },
  {
    key: VEX_HUB, name: 'VEX Hub', text: 'คิวแข่งและคะแนนสดของทีม', icon: '/apps/vex-hub.png', url: VEX_HUB_URL,
    intro: 'ตามผลแข่ง VEX ของทีมลูกแบบสด ดูจากที่ไหนก็ได้',
    access: 'ไม่ต้องสมัคร ไม่ต้องล็อกอิน',
    shots: [
      { title: 'รู้ว่าลูกลงสนามเมื่อไร', text: 'แมตช์ถัดไป สนามไหน อีกกี่คิว', image: shot('vex-hub-now') },
      { title: 'ดูทุกแมตช์ของทีมลูก', text: 'จับคู่กับทีมไหน ได้กี่คะแนน', image: shot('vex-hub-matches') },
      { title: 'ดูอันดับทั้งงาน', text: 'ทีมลูกอยู่ที่เท่าไร ใครนำอยู่', image: shot('vex-hub-ranking') },
      { title: 'นับวันถึงงานถัดไป', text: 'เปิดแจ้งเตือนได้ ทั้งก่อนแข่งและเมื่อมีผล', image: shot('vex-hub-next') },
    ],
  },
  {
    key: 'loopbook', name: 'LoopBook', text: 'สมุดบันทึกการสร้างหุ่นของทีม', icon: '/apps/loopbook.png', url: 'https://loopbook.codelabthailand.com',
    intro: 'ลูกกับเพื่อนในทีมจดทุกขั้นที่สร้างหุ่น เก็บไว้ใช้เขียน Engineering Notebook',
    access: 'เข้าด้วยบัญชี Google',
    shots: [
      { title: 'ถ่ายรูป อัดเสียงเล่า', text: 'ไม่ต้องพิมพ์ยาว เล่าว่าทำอะไรแล้วกดบันทึก', image: shot('loopbook-new') },
      { title: 'เรียงตามวันให้เอง', text: 'ย้อนดูได้ว่าใครทำอะไร วันไหน', image: shot('loopbook-timeline') },
      { title: 'ตามแก้ปัญหาจนหาย', text: 'เห็นตั้งแต่เจอปัญหา ลองแก้ จนแก้ได้', image: shot('loopbook-bug') },
    ],
  },
]
