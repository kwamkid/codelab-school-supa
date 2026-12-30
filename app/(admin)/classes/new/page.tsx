import ClassForm from '@/components/classes/class-form';
import { PageHeader } from '@/components/ui/page-header';

export default function NewClassPage() {
  return (
    <div className="app-page">
      <PageHeader backHref="/classes" title="สร้างคลาสใหม่" description="กรอกข้อมูลเพื่อสร้างคลาสเรียนใหม่" />

      <ClassForm />
    </div>
  );
}