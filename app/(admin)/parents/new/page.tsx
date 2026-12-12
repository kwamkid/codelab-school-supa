import ParentForm from '@/components/parents/parent-form';
import { PageHeader } from '@/components/ui/page-header';

export default function NewParentPage() {
  return (
    <div>
      <PageHeader backHref="/parents" title="เพิ่มผู้ปกครองใหม่" description="กรอกข้อมูลผู้ปกครอง" />

      <ParentForm />
    </div>
  );
}