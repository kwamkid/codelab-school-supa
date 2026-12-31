// lib/liff-apps.ts — CodeLab's other apps, listed under "เพิ่มเติม" in the parent app. New app = one row + icon in public/apps.

export interface CodeLabApp {
  name: string
  text: string
  url: string
  icon: string
  /** extra line in the message the parent sends to the child */
  note?: string
}

export const CODELAB_APPS: CodeLabApp[] = [
  { name: 'VEX Hub', text: 'คิวแข่งและคะแนนสดของทีม', url: 'https://vex.codelabthailand.com', icon: '/apps/vex-hub.png' },
  { name: 'LoopBook', text: 'บันทึกการสร้างหุ่นยนต์', url: 'https://loopbook.codelabthailand.com', icon: '/apps/loopbook.png', note: 'เข้าด้วยบัญชี Google' },
]
