import SubjectForm from '@/components/subjects/subject-form';
import { PageHeader } from '@/components/ui/page-header';

export default function NewSubjectPage() {
  return (
    <div>
      <PageHeader backHref="/subjects" title="เพิ่มวิชาใหม่" description="กรอกข้อมูลเพื่อเพิ่มวิชาใหม่ในระบบ" />

      <SubjectForm />
    </div>
  );
}