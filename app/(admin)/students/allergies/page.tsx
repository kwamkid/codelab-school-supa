'use client';

// /students/allergies — only students with a real allergy (lib/allergy.ts: "ไม่มี", "-", "No" … are not).
// Opened from the students page (header button, red summary card, the "แพ้" chip → ?q=<name>).
// Same cached student list as /students (react-query key ['students']).

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { getAllStudentsWithParents } from '@/lib/services/parents';
import { allergyText } from '@/lib/allergy';
import { PageHeader } from '@/components/ui/page-header';
import { Section } from '@/components/ui/section';
import { SearchInput } from '@/components/ui/search-input';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { RowActions, RowAction } from '@/components/ui/row-actions';
import { AllergyPhoneList } from '@/components/students/student-phone-view';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { usePageRefresh } from '@/hooks/usePageRefresh';
import type { Student } from '@/types/models';

type Row = Student & { parentName: string; parentPhone: string; allergy: string };

export default function StudentAllergiesPage() {
  const [q, setQ] = useState('');
  const isPhone = useIsAppShell();
  usePageRefresh(); // all React Query
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get('q');
    if (v) setQ(v);
  }, []);

  const { data: students = [], isLoading } = useQuery({
    queryKey: ['students'],
    queryFn: getAllStudentsWithParents,
    staleTime: Infinity,
  });

  const rows = useMemo<Row[]>(
    () => students
      .filter((s) => s.isActive)
      .map((s) => ({ ...s, allergy: allergyText(s.allergies) ?? '' }))
      .filter((s) => s.allergy),
    [students],
  );
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((s) => [s.name, s.nickname, s.parentName, s.schoolName, s.allergy].some((v) => v?.toLowerCase().includes(t)));
  }, [rows, q]);

  const columns: DataTableColumn<Row>[] = [
    {
      key: 'student', label: 'นักเรียน', alwaysVisible: true, defaultWidth: 300, sortValue: (s) => s.name,
      render: (s) => (
        <StudentInfo
          student={{ name: s.name, nickname: s.nickname, imageUrl: s.profileImage, gender: s.gender, birthdate: s.birthdate, schoolName: s.schoolName, gradeLevel: s.gradeLevel }}
          show={['nickname', 'gender', 'age', 'school', 'grade']}
          size="lg"
        />
      ),
    },
    {
      key: 'allergy', label: 'แพ้อะไร', defaultWidth: 280, sortValue: (s) => s.allergy,
      render: (s) => <span className="font-medium text-red-600 whitespace-normal">{s.allergy}</span>,
    },
    {
      key: 'special', label: 'ความต้องการพิเศษ', defaultWidth: 200, sortValue: (s) => s.specialNeeds || null,
      render: (s) => s.specialNeeds?.trim()
        ? <span className="text-amber-700 whitespace-normal">{s.specialNeeds}</span>
        : <span className="text-gray-400">-</span>,
    },
    {
      key: 'parent', label: 'ผู้ปกครอง', defaultWidth: 200, stopPropagation: true, sortValue: (s) => s.parentName,
      render: (s) => <ParentInfo name={s.parentName} phone={s.parentPhone} href={`/parents/${s.parentId}`} size="sm" />,
    },
    {
      key: 'actions', label: 'จัดการ', align: 'right', defaultWidth: 80, sortable: false, stopPropagation: true,
      render: (s) => (
        <RowActions>
          <RowAction kind="edit" href={`/parents/${s.parentId}/students/${s.id}/edit`} />
        </RowActions>
      ),
    },
  ];

  return (
    <div className="app-page text-base">
      <PageHeader
        title="นักเรียนที่มีประวัติแพ้"
        icon={AlertTriangle}
        iconColor="text-red-500"
        backHref="/students"
        className="max-lg:mb-4"
        description="เฉพาะนักเรียนที่ใช้งานอยู่ — ค้นหาชื่อเด็ก หรือสิ่งที่แพ้ เช่น ถั่ว · อาหารทะเล"
      />
      {isPhone ? <AllergyPhoneList students={list} loading={isLoading} search={q} onSearch={setQ} /> : (
      <Section
        title="รายชื่อ"
        count={isLoading ? undefined : list.length}
        action={<SearchInput value={q} onChange={setQ} placeholder="ค้นหาเด็ก หรือสิ่งที่แพ้" className="w-full sm:w-[320px]" />}
      >
        <DataTable<Row>
          storageKey="students-allergies"
          columns={columns}
          data={list}
          getRowId={(s) => s.id}
          loading={isLoading}
          pageSize={50}
          emptyIcon={AlertTriangle}
          emptyMessage={q ? 'ไม่พบรายการ' : 'ไม่มีนักเรียนที่มีประวัติแพ้'}
        />
      </Section>
      )}
    </div>
  );
}
