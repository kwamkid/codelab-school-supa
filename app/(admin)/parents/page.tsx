'use client';

import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Parent, Student } from '@/types/models';
import { getParentsWithStudentsAndEnrollments, deleteParent, deleteStudent } from '@/lib/services/parents';
import { getActiveBranches } from '@/lib/services/branches';
import { getClasses } from '@/lib/services/classes';
import { Section } from '@/components/ui/section';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { ParentViewDialog } from '@/components/parents/parent-view-dialog';
import { SearchInput } from '@/components/ui/search-input';
import { FormSelect } from '@/components/ui/form-select';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { cn } from '@/lib/utils';
import {
  Plus,
  Users,
  Mail,
  User,
  Cake,
  School,
  GraduationCap,
  Globe,
  BellOff,
  Loader2,
  RefreshCw,
  CornerDownRight,
  FlaskConical
} from 'lucide-react';
import { LineIcon } from '@/components/ui/line-icon';
import { Tooltip } from '@/components/ui/tooltip';
import { authFetch } from '@/lib/auth-fetch';
import Link from 'next/link';
import { Badge } from "@/components/ui/badge";
import { formatDate, calculateAge } from '@/lib/utils';
import { PermissionGuard, usePermissions } from '@/components/auth/permission-guard';
import { useAuth } from '@/hooks/useAuth';
import { ActionButton } from '@/components/ui/action-button';
import { ParentInfo } from '@/components/ui/person-info';
import { Pill } from '@/components/ui/pill';
import { SectionLoading, InlineLoading } from '@/components/ui/loading';
import { toast } from 'sonner';
import { RowActions, RowAction } from '@/components/ui/row-actions';
import { BranchBadge } from '@/components/ui/branch-badge';
import { AppFab } from '@/components/layout/app-fab';
import { ParentPhoneView } from '@/components/parents/parent-phone-view';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { usePageRefresh } from '@/hooks/usePageRefresh';

interface StudentEnrollment {
  id: string;
  classId: string;
  branchId: string;
  status: string;
}

interface StudentWithEnrollment extends Student {
  enrollments: StudentEnrollment[];
  hasActiveClass?: boolean;
  enrollmentStatus?: 'active' | 'completed' | 'never';
}

interface ParentWithInfo extends Parent {
  students: StudentWithEnrollment[];
  activeStudentCount?: number;
  enrollmentStatus?: 'active' | 'completed' | 'never' | 'mixed';
  isTest?: boolean;
}


export default function ParentsPage() {
  const { isSuperAdmin } = usePermissions();
  const { adminUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [viewParentId, setViewParentId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [deletingParentId, setDeletingParentId] = useState<string | null>(null);
  const [deletingStudentId, setDeletingStudentId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const isPhone = useIsAppShell();
  usePageRefresh(); // all React Query

  // ============================================
  // 🎯 Query 1: Parents with Students & Enrollments (Single Query)
  // ============================================
  const { data: parentsRaw = [], isLoading: loadingParents } = useQuery({
    queryKey: ['parents-with-students-enrollments'],
    queryFn: getParentsWithStudentsAndEnrollments,
    staleTime: Infinity,
  });

  // ============================================
  // 🎯 Query 2-3: Supporting Data
  // ============================================
  const { data: branches = [], isLoading: loadingBranches } = useQuery({
    queryKey: ['branches', 'active'],
    queryFn: getActiveBranches,
    staleTime: Infinity,
  });

  const { data: classes = [], isLoading: loadingClasses } = useQuery({
    queryKey: ['classes'],
    queryFn: () => getClasses(),
    staleTime: Infinity,
  });

  // Create lookup maps
  const branchesMap = useMemo(() => 
    new Map(branches.map(b => [b.id, b])), 
    [branches]
  );
  
  const classesMap = useMemo(() => 
    new Map(classes.map(c => [c.id, c])), 
    [classes]
  );

  // ถาม LINE ทีละคนว่าแอด OA แล้วหรือยัง แล้วเก็บผลลง parents.line_friend_state
  // (cron รายวันก็ทำให้อยู่ ปุ่มนี้ไว้เช็คสดหลังตามผู้ปกครองให้แอด)
  const scanFriendship = async () => {
    if (scanning) return;
    setScanning(true);
    try {
      const res = await authFetch('/api/admin/line/friendship-scan', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'ตรวจสอบไม่สำเร็จ');
        return;
      }
      toast.success(`ตรวจสอบ ${data.checked} คน — ยังไม่แอด ${data.notFriends} คน`);
      queryClient.invalidateQueries({ queryKey: ['parents-with-students-enrollments'] });
    } catch {
      toast.error('เกิดข้อผิดพลาด');
    } finally {
      setScanning(false);
    }
  };

  const getBranchName = (branchId: string) => branchesMap.get(branchId)?.name || 'Unknown';
  const getClassInfo = (classId: string) => classesMap.get(classId);

  // Process parents data with enrollment status (computed from already-loaded data)
  const allParentsData = useMemo(() => {
    if (!parentsRaw.length) return [];

    return parentsRaw.map((parent) => {
      const studentsWithStatus = parent.students.map((student) => {
        let hasActiveClass = false;
        let enrollmentStatus: 'active' | 'completed' | 'never' = 'never';

        if (student.enrollments.length > 0) {
          const activeEnrollments = student.enrollments.filter(e => {
            const cls = classesMap.get(e.classId);
            return e.status === 'active' && cls && cls.status !== 'completed';
          });

          hasActiveClass = activeEnrollments.length > 0;
          enrollmentStatus = hasActiveClass ? 'active' : 'completed';
        }

        return {
          ...student,
          hasActiveClass,
          enrollmentStatus
        };
      });

      const activeCount = studentsWithStatus.filter(s => s.isActive).length;
      const statuses = studentsWithStatus.map(s => s.enrollmentStatus);

      let parentStatus: 'active' | 'completed' | 'never' | 'mixed' = 'never';
      if (statuses.includes('active')) {
        parentStatus = 'active';
      } else if (statuses.includes('completed')) {
        parentStatus = 'completed';
      } else if (statuses.length > 1 && new Set(statuses).size > 1) {
        parentStatus = 'mixed';
      }

      return {
        ...parent,
        students: studentsWithStatus,
        activeStudentCount: activeCount,
        enrollmentStatus: parentStatus
      };
    });
  }, [parentsRaw, classesMap]);

  // admin "ทดลองกรอกฟอร์ม" families (is_test) — never in the cards/counts, only under "ข้อมูลทดสอบ"
  const testParents = useMemo(() => allParentsData.filter((p) => p.isTest), [allParentsData]);

  // Filter parents
  const scopedParents = useMemo(() => {
    let filtered = allParentsData.filter((p) => !p.isTest);

    if (filterBranch !== 'all') {
      filtered = filtered.filter(parent => {
        const hasStudentInBranch = parent.students?.some(student =>
          student.enrollments?.some(e => e.branchId === filterBranch)
        );
        const interestedInBranch = parent.preferredBranchId === filterBranch;
        return hasStudentInBranch || interestedInBranch;
      });
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(parent =>
        parent.displayName.toLowerCase().includes(term) ||
        parent.phone?.toLowerCase().includes(term) ||
        parent.email?.toLowerCase().includes(term) ||
        parent.students?.some(s =>
          s.name.toLowerCase().includes(term) ||
          s.nickname?.toLowerCase().includes(term)
        )
      );
    }

    return filtered;
  }, [allParentsData, searchTerm, filterBranch]);

  // ตัวเลขบนการ์ดนับจาก scope (สาขา+ค้นหา) ไม่รวมตัวกรองสถานะ — ไม่งั้นพอกดการ์ด
  // ใบหนึ่ง ใบอื่นจะกลายเป็น 0 หมดจนกดสลับไปมาไม่ได้
  const stats = useMemo(() => {
    const activeCount = scopedParents.filter(p => p.enrollmentStatus === 'active').length;
    const completedCount = scopedParents.filter(p => p.enrollmentStatus === 'completed' || p.enrollmentStatus === 'mixed').length;
    const neverCount = scopedParents.filter(p => p.enrollmentStatus === 'never').length;

    return {
      totalParents: scopedParents.length,
      totalStudents: scopedParents.reduce((sum, p) => sum + (p.activeStudentCount || 0), 0),
      withLineId: scopedParents.filter(p => p.lineUserId).length,
      // ผูก LINE แล้วแต่ยังไม่ได้แอด OA → ระบบส่งแจ้งเตือนไม่ถึงเลย
      notFriend: scopedParents.filter(p => p.lineUserId && p.lineFriendState === 'not_friend').length,
      activeEnrollment: activeCount,
      completedEnrollment: completedCount,
      neverEnrolled: neverCount
    };
  }, [scopedParents]);

  const filteredParents = useMemo(() => {
    if (filterStatus === 'test') return testParents;
    if (filterStatus === 'all') return scopedParents;
    return scopedParents.filter(parent => {
      if (filterStatus === 'active') return parent.enrollmentStatus === 'active';
      if (filterStatus === 'completed') return parent.enrollmentStatus === 'completed' || parent.enrollmentStatus === 'mixed';
      if (filterStatus === 'never') return parent.enrollmentStatus === 'never';
      if (filterStatus === 'line_connected') return !!parent.lineUserId;
      if (filterStatus === 'line_not_friend') return !!parent.lineUserId && parent.lineFriendState === 'not_friend';
      return true;
    });
  }, [scopedParents, testParents, filterStatus]);

  // Toggle row expansion
  const toggleRow = (parentId: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(parentId)) {
      newExpanded.delete(parentId);
    } else {
      newExpanded.add(parentId);
    }
    setExpandedRows(newExpanded);
  };

  // Delete parent handler
  const handleDeleteParent = async (parent: ParentWithInfo) => {
    setDeletingParentId(parent.id);
    try {
      await deleteParent(parent.id);
      toast.success(`ลบผู้ปกครอง "${parent.displayName}" เรียบร้อยแล้ว`);
      queryClient.invalidateQueries({ queryKey: ['parents-with-students-enrollments'] });
    } catch (error: any) {
      console.error('Error deleting parent:', error);
      toast.error(error.message || 'ไม่สามารถลบผู้ปกครองได้');
    } finally {
      setDeletingParentId(null);
    }
  };

  // Delete student handler
  const handleDeleteStudent = async (parentId: string, student: StudentWithEnrollment) => {
    setDeletingStudentId(student.id);
    try {
      await deleteStudent(parentId, student.id,
        isSuperAdmin ? { force: true, adminId: adminUser?.id } : undefined
      );
      toast.success(`ลบนักเรียน "${student.nickname || student.name}" เรียบร้อยแล้ว`);
      queryClient.invalidateQueries({ queryKey: ['parents-with-students-enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    } catch (error: any) {
      console.error('Error deleting student:', error);
      toast.error(error.message || 'ไม่สามารถลบนักเรียนได้');
    } finally {
      setDeletingStudentId(null);
    }
  };

  // ============================================
  // 📋 Table columns (central DataTable)
  // ============================================
  const columns: DataTableColumn<ParentWithInfo>[] = [
    {
      key: 'name',
      label: 'ชื่อผู้ปกครอง',
      alwaysVisible: true,
      defaultWidth: 240,
      sortValue: (parent) => parent.displayName,
      render: (parent) => (
        <div className="min-w-0 space-y-1">
          <ParentInfo name={parent.displayName} imageUrl={parent.pictureUrl} phone={parent.phone} href={`/parents/${parent.id}`} size="lg" />
          <div className="pl-12 flex flex-wrap gap-1">
            {parent.isTest && <Pill tone="amber" size="xs">ทดสอบ</Pill>}
            {parent.enrollmentStatus === 'active' ? (
              <Pill tone="green" size="xs">กำลังเรียน</Pill>
            ) : parent.enrollmentStatus === 'completed' || parent.enrollmentStatus === 'mixed' ? (
              <Pill tone="orange" size="xs">จบคอร์สแล้ว</Pill>
            ) : (
              <Pill tone="gray" size="xs">ยังไม่ลงคอร์ส</Pill>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'อีเมล',
      defaultWidth: 200,
      sortable: false,
      render: (parent) => (
        parent.email ? (
          <div className="flex min-w-0 items-center gap-1">
            <Mail className="h-3 w-3 shrink-0" />
            <Tooltip label={parent.email} onlyWhenClipped><span className="min-w-0 break-all line-clamp-1">
              {parent.email}
            </span></Tooltip>
          </div>
        ) : null
      ),
    },
    {
      key: 'children',
      label: 'จำนวนลูก',
      align: 'center',
      defaultWidth: 110,
      sortValue: (parent) => parent.activeStudentCount || 0,
      render: (parent) => (
        <div className="space-y-1">
          <Badge variant="secondary">
            {parent.activeStudentCount || 0} คน
          </Badge>
          {parent.students && parent.students.length !== parent.activeStudentCount && (
            <div className="text-gray-500">
              (ทั้งหมด {parent.students.length})
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'line',
      label: 'LINE',
      align: 'center',
      defaultWidth: 90,
      sortable: false,
      render: (parent) => parent.lineUserId && parent.lineFriendState === 'not_friend' ? (
        // ผูก LINE แล้วก็จริง แต่ไม่ได้แอด OA → push ไม่ถึง ต้องเห็นชัด
        <Tooltip label="ผูก LINE แล้ว แต่ยังไม่ได้เพิ่ม LINE ทางการเป็นเพื่อน — ระบบส่งแจ้งเตือนไม่ถึง">
          <span className="inline-flex flex-col items-center gap-0.5">
            <LineIcon connected className="h-5 w-5" />
            <span className="text-sm font-medium text-red-600 whitespace-nowrap">
              ยังไม่แอด
            </span>
          </span>
        </Tooltip>
      ) : (
        <LineIcon
          connected={!!parent.lineUserId}
          className="h-5 w-5 mx-auto"
          aria-label={parent.lineUserId ? 'เชื่อมต่อ LINE แล้ว' : 'ยังไม่เชื่อมต่อ LINE'}
        />
      ),
    },
    {
      key: 'preferredBranch',
      label: 'สาขาที่สะดวก',
      defaultWidth: 150,
      sortable: false,
      render: (parent) => loadingBranches ? (
        <InlineLoading />
      ) : parent.preferredBranchId ? (
        <BranchBadge branchId={parent.preferredBranchId} />
      ) : (
        <span className="text-gray-400">-</span>
      ),
    },
    {
      key: 'enrolledBranches',
      label: 'สาขาที่เรียน',
      defaultWidth: 200,
      sortable: false,
      render: (parent) => (
        <div className="flex flex-wrap gap-1 max-w-[200px]">
          {loadingBranches ? (
            <InlineLoading />
          ) : (() => {
            const enrolledBranches = new Set<string>();
            parent.students?.forEach(student => {
              student.enrollments?.forEach(enrollment => {
                enrolledBranches.add(enrollment.branchId);
              });
            });

            return enrolledBranches.size > 0 ? (
              Array.from(enrolledBranches).map(branchId => (
                <BranchBadge key={branchId} branchId={branchId} />
              ))
            ) : (
              <span className="text-gray-400">ยังไม่ลงคอร์ส</span>
            );
          })()}
        </div>
      ),
    },
    {
      key: 'created',
      label: 'วันที่ลงทะเบียน',
      defaultWidth: 140,
      sortValue: (parent) => parent.createdAt ? new Date(parent.createdAt).getTime() : null,
      render: (parent) => formatDate(parent.createdAt),
    },
    {
      key: 'actions',
      label: 'จัดการ',
      align: 'right',
      defaultWidth: 136,
      sortable: false,
      stopPropagation: true,
      render: (parent) => (
        <RowActions>
          <RowAction kind="view" onClick={() => setViewParentId(parent.id)} />
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <RowAction kind="edit" href={`/parents/${parent.id}`} />
          </PermissionGuard>
          {isSuperAdmin && (
            <RowAction
              kind="delete"
              disabled={deletingParentId === parent.id}
              confirm={{
                title: 'ยืนยันการลบผู้ปกครอง',
                description: (
                  <>
                    คุณต้องการลบ <strong>{parent.displayName}</strong> ใช่หรือไม่?
                    <br /><br />
                    <span className="text-red-500">
                      หมายเหตุ: ต้องลบข้อมูลนักเรียนทั้งหมดก่อนจึงจะลบผู้ปกครองได้
                    </span>
                  </>
                ),
                confirmText: 'ลบผู้ปกครอง',
              }}
              onClick={() => handleDeleteParent(parent)}
            />
          )}
        </RowActions>
      ),
    },
  ];

  // Expandable panel: children of the parent
  const renderStudents = (parent: ParentWithInfo) => (
    <div className="bg-orange-50/70 dark:bg-orange-950/20 border-l-4 border-l-primary/60 rounded-md px-4 py-4 md:pl-12">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h4 className="font-medium text-gray-700 flex items-center gap-1.5">
          <CornerDownRight className="h-4 w-4 text-gray-400" />
          ลูกของ {parent.displayName} ({parent.students.length} คน)
        </h4>
        <Link href={`/parents/${parent.id}/students/new?returnTo=/parents`}>
          <Button size="sm" variant="outline">
            <Plus className="h-4 w-4 mr-2" />
            เพิ่มนักเรียน
          </Button>
        </Link>
      </div>
      <div className="space-y-2">
        {parent.students.map((student) => (
          <div key={student.id} className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 p-3 bg-white dark:bg-card rounded-lg border">
            {/* ซ้าย: ข้อมูลนักเรียน (ความกว้างคงที่บนจอใหญ่) */}
            <div className="sm:w-80 sm:shrink-0">
              <p className="font-medium">{student.name}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-gray-600">
                <span>{student.nickname || '-'}</span>
                <Badge
                  className={student.gender === 'M'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-pink-100 text-pink-700'
                  }
                >
                  {student.gender === 'M' ? 'ชาย' : 'หญิง'}
                </Badge>
                <span className="flex items-center gap-1">
                  <Cake className="h-3 w-3" />
                  {calculateAge(student.birthdate)} ปี
                </span>
                {student.schoolName && (
                  <span className="flex items-center gap-1">
                    <School className="h-3 w-3" />
                    {student.schoolName}
                  </span>
                )}
              </div>
            </div>

            {/* กลาง: สถานะ + สาขา + ชื่อคลาส — ใช้พื้นที่ที่เหลือทั้งหมด ตัดบรรทัดได้ */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {student.enrollmentStatus === 'active' ? (
                  <Badge className="bg-green-100 text-green-700">
                    <GraduationCap className="h-3 w-3 mr-1" />
                    กำลังเรียน
                  </Badge>
                ) : student.enrollmentStatus === 'completed' ? (
                  <Badge className="bg-orange-100 text-orange-700">
                    จบคอร์สแล้ว
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    ยังไม่ลงคอร์ส
                  </Badge>
                )}
                {loadingBranches ? (
                  <InlineLoading />
                ) : (() => {
                  const studentBranches = new Set<string>();
                  student.enrollments?.forEach(enrollment => {
                    studentBranches.add(enrollment.branchId);
                  });

                  return studentBranches.size > 0 ? (
                    Array.from(studentBranches).map(branchId => (
                      <BranchBadge key={branchId} branchId={branchId} />
                    ))
                  ) : null;
                })()}
                {!student.isActive && (
                  <Badge variant="destructive">ไม่ใช้งาน</Badge>
                )}
              </div>
              {student.enrollmentStatus === 'active' &&
                student.enrollments && student.enrollments.length > 0 && !loadingClasses && (
                <div className="text-gray-600 mt-1 break-words">
                  {student.enrollments
                    .filter(e => e.status === 'active')
                    .map(e => getClassInfo(e.classId)?.name || e.classId)
                    .join(', ')}
                </div>
              )}
            </div>

            {/* ขวา: ปุ่มแก้ไข/ลบ */}
            <RowActions className="shrink-0">
              <RowAction kind="edit" href={`/parents/${parent.id}/students/${student.id}/edit`} />
              {isSuperAdmin && (
                <RowAction
                  kind="delete"
                  disabled={deletingStudentId === student.id}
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
                  onClick={() => handleDeleteStudent(parent.id, student)}
                />
              )}
            </RowActions>
          </div>
        ))}
      </div>
    </div>
  );

  // ============================================
  // 🎨 Loading States (Progressive)
  // ============================================
  
  // Phase 1: Parents Loading
  if (loadingParents && !isPhone) {
    return <SectionLoading />;
  }

  return (
    <div>
      <PageHeader
        title="ผู้ปกครอง"
        icon={Globe}
        className="hidden lg:flex"
        description={
          <>
            ข้อมูลผู้ปกครองและนักเรียนทั้งหมด
            {(loadingBranches || loadingClasses) && (
              <span className="text-orange-500 ml-2">(กำลังโหลดข้อมูลเพิ่มเติม...)</span>
            )}
          </>
        }
        action={
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="outline" asChild>
                <Link href="/parents/test"><FlaskConical className="h-4 w-4" />ทดลองกรอกฟอร์ม</Link>
              </Button>
              <Button variant="outline" onClick={scanFriendship} disabled={scanning}>
                {scanning ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> กำลังตรวจสอบ...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2" /> ตรวจสอบสถานะ LINE
                  </>
                )}
              </Button>
              <Link href="/parents/new">
                <ActionButton action="create" className="bg-red-500 hover:bg-red-600">
                  <Plus className="h-4 w-4 mr-2" />
                  เพิ่มผู้ปกครองใหม่
                </ActionButton>
              </Link>
            </div>
          </PermissionGuard>
        }
      />

      {isPhone ? (
        <>
          <ParentPhoneView
            parents={filteredParents}
            loading={loadingParents || loadingClasses}
            search={searchTerm}
            onSearch={setSearchTerm}
            chips={[
              { value: 'all', label: 'ทั้งหมด', count: stats.totalParents },
              { value: 'active', label: 'มีลูกกำลังเรียน', count: stats.activeEnrollment },
              { value: 'completed', label: 'จบคอร์สแล้ว', count: stats.completedEnrollment },
              { value: 'never', label: 'ยังไม่ลงคอร์ส', count: stats.neverEnrolled },
              { value: 'line_not_friend', label: 'ยังไม่แอด LINE OA', count: stats.notFriend },
              { value: 'line_connected', label: 'ผูก LINE แล้ว', count: stats.withLineId },
              ...(testParents.length ? [{ value: 'test', label: 'ข้อมูลทดสอบ', count: testParents.length }] : []),
            ]}
            activeChip={filterStatus}
            onChip={setFilterStatus}
            branch={filterBranch}
            branchOptions={[{ value: 'all', label: 'ทุกสาขา' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
            onBranch={setFilterBranch}
            emptyText={searchTerm ? 'ไม่พบข้อมูลที่ค้นหา' : 'ไม่มีผู้ปกครองในกลุ่มนี้'}
            canManage={isSuperAdmin || adminUser?.role === 'branch_admin'}
            deletingId={deletingParentId}
            onDelete={isSuperAdmin ? handleDeleteParent : undefined}
            onScanLine={scanFriendship}
            scanning={scanning}
          />
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <AppFab href="/parents/new" icon={Plus} label="เพิ่มผู้ปกครอง" />
          </PermissionGuard>
        </>
      ) : (
      <>
      {/* Summary Cards — คลิกเพื่อกรอง (กดใบเดิมซ้ำ = ล้างตัวกรอง).
          ใบที่ไม่มี filter (นักเรียนทั้งหมด) เป็นตัวเลขอย่างเดียว กดไม่ได้ */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-6">
        {[
          { label: filterBranch !== 'all' ? 'ผู้ปกครองในสาขา' : 'ผู้ปกครองทั้งหมด', value: stats.totalParents, Icon: Users, bg: 'bg-gradient-to-br from-gray-700 to-gray-900', filter: 'all' },
          { label: 'นักเรียนทั้งหมด', value: stats.totalStudents, Icon: GraduationCap, bg: 'bg-gradient-to-br from-blue-500 to-blue-600', filter: null },
          { label: 'เชื่อมต่อ LINE', value: stats.withLineId, Icon: Globe, bg: 'bg-gradient-to-br from-emerald-500 to-green-600', filter: 'line_connected' },
          { label: 'ยังไม่แอด LINE OA', value: stats.notFriend, Icon: BellOff, bg: 'bg-gradient-to-br from-red-500 to-red-600', filter: 'line_not_friend' },
          { label: 'มีลูกกำลังเรียน', value: stats.activeEnrollment, Icon: GraduationCap, bg: 'bg-gradient-to-br from-teal-500 to-teal-600', filter: 'active' },
          { label: 'ยังไม่ลงคอร์ส', value: stats.neverEnrolled, Icon: User, bg: 'bg-gradient-to-br from-slate-400 to-slate-500', filter: 'never' },
        ].map((stat) => {
          const active = !!stat.filter && filterStatus === stat.filter;
          return (
            <button
              key={stat.label}
              type="button"
              disabled={!stat.filter}
              onClick={() => stat.filter && setFilterStatus(active && stat.filter !== 'all' ? 'all' : stat.filter)}
              aria-pressed={active}
              className={cn(
                'rounded-xl p-4 text-white shadow-sm text-left transition',
                stat.bg,
                stat.filter ? 'cursor-pointer hover:brightness-110' : 'cursor-default',
                active && 'ring-4 ring-gray-900/25 dark:ring-white/40'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-white/90 leading-tight">{stat.label}</span>
                <stat.Icon className="h-4 w-4 text-white/80 shrink-0" />
              </div>
              <div className="text-2xl font-bold mt-2">{stat.value}</div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
        <SearchInput
          placeholder="ค้นหาชื่อผู้ปกครอง, นักเรียน, เบอร์โทร, อีเมล..."
          value={searchTerm}
          onChange={setSearchTerm}
        />

        <FormSelect
          value={filterBranch}
          onValueChange={setFilterBranch}
          className="h-11"
          placeholder="ทุกสาขา"
          searchPlaceholder="ค้นหาสาขา..."
          options={[
            { value: 'all', label: 'ทุกสาขา' },
            ...branches.map((b) => ({ value: b.id, label: `${b.name} (เรียน+สนใจ)` })),
          ]}
        />

        <FormSelect
          value={filterStatus}
          onValueChange={setFilterStatus}
          className="h-11"
          placeholder="สถานะเรียนทั้งหมด"
          options={[
            { value: 'all', label: 'สถานะเรียนทั้งหมด' },
            { value: 'active', label: 'มีลูกกำลังเรียน' },
            { value: 'completed', label: 'จบคอร์สแล้ว' },
            { value: 'never', label: 'ยังไม่ลงคอร์ส' },
            { value: 'line_connected', label: 'เชื่อมต่อ LINE แล้ว' },
            { value: 'line_not_friend', label: 'ยังไม่แอด LINE OA' },
            ...(testParents.length ? [{ value: 'test', label: `ข้อมูลทดสอบ (${testParents.length})` }] : []),
          ]}
        />
      </div>

      {/* Parents Table */}
      <Section
        title={
          <>
            รายชื่อผู้ปกครอง ({filteredParents.length} คน)
            {filterBranch !== 'all' && !loadingBranches && (
              <span className="text-blue-600 text-base ml-2">
                • กรองสาขา: {getBranchName(filterBranch)} (เรียน+สนใจ)
              </span>
            )}
          </>
        }
      >
        <DataTable<ParentWithInfo>
          storageKey="parents-list-v2"
          fitWidth
          columns={columns}
          data={filteredParents}
          getRowId={(parent) => parent.id}
          onRowClick={(parent) => toggleRow(parent.id)}
          renderExpanded={renderStudents}
          isExpandable={(parent) => (parent.students?.length ?? 0) > 0}
          expandedIds={expandedRows}
          onToggleExpand={toggleRow}
          pageSize={20}
          pageSizeOptions={[10, 20, 50, 100]}
          emptyIcon={Users}
          emptyMessage={searchTerm ? 'ไม่พบข้อมูลที่ค้นหา' :
            filterBranch !== 'all' ? 'ไม่มีผู้ปกครองในสาขานี้' : 'ยังไม่มีผู้ปกครอง'}
          emptyDescription={searchTerm ? 'ลองค้นหาด้วยคำค้นอื่น' :
            filterBranch !== 'all' ? 'ไม่มีผู้ปกครองที่เรียนหรือสนใจสาขานี้' : 'เริ่มต้นด้วยการเพิ่มผู้ปกครองคนแรก'}
          emptyAction={!searchTerm && filterBranch === 'all' ? (
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              <Link href="/parents/new">
                <ActionButton action="create" className="bg-red-500 hover:bg-red-600">
                  <Plus className="h-4 w-4 mr-2" />
                  เพิ่มผู้ปกครองใหม่
                </ActionButton>
              </Link>
            </PermissionGuard>
          ) : undefined}
        />
      </Section>

      </>
      )}

      <ParentViewDialog
        parentId={viewParentId}
        open={!!viewParentId}
        onOpenChange={(o) => { if (!o) setViewParentId(null); }}
      />
    </div>
  );
}
