'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Student } from '@/types/models';
import { getStudent } from '@/lib/services/parents';
import StudentForm from '@/components/students/student-form';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { SectionLoading } from '@/components/ui/loading';

export default function EditStudentPage() {
  const params = useParams();
  const parentId = params.id as string;
  const studentId = params.studentId as string;
  
  const [student, setStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (parentId && studentId) {
      loadStudent();
    }
  }, [parentId, studentId]);

  const loadStudent = async () => {
    try {
      const data = await getStudent(parentId, studentId);
      setStudent(data);
    } catch (error) {
      console.error('Error loading student:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!student) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลนักเรียน</p>
        <Link href={`/parents/${parentId}`} className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้าข้อมูลผู้ปกครอง
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <Link 
          href={`/parents/${parentId}`}
          className="inline-flex items-center text-sm text-gray-600 hover:text-gray-900"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          กลับไปหน้าข้อมูลผู้ปกครอง
        </Link>
      </div>

      <div className="mb-8">
        <h1 className="text-xl sm:text-3xl font-bold text-gray-900">แก้ไขข้อมูลนักเรียน</h1>
        <p className="text-gray-600 mt-1">
          แก้ไขข้อมูล {student.nickname || student.name}
          {student.studentCode && <> · รหัส <span className="num font-medium text-gray-900">{student.studentCode}</span></>}
        </p>
      </div>

      <StudentForm parentId={parentId} student={student} isEdit />
    </div>
  );
}