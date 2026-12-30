import ParentForm from '@/components/parents/parent-form';
import { PageHeader } from '@/components/ui/page-header';

export default function NewParentPage() {
  return (
    <div className="app-page">
      <PageHeader className="max-lg:mb-4" backHref="/parents" title="เพิ่มผู้ปกครองใหม่" description="กรอกข้อมูลผู้ปกครอง" />

      <ParentForm />
    </div>
  );
}