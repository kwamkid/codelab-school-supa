'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { FormSheet, FormSection } from '@/components/ui/form-layout';
import { TestTube, UserPlus, Users } from 'lucide-react';
import { EnrollmentSource, StepProps, DEFAULT_STUDENT } from '../enrollment-types';

const SOURCE_OPTIONS: {
  value: EnrollmentSource;
  label: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    value: 'trial',
    label: 'จากทดลองเรียน',
    description: 'ลงทะเบียนจากการทดลองเรียน (มีข้อมูลบางส่วนจากการจอง)',
    icon: <TestTube className="h-8 w-8 text-cyan-600" />,
  },
  {
    value: 'new',
    label: 'ลูกค้าใหม่',
    description: 'สร้างข้อมูลผู้ปกครองและนักเรียนใหม่ทั้งหมด',
    icon: <UserPlus className="h-8 w-8 text-green-600" />,
  },
  {
    value: 'existing',
    label: 'ลูกค้าเดิม',
    description: 'ค้นหาผู้ปกครองเดิมจากเบอร์โทรศัพท์',
    icon: <Users className="h-8 w-8 text-blue-600" />,
  },
];

export default function SourceSelectionStep({ formData, setFormData, onNext }: StepProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSelect = (source: EnrollmentSource) => {
    // Update URL param
    const params = new URLSearchParams(searchParams.toString());
    params.set('type', source);
    router.replace(`?${params.toString()}`, { scroll: false });

    // Clear stale data when switching source
    setFormData(prev => ({
      ...prev,
      source,
      parentMode: source === 'existing' ? 'existing' : 'new',
      existingParentId: undefined,
      parentName: '',
      parentPhone: '',
      parentEmail: '',
      emergencyPhone: '',
      students: [{ ...DEFAULT_STUDENT }],
    }));
    onNext();
  };

  return (
    <FormSheet>
      <FormSection title="เลือกประเภทการลงทะเบียน">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SOURCE_OPTIONS.map(option => (
            <button
              key={option.value}
              type="button"
              className="press-flat rounded-lg border p-6 text-center space-y-3 transition-all hover:border-red-300 hover:bg-red-50/40"
              onClick={() => handleSelect(option.value)}
            >
              <div className="flex justify-center">{option.icon}</div>
              <div className="text-lg font-medium">{option.label}</div>
              <p className="text-base text-gray-500">{option.description}</p>
            </button>
          ))}
        </div>
      </FormSection>
    </FormSheet>
  );
}
