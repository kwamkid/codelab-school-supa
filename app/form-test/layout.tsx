// Pages shown INSIDE the admin "ทดลองกรอกฟอร์ม" device frame (components/ui/form-test-frame.tsx loads them
// in an iframe so the form gets a real phone-sized viewport: phone date picker sheet, phone breakpoints).
// Same look as the parent LIFF app; no admin shell.

export default function FormTestLayout({ children }: { children: React.ReactNode }) {
  return <div className="liff-theme min-h-screen bg-gray-50">{children}</div>
}
