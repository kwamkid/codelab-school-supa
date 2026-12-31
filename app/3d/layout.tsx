import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'ต่อหุ่นยนต์ VEX 3D | CodeLab',
  description: 'ต่อหุ่นยนต์ VEX แบบ 3 มิติ สำหรับนักเรียน CodeLab',
  robots: { index: false },
}

export default function StudentBuilderLayout({ children }: { children: React.ReactNode }) {
  return children
}
