'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Student, Branch } from '@/types/models';
import { getAllStudentsWithParents, deleteStudent } from '@/lib/services/parents';
import { getActiveBranches } from '@/lib/services/branches';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Section } from '@/components/ui/section';
import { SearchInput } from '@/components/ui/search-input';
import { InlineLoading } from '@/components/ui/loading';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import {
  User,
  Cake,
  School,
  AlertCircle,
  Users,
  Globe,
  Loader2,
  GraduationCap,
  AlertTriangle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from "@/components/ui/badge";
import { calculateAge } from '@/lib/utils';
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
import { bangkokToday } from '@/lib/format';

type StudentWithInfo = Student & { 
  parentName: string; 
  parentPhone: string;
};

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
        filterAllergy === 'yes' ? !!student.allergies : !student.allergies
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
      withAllergies: students.filter(s => s.allergies).length,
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
      label: 'ข้อมูลนักเรียน',
      alwaysVisible: true,
      defaultWidth: 260,
      sortValue: (student) => student.name,
      render: (student) => (
        <div className="min-w-0 space-y-1">
          <StudentInfo
            student={{ name: student.name, nickname: student.nickname, imageUrl: student.profileImage }}
            show={['nickname']}
            size="lg"
          />
          {(student.studentCode || !student.isActive) && (
            <div className="flex flex-wrap items-center gap-1.5 pl-12">
              {student.studentCode && <span className="font-mono text-sm text-red-600">{student.studentCode}</span>}
              {!student.isActive && <Pill tone="red" size="xs">ไม่ใช้งาน</Pill>}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'genderAge',
      label: 'เพศ / อายุ',
      defaultWidth: 120,
      sortValue: (student) => (student.birthdate ? calculateAge(student.birthdate) : null),
      render: (student) => (
        <div className="space-y-1">
          <Badge
            className={student.gender === 'M'
              ? 'bg-blue-100 text-blue-700'
              : 'bg-pink-100 text-pink-700'
            }
          >
            {student.gender === 'M' ? 'ชาย' : 'หญิง'}
          </Badge>
          <p className="flex items-center gap-1">
            <Cake className="h-3 w-3 text-gray-400" />
            {calculateAge(student.birthdate)} ปี
          </p>
        </div>
      ),
    },
    {
      key: 'school',
      label: 'โรงเรียน',
      defaultWidth: 180,
      sortValue: (student) => student.schoolName || null,
      render: (student) => student.schoolName ? (
        <div className="min-w-0">
          <Tooltip label={student.schoolName}><p className="font-medium flex items-center gap-1">
            <School className="h-3 w-3 text-gray-400 flex-shrink-0" />
            <span className="truncate">{student.schoolName}</span>
          </p></Tooltip>
          {student.gradeLevel && (
            <p className="text-gray-500 truncate">{student.gradeLevel}</p>
          )}
        </div>
      ) : (
        <span className="text-gray-400">-</span>
      ),
    },
    {
      key: 'parent',
      label: 'ผู้ปกครอง',
      defaultWidth: 180,
      stopPropagation: true,
      sortValue: (student) => student.parentName,
      render: (student) => (
        <ParentInfo name={student.parentName} phone={student.parentPhone} href={`/parents/${student.parentId}`} size="sm" />
      ),
    },
    {
      key: 'allergies',
      label: 'ประวัติแพ้',
      align: 'center',
      defaultWidth: 100,
      sortValue: (student) => !!student.allergies,
      render: (student) => student.allergies ? (
        <Tooltip label={`แพ้: ${student.allergies}`}>
          <Badge variant="destructive">
            <AlertCircle className="h-3 w-3 mr-1" />
            มี
          </Badge>
        </Tooltip>
      ) : (
        <span className="text-gray-400">-</span>
      ),
      mobileRender: (student) => student.allergies
        ? <span className="text-red-600">{student.allergies}</span>
        : <span className="text-gray-400">-</span>,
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
          { label: 'มีประวัติแพ้', value: stats.withAllergies, sub: 'ต้องระวัง', Icon: AlertTriangle, bg: 'bg-gradient-to-br from-red-500 to-red-600' },
        ].map((stat) => (
          <div key={stat.label} className={cn('rounded-xl p-4 text-white shadow-sm', stat.bg)}>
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
        ))}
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
          storageKey="students-list-v2"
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

      {/* Allergies Details - แสดงเฉพาะเมื่อมีข้อมูลแล้ว */}
      {!loadingStudents && filteredStudents.some(s => s.allergies) && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-red-600 flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              รายละเอียดการแพ้อาหาร/ยา (ตามตัวกรอง)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {filteredStudents
                .filter(s => s.allergies)
                .map(student => (
                  <div key={student.id} className="flex items-start gap-4 p-3 bg-red-50 rounded-lg">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{student.nickname || student.name}</p>
                      <p className="text-sm text-red-600">แพ้: {student.allergies}</p>
                    </div>
                    {student.specialNeeds && (
                      <Badge variant="outline" className="flex-shrink-0">
                        มีความต้องการพิเศษ
                      </Badge>
                    )}
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}