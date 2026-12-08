'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormSelect } from '@/components/ui/form-select';
import { Pill } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import { StudentInfo } from '@/components/ui/person-info';
import { FormSheet, FormSection, FieldGrid, Field, FormActions } from '@/components/ui/form-layout';
import { ChevronLeft, ChevronRight, GraduationCap, Plus, Trash2, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { StepProps, StudentFormData, DEFAULT_STUDENT } from '../enrollment-types';
import { getStudentsByParent } from '@/lib/services/parents';
import { Student } from '@/types/models';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { calculateAge } from '@/lib/utils';

export default function StudentInfoStep({ formData, setFormData, onNext, onBack }: StepProps) {
  const [existingStudents, setExistingStudents] = useState<Student[]>([]);

  useEffect(() => {
    if (formData.existingParentId) {
      loadExistingStudents();
    }
  }, [formData.existingParentId]);

  const loadExistingStudents = async () => {
    if (!formData.existingParentId) return;
    try {
      const students = await getStudentsByParent(formData.existingParentId);
      setExistingStudents(students);
    } catch (error) {
      console.error('Error loading students:', error);
    }
  };

  const updateStudent = (index: number, updates: Partial<StudentFormData>) => {
    setFormData(prev => ({
      ...prev,
      students: prev.students.map((s, i) =>
        i === index ? { ...s, ...updates } : s
      ),
    }));
  };

  const selectExistingStudent = (index: number, student: Student) => {
    updateStudent(index, {
      mode: 'existing',
      existingStudentId: student.id,
      name: student.name,
      nickname: student.nickname,
      birthdate: student.birthdate instanceof Date
        ? student.birthdate.toISOString().split('T')[0]
        : new Date(student.birthdate).toISOString().split('T')[0],
      gender: student.gender,
      schoolName: student.schoolName || '',
      gradeLevel: student.gradeLevel || '',
      allergies: student.allergies || '',
      specialNeeds: student.specialNeeds || '',
    });
  };

  const addStudent = () => {
    setFormData(prev => ({
      ...prev,
      students: [...prev.students, { ...DEFAULT_STUDENT }],
    }));
  };

  const removeStudent = (index: number) => {
    if (formData.students.length <= 1) {
      toast.error('ต้องมีนักเรียนอย่างน้อย 1 คน');
      return;
    }
    setFormData(prev => ({
      ...prev,
      students: prev.students.filter((_, i) => i !== index),
    }));
  };

  const validate = (): boolean => {
    for (let i = 0; i < formData.students.length; i++) {
      const s = formData.students[i];
      if (s.mode === 'existing' && s.existingStudentId) continue;

      if (!s.name.trim()) {
        toast.error(`กรุณากรอกชื่อนักเรียนคนที่ ${i + 1}`);
        return false;
      }
      if (!s.nickname.trim()) {
        toast.error(`กรุณากรอกชื่อเล่นนักเรียนคนที่ ${i + 1}`);
        return false;
      }
      if (!s.birthdate) {
        toast.error(`กรุณาเลือกวันเกิดนักเรียนคนที่ ${i + 1}`);
        return false;
      }

      const age = calculateAge(new Date(s.birthdate));
      if (age < 3 || age > 20) {
        toast.error(`อายุนักเรียนคนที่ ${i + 1} ไม่อยู่ในช่วงที่รองรับ (3-20 ปี)`);
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validate()) {
      onNext();
    }
  };

  return (
    <div className="space-y-4">
      <FormSheet>
        {formData.students.map((student, index) => (
          <FormSection
            key={index}
            icon={GraduationCap}
            title={
              <span className="flex items-center gap-2">
                นักเรียนคนที่ {index + 1}
                {student.mode === 'existing' && <Pill tone="gray" size="sm">ข้อมูลเดิม</Pill>}
              </span>
            }
            action={formData.students.length > 1 && (
              <Tooltip label="ลบนักเรียนคนนี้">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="ลบนักเรียนคนนี้"
                  onClick={() => removeStudent(index)}
                  className="text-red-500 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </Tooltip>
            )}
          >
            {/* Select existing student if parent exists */}
            {existingStudents.length > 0 && student.mode === 'new' && (
              <div className="space-y-2">
                <p className="flex items-center gap-1 font-medium text-blue-700">
                  <UserCheck className="h-4 w-4" />
                  เลือกนักเรียนที่มีอยู่แล้ว
                </p>
                <div className="flex flex-wrap gap-2">
                  {existingStudents
                    .filter(es => !formData.students.some(
                      (s, i) => i !== index && s.existingStudentId === es.id
                    ))
                    .map(es => (
                      <Button key={es.id} variant="outline" onClick={() => selectExistingStudent(index, es)}>
                        {es.nickname} ({es.name})
                      </Button>
                    ))}
                </div>
              </div>
            )}

            {student.mode === 'existing' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <StudentInfo
                  student={{ name: student.name, nickname: student.nickname, birthdate: student.birthdate || null }}
                  show={['nickname', 'age']}
                  size="lg"
                />
                <Button variant="ghost" onClick={() => updateStudent(index, { mode: 'new', existingStudentId: undefined })}>
                  เปลี่ยน
                </Button>
              </div>
            )}

            {student.mode === 'new' && (
              <FieldGrid>
                <Field label="ชื่อ-นามสกุล" required>
                  <Input
                    value={student.name}
                    onChange={e => updateStudent(index, { name: e.target.value })}
                    placeholder="ชื่อ นามสกุล"
                  />
                </Field>
                <Field label="ชื่อเล่น" required>
                  <Input
                    value={student.nickname}
                    onChange={e => updateStudent(index, { nickname: e.target.value })}
                    placeholder="ชื่อเล่น"
                  />
                </Field>
                <Field
                  label="วันเกิด"
                  required
                  hint={student.birthdate ? `อายุ ${calculateAge(new Date(student.birthdate))} ปี` : undefined}
                >
                  <DateRangePicker
                    mode="single"
                    value={student.birthdate || undefined}
                    onChange={(date) => updateStudent(index, { birthdate: date || '' })}
                    maxDate={new Date()}
                    placeholder="เลือกวันเกิด"
                  />
                </Field>
                <Field label="เพศ" required>
                  <FormSelect
                    value={student.gender}
                    onValueChange={v => updateStudent(index, { gender: v as 'M' | 'F' })}
                    options={[{ value: 'M', label: 'ชาย' }, { value: 'F', label: 'หญิง' }]}
                  />
                </Field>
                <Field label="โรงเรียน">
                  <Input
                    value={student.schoolName}
                    onChange={e => updateStudent(index, { schoolName: e.target.value })}
                    placeholder="ชื่อโรงเรียน"
                  />
                </Field>
                <Field label="ระดับชั้น">
                  <Input
                    value={student.gradeLevel}
                    onChange={e => updateStudent(index, { gradeLevel: e.target.value })}
                    placeholder="ป.1, ม.1"
                  />
                </Field>
                <Field label="ประวัติการแพ้" span={2}>
                  <Input
                    value={student.allergies}
                    onChange={e => updateStudent(index, { allergies: e.target.value })}
                    placeholder="อาหาร ยา หรืออื่นๆ ที่แพ้"
                  />
                </Field>
                <Field label="ความต้องการพิเศษ" span={2}>
                  <Input
                    value={student.specialNeeds}
                    onChange={e => updateStudent(index, { specialNeeds: e.target.value })}
                    placeholder="ถ้ามี"
                  />
                </Field>
              </FieldGrid>
            )}
          </FormSection>
        ))}
        <FormSection>
          <Button variant="outline" onClick={addStudent}>
            <Plus className="h-4 w-4" />
            เพิ่มนักเรียน
          </Button>
        </FormSection>
      </FormSheet>

      <FormActions className="justify-between">
        <Button variant="outline" onClick={onBack}>
          <ChevronLeft className="h-4 w-4" />
          ย้อนกลับ
        </Button>
        <Button onClick={handleNext}>
          ถัดไป
          <ChevronRight className="h-4 w-4" />
        </Button>
      </FormActions>
    </div>
  );
}
