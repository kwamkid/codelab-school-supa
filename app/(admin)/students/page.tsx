'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Student, Branch } from '@/types/models';
import { getAllStudentsWithParents, deleteStudent } from '@/lib/services/parents';
import { getActiveBranches } from '@/lib/services/branches';
import { Section } from '@/components/ui/section';
import { SearchInput } from '@/components/ui/search-input';
import { InlineLoading } from '@/components/ui/loading';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import {
  User,
  AlertCircle,
  Users,
  Globe,
  Loader2,
  GraduationCap,
  AlertTriangle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { Pill } from '@/components/ui/pill';
import { toast } from 'sonner';
import { usePermissions } from '@/components/auth/permission-guard';
import { useAuth } from '@/hooks/useAuth';
import { RowActions, RowAction } from '@/components/ui/row-actions';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip } from '@/components/ui/tooltip';
import { FormSelect } from '@/components/ui/form-select';
import { Camera } from 'lucide-react';
import { StudentPhotoDialog } from '@/components/students/student-photo-picker';
import { useStudentPhotoChanges, type StudentPhotoChange } from '@/lib/student-photos';
import { authFetch } from '@/lib/auth-fetch';
import { bangkokToday, thaiDateLabel } from '@/lib/format';
import { getStudentClassRows, type StudentClassRow } from '@/lib/services/enrollments';
import { SubjectBadge } from '@/components/ui/subject-badge';
import type { PillTone } from '@/components/ui/pill';
import Link from 'next/link';
import { allergyText } from '@/lib/allergy';
import { AllergyDialog } from '@/components/students/allergy-dialog';

type StudentWithInfo = Student & { 
  parentName: string; 
  parentPhone: string;
};

// The class shown on a student's row: studying now > starting soon > paused > latest finished.
const CLASS_STATUS: Record<string, { label: string; tone: PillTone; rank: number }> = {
  studying: { label: 'กำลังเรียน', tone: 'green', rank: 0 },
  upcoming: { label: 'รอเริ่มเรียน', tone: 'blue', rank: 1 },
  paused: { label: 'พักเรียน', tone: 'amber', rank: 2 },
  finished: { label: 'เรียนจบแล้ว', tone: 'gray', rank: 3 },
  transferred: { label: 'ย้ายคลาส', tone: 'gray', rank: 4 },
  dropped: { label: 'ยกเลิก', tone: 'red', rank: 5 },
  cancelled: { label: 'คลาสยกเลิก', tone: 'red', rank: 6 },
};
type ClassStatusKey = keyof typeof CLASS_STATUS;

function classStatusOf(r: StudentClassRow): ClassStatusKey {
  if (r.enrollmentStatus === 'dropped') return 'dropped';
  if (r.enrollmentStatus === 'transferred') return 'transferred';
  if (r.enrollmentStatus === 'paused') return 'paused';
  if (r.classStatus === 'cancelled') return 'cancelled';
  if (r.classStatus === 'completed' || r.enrollmentStatus === 'completed') return 'finished';
  if (r.classStatus === 'started') return 'studying';
  return 'upcoming';
}

type StudentClass = StudentClassRow & { statusKey: ClassStatusKey };
interface StudentClasses { main: StudentClass; others: StudentClass[] }

function groupStudentClasses(rows: StudentClassRow[]): Map<string, StudentClasses> {
  const by = new Map<string, StudentClass[]>();
  for (const r of rows) {
    const list = by.get(r.studentId) ?? [];
    list.push({ ...r, statusKey: classStatusOf(r) });
    by.set(r.studentId, list);
  }
  const out = new Map<string, StudentClasses>();
  by.forEach((list, id) => {
    list.sort((a, b) => CLASS_STATUS[a.statusKey].rank - CLASS_STATUS[b.statusKey].rank
      || (b.startDate ?? '').localeCompare(a.startDate ?? ''));
    out.set(id, { main: list[0], others: list.slice(1).filter((c) => c.statusKey !== 'dropped' && c.statusKey !== 'transferred') });
  });
  return out;
}

// Cache keys
const QUERY_KEYS = {
  students: ['students'],
  branches: ['branches', 'active'],
};

export default function StudentsPage() {
  const queryClient = useQueryClient();
  const { isSuperAdmin } = usePermissions();
  const { adminUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterGender, setFilterGender] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('active');
  const [filterAllergy, setFilterAllergy] = useState<string>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // รูปถ่าย: 'missing' = ต้องมีรูปตามกติกา (ยังไม่มีรูป + กำลังเรียนคลาสที่ยังไม่จบ) — same RPC as the dashboard card
  const [filterPhoto, setFilterPhoto] = useState<string>('all');
  const [missingIds, setMissingIds] = useState<Set<string> | null>(null);
  const [photoStudent, setPhotoStudent] = useState<StudentWithInfo | null>(null);
  // ประวัติแพ้ modal — null = closed, string = open with this search
  const [allergySearch, setAllergySearch] = useState<string | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('photo') === 'missing') setFilterPhoto('missing');
  }, []);

  useEffect(() => {
    if (filterPhoto !== 'missing' || missingIds) return;
    let alive = true;
    authFetch(`/api/admin/students/photo-todo?date=${bangkokToday()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => alive && setMissingIds(new Set<string>(j.missingIds || [])))
      .catch(() => alive && setMissingIds(new Set()));
    return () => { alive = false; };
  }, [filterPhoto, missingIds]);

  // a photo saved anywhere (dialog here, edit form…) → patch the cached row
  const onPhotoChange = useCallback((c: StudentPhotoChange) => {
    queryClient.setQueryData<StudentWithInfo[]>(QUERY_KEYS.students, (old) =>
      old?.map((s) => (s.id === c.studentId ? { ...s, profileImage: c.path || undefined } : s)));
    setPhotoStudent((s) => (s && s.id === c.studentId ? { ...s, profileImage: c.path || undefined } : s));
  }, [queryClient]);
  useStudentPhotoChanges(onPhotoChange);

  // ============================================
  // 🎯 Query 1: Students (Load First - Priority)
  // ============================================
  const { 
    data: students = [], 
    isLoading: loadingStudents,
    isFetching: fetchingStudents
  } = useQuery<StudentWithInfo[]>({
    queryKey: QUERY_KEYS.students,
    queryFn: getAllStudentsWithParents,
    staleTime: Infinity,
  });

  // ============================================
  // 🎯 Query 2: Branches (Load After - Optional)
  // ============================================
  // each student's classes (class · start · status · end columns)
  const { data: classRows = [] } = useQuery<StudentClassRow[]>({
    queryKey: ['students', 'class-rows'],
    queryFn: getStudentClassRows,
    staleTime: 5 * 60 * 1000,
  });
  const classesByStudent = useMemo(() => groupStudentClasses(classRows), [classRows]);

  const { data: branches = [], isLoading: loadingBranches } = useQuery<Branch[]>({
    queryKey: QUERY_KEYS.branches,
    queryFn: getActiveBranches,
    staleTime: Infinity,
  });

  // ============================================
  // 🔍 LOG 2: Students Page - รายละเอียดการนับ
  // ============================================
  useEffect(() => {
    // Debug logs removed
  }, [students, loadingStudents]);

  // Filter students
  const filteredStudents = useMemo(() => {
    let filtered = [...students];
    
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter(student => 
        student.name.toLowerCase().includes(searchLower) ||
        student.studentCode?.toLowerCase().includes(searchLower) ||
        student.nickname.toLowerCase().includes(searchLower) ||
        student.parentName.toLowerCase().includes(searchLower) ||
        student.schoolName?.toLowerCase().includes(searchLower) ||
        false
      );
    }
    
    if (filterGender !== 'all') {
      filtered = filtered.filter(student => student.gender === filterGender);
    }
    
    if (filterStatus !== 'all') {
      filtered = filtered.filter(student => 
        filterStatus === 'active' ? student.isActive : !student.isActive
      );
    }
    
    if (filterAllergy !== 'all') {
      filtered = filtered.filter(student => 
        filterAllergy === 'yes' ? !!allergyText(student.allergies) : !allergyText(student.allergies)
      );
    }
    
    if (filterPhoto === 'missing') {
      filtered = missingIds ? filtered.filter((student) => missingIds.has(student.id) && !student.profileImage) : [];
    }

    return filtered;
  }, [students, searchTerm, filterGender, filterStatus, filterAllergy, filterPhoto, missingIds]);

  // Statistics - นับจากข้อมูลจริง ไม่ขึ้นกับ filter
  const stats = useMemo(() => {
    return {
      total: students.length,
      active: students.filter(s => s.isActive).length,
      inactive: students.filter(s => !s.isActive).length,
      male: students.filter(s => s.gender === 'M').length,
      female: students.filter(s => s.gender === 'F').length,
      withAllergies: students.filter(s => allergyText(s.allergies)).length,
    };
  }, [students]);

  // Delete student handler
  const handleDeleteStudent = async (student: StudentWithInfo) => {
    setDeletingId(student.id);
    try {
      await deleteStudent(student.parentId, student.id,
        isSuperAdmin ? { force: true, adminId: adminUser?.id } : undefined
      );
      toast.success(`ลบนักเรียน "${student.nickname || student.name}" เรียบร้อยแล้ว`);
      // Invalidate all student-related queries
      await queryClient.invalidateQueries({ queryKey: ['students'] });
      await queryClient.invalidateQueries({ queryKey: ['parents-with-students-enrollments'] });
    } catch (error: any) {
      console.error('Error deleting student:', error);
      toast.error(error.message || 'ไม่สามารถลบนักเรียนได้');
    } finally {
      setDeletingId(null);
    }
  };

  // ============================================
  // 📋 Table columns (central DataTable)
  // ============================================
  const columns: DataTableColumn<StudentWithInfo>[] = [
    {
      key: 'student',
      label: 'นักเรียน',
      alwaysVisible: true,
      defaultWidth: 380,
      sortValue: (student) => student.name,
      render: (student) => (
        <div className="min-w-0 space-y-1">
          <StudentInfo
            student={{
              name: student.name, nickname: student.nickname, imageUrl: student.profileImage, gender: student.gender,
              birthdate: student.birthdate, schoolName: student.schoolName, gradeLevel: student.gradeLevel,
            }}
            show={['nickname', 'gender', 'age', 'school', 'grade']}
          />
          {!student.isActive && <div className="pl-10"><Pill tone="red" size="xs">ไม่ใช้งาน</Pill></div>}
        </div>
      ),
    },
    {
      key: 'class',
      label: 'คลาส',
      defaultWidth: 130,
      stopPropagation: true,
      sortValue: (student) => classesByStudent.get(student.id)?.main.subjectName ?? null,
      render: (student) => {
        const c = classesByStudent.get(student.id);
        if (!c) return <span className="text-gray-400">ยังไม่เคยลงเรียน</span>;
        return (
          <div className="min-w-0 space-y-1">
            <Link href={`/classes/${c.main.classId}`} className="block max-w-full hover:opacity-80">
              <SubjectBadge name={c.main.subjectName} color={c.main.subjectColor} size="xs" wrap />
            </Link>
            {c.others.length > 0 && (() => {
              const done = c.others.filter((o) => o.statusKey === 'finished').length;
              const current = c.others.length - done;
              const lines = [current && `+ เรียนอยู่อีก ${current}`, done && `+ จบแล้ว ${done} คลาส`].filter(Boolean) as string[];
              return (
                <Tooltip label={c.others.map((o) => `${o.subjectName} — ${CLASS_STATUS[o.statusKey].label}`).join('\n')}>
                  <span className="block text-sm text-gray-500 cursor-default">{lines.map((l) => <span key={l} className="block whitespace-nowrap">{l}</span>)}</span>
                </Tooltip>
              );
            })()}
          </div>
        );
      },
    },
    {
      key: 'dates',
      label: 'เรียน',
      defaultWidth: 140,
      sortValue: (student) => classesByStudent.get(student.id)?.main.startDate ?? null,
      render: (student) => {
        const m = classesByStudent.get(student.id)?.main;
        if (!m?.startDate && !m?.endDate) return <span className="text-gray-400">-</span>;
        return (
          <div className="num leading-snug whitespace-nowrap">
            <div><span className="text-gray-500">เริ่ม</span> {m?.startDate ? thaiDateLabel(m.startDate, { year: true }) : '-'}</div>
            <div><span className="text-gray-500">จบ</span> {m?.endDate ? thaiDateLabel(m.endDate, { year: true }) : '-'}</div>
          </div>
        );
      },
    },
    {
      key: 'classStatus',
      label: 'สถานะ',
      defaultWidth: 110,
      sortValue: (student) => {
        const c = classesByStudent.get(student.id);
        return c ? CLASS_STATUS[c.main.statusKey].rank : 99;
      },
      render: (student) => {
        const c = classesByStudent.get(student.id);
        if (!c) return <span className="text-gray-400">-</span>;
        const st = CLASS_STATUS[c.main.statusKey];
        return <Pill tone={st.tone} size="xs">{st.label}</Pill>;
      },
    },
    {
      key: 'parent',
      label: 'ผู้ปกครอง',
      defaultWidth: 180,
      stopPropagation: true,
      sortValue: (student) => student.parentName,
      render: (student) => (
        <ParentInfo name={student.parentName} phone={student.parentPhone} href={`/parents/${student.parentId}`} />
      ),
    },
    {
      key: 'allergies',
      label: 'ประวัติแพ้',
      align: 'center',
      defaultWidth: 100,
      stopPropagation: true,
      sortValue: (student) => !!allergyText(student.allergies),
      render: (student) => {
        const text = allergyText(student.allergies);
        if (!text) return <span className="text-gray-400">-</span>;
        return (
          <Tooltip label={`แพ้: ${text}`}>
            <button type="button" onClick={() => setAllergySearch(student.nickname || student.name)} className="press-flat">
              <Pill tone="red" size="xs"><AlertCircle className="h-3 w-3" /> แพ้</Pill>
            </button>
          </Tooltip>
        );
      },
      mobileRender: (student) => {
        const text = allergyText(student.allergies);
        return text ? <span className="text-red-600">{text}</span> : <span className="text-gray-400">-</span>;
      },
    },
    {
      key: 'actions',
      label: 'จัดการ',
      align: 'right',
      defaultWidth: 136,
      sortable: false,
      stopPropagation: true,
      render: (student) => (
        <RowActions>
          <RowAction icon={Camera} label="ถ่ายรูป" tone="primary" onClick={() => setPhotoStudent(student)} />
          <RowAction kind="edit" href={`/parents/${student.parentId}/students/${student.id}/edit`} />
          {isSuperAdmin && (
            <RowAction
              kind="delete"
              disabled={deletingId === student.id}
              confirm={{
                title: 'ยืนยันการลบนักเรียน',
                description: (
                  <>
                    คุณต้องการลบ <strong>{student.nickname || student.name}</strong> ใช่หรือไม่?
                    <br /><br />
                    <span className="text-red-500">
                      หมายเหตุ: ไม่สามารถลบนักเรียนที่มีประวัติการลงทะเบียนเรียนได้
                    </span>
                  </>
                ),
                confirmText: 'ลบนักเรียน',
              }}
              onClick={() => handleDeleteStudent(student)}
            />
          )}
        </RowActions>
      ),
    },
  ];

  // ============================================
  // 🎨 Loading States (Progressive - แสดงทีละส่วน)
  // ============================================
  
  // Phase 1: แสดง Header + Cards ก่อนเสมอ
  return (
    <div>
      <div className="mb-8">
        <h1 className="text-xl sm:text-3xl font-bold text-gray-900 flex items-center gap-3">
          <Globe className="h-8 w-8 text-blue-500" />
          นักเรียนทั้งหมด
        </h1>
        <p className="text-gray-600 mt-1">
          รายชื่อนักเรียนทั้งหมดในระบบ
          {(loadingStudents || fetchingStudents) && (
            <span className="text-orange-500 ml-2">
              (กำลังโหลดข้อมูล...)
            </span>
          )}
        </p>
      </div>

      {/* Summary Cards — full-colour (matches the parents list) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'นักเรียนทั้งหมด', value: stats.total, sub: `ใช้งาน ${stats.active} • ไม่ใช้งาน ${stats.inactive}`, Icon: GraduationCap, bg: 'bg-gradient-to-br from-gray-700 to-gray-900' },
          { label: 'นักเรียนชาย', value: stats.male, sub: `${stats.total > 0 ? ((stats.male / stats.total) * 100).toFixed(0) : 0}%`, Icon: User, bg: 'bg-gradient-to-br from-blue-500 to-blue-600' },
          { label: 'นักเรียนหญิง', value: stats.female, sub: `${stats.total > 0 ? ((stats.female / stats.total) * 100).toFixed(0) : 0}%`, Icon: User, bg: 'bg-gradient-to-br from-pink-500 to-pink-600' },
          { label: 'มีประวัติแพ้', value: stats.withAllergies, sub: 'กดเพื่อดูว่าใครแพ้อะไร', Icon: AlertTriangle, bg: 'bg-gradient-to-br from-red-500 to-red-600' },
        ].map((stat) => {
          const isAllergy = stat.label === 'มีประวัติแพ้';
          return (
          <div
            key={stat.label}
            className={cn('rounded-xl p-4 text-white shadow-sm', stat.bg, isAllergy && 'cursor-pointer hover:opacity-90 transition-opacity')}
            {...(isAllergy ? { role: 'button', tabIndex: 0, onClick: () => setAllergySearch(''), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') setAllergySearch(''); } } : {})}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white/90">{stat.label}</span>
              <stat.Icon className="h-5 w-5 text-white/80" />
            </div>
            {loadingStudents ? (
              <div className="mt-2"><InlineLoading /></div>
            ) : (
              <>
                <div className="text-2xl font-bold mt-1">{stat.value}</div>
                <p className="text-xs text-white/80 mt-1">{stat.sub}</p>
              </>
            )}
          </div>
          );
        })}
      </div>

      {/* Filters - แสดงทันที */}
      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <SearchInput
          placeholder="ค้นหาชื่อ, ชื่อเล่น, ผู้ปกครอง, โรงเรียน..."
          value={searchTerm}
          onChange={setSearchTerm}
          disabled={loadingStudents}
          className="flex-1"
        />
        
        <Select value={filterGender} onValueChange={setFilterGender} disabled={loadingStudents}>
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">ทุกเพศ</SelectItem>
            <SelectItem value="M">ชาย</SelectItem>
            <SelectItem value="F">หญิง</SelectItem>
          </SelectContent>
        </Select>
        
        <Select value={filterStatus} onValueChange={setFilterStatus} disabled={loadingStudents}>
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">ใช้งาน</SelectItem>
            <SelectItem value="inactive">ไม่ใช้งาน</SelectItem>
            <SelectItem value="all">ทั้งหมด</SelectItem>
          </SelectContent>
        </Select>

        <FormSelect
          value={filterPhoto}
          onValueChange={setFilterPhoto}
          disabled={loadingStudents}
          className="w-[200px]"
          options={[
            { value: 'all', label: 'รูปถ่าย: ทั้งหมด' },
            { value: 'missing', label: 'ยังไม่มีรูป (กำลังเรียน)' },
          ]}
        />

        <Select value={filterAllergy} onValueChange={setFilterAllergy} disabled={loadingStudents}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">ทุกคน</SelectItem>
            <SelectItem value="yes">มีประวัติแพ้</SelectItem>
            <SelectItem value="no">ไม่มีประวัติแพ้</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Students Table - แสดง skeleton หรือข้อมูล */}
      <Section
        title={
          <span className="flex items-center gap-2">
            <span>
              รายชื่อนักเรียน
              {!loadingStudents && ` (${filteredStudents.length} คน)`}
            </span>
            {fetchingStudents && !loadingStudents && (
              <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
            )}
          </span>
        }
      >
        <DataTable<StudentWithInfo>
          storageKey="students-list-v5"
          fitWidth
          columns={columns}
          data={filteredStudents}
          getRowId={(student) => student.id}
          loading={loadingStudents}
          rowClassName={(student) => (!student.isActive ? 'opacity-60' : '')}
          pageSize={20}
          pageSizeOptions={[10, 20, 50, 100]}
          emptyIcon={Users}
          emptyMessage="ไม่พบข้อมูลนักเรียน"
          emptyDescription={
            searchTerm || filterGender !== 'all' || filterStatus !== 'active' || filterAllergy !== 'all' || filterPhoto !== 'all'
              ? 'ลองปรับเงื่อนไขการค้นหา'
              : 'ยังไม่มีนักเรียนในระบบ'
          }
        />
      </Section>

      <StudentPhotoDialog
        open={!!photoStudent}
        onOpenChange={(o) => !o && setPhotoStudent(null)}
        student={photoStudent ? { id: photoStudent.id, name: photoStudent.name, nickname: photoStudent.nickname, profileImage: photoStudent.profileImage } : null}
      />

      <AllergyDialog
        open={allergySearch !== null}
        onOpenChange={(o) => !o && setAllergySearch(null)}
        students={students}
        initialSearch={allergySearch ?? ''}
      />
    </div>
  );
}