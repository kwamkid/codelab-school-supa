import type { Metadata, Viewport } from 'next'
import { Toaster } from '@/components/ui/sonner'
import { LiffErrorBoundary } from '@/components/liff/error-boundary'
import { LiffLanguage } from '@/components/liff/language'

export const metadata: Metadata = {
  title: 'CodeLab School',
  description: 'ระบบจัดการโรงเรียนสอนเขียนโปรแกรม',
}

// แยก viewport ออกมาเป็น export แยง
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#d63328',
}

export default function LiffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <LiffErrorBoundary>
      <div className="liff-theme relative"><LiffLanguage>{children}</LiffLanguage></div>
      <Toaster position="top-center" />
    </LiffErrorBoundary>
  );
}