import BranchForm from '@/components/branches/branch-form';
import { PageHeader } from '@/components/ui/page-header';

export default function NewBranchPage() {
  return (
    <div>
      <PageHeader backHref="/branches" title="เพิ่มสาขาใหม่" description="กรอกข้อมูลเพื่อเพิ่มสาขาใหม่ในระบบ" />

      <BranchForm />
    </div>
  );
}