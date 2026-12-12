import TeacherForm from '@/components/teachers/teacher-form';
import { PageHeader } from '@/components/ui/page-header';

export default function NewTeacherPage() {
  return (
    <div>
      <PageHeader backHref="/teachers" title="เพิ่มครูใหม่" description="กรอกข้อมูลเพื่อเพิ่มครูผู้สอนใหม่" />

      <TeacherForm />
    </div>
  );
}