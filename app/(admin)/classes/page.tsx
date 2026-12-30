'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Class } from '@/types/models';
import { getClasses, deleteClass, batchUpdateClassStatuses } from '@/lib/services/classes';
import { getClassLookupData } from '@/lib/services/lookup';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import {
  Plus,
  Calendar,
  RefreshCw,
  CheckCircle,
  XCircle
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge } from "@/components/ui/badge";
import { TeacherBadge } from "@/components/ui/teacher-badge";
import { formatDate, formatCurrency, getDayName } from '@/lib/utils';
import { RowActions, RowAction } from '@/components/ui/row-actions';
import { SearchInput } from '@/components/ui/search-input';
import { FormSelect } from '@/components/ui/form-select';
import { StatusFilterTabs } from '@/components/ui/status-filter-tabs';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { SectionLoading, InlineLoading } from '@/components/ui/loading';
import { useBranch } from '@/contexts/BranchContext';
import { usePageRefresh } from '@/hooks/usePageRefresh';
import { ActionButton } from '@/components/ui/action-button';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { useAuth } from '@/hooks/useAuth';
import { Tooltip } from '@/components/ui/tooltip';
import { BranchBadge } from '@/components/ui/branch-badge';
import { AppFab } from '@/components/layout/app-fab';
import { ClassPhoneView, type ClassChip, type ClassFilters } from '@/components/classes/class-phone-view';
import { useIsAppShell } from '@/hooks/useMediaQuery';

const statusColors = {
  'draft': 'bg-gray-100 text-gray-700',
  'published': 'bg-blue-100 text-blue-700',
  'started': 'bg-green-100 text-green-700',
  'completed': 'bg-gray-100 text-gray-700',
  'cancelled': 'bg-red-100 text-red-700',
};

const statusLabels = {
  'draft': 'ร่าง',
  'published': 'เปิดรับสมัคร',
  'started': 'กำลังเรียน',
  'completed': 'จบแล้ว',
  'cancelled': 'ยกเลิก',
};

const isRunning = (cls: Class) => cls.status === 'published' || cls.status === 'started';
const isNotFull = (cls: Class) => cls.enrolledCount < cls.maxStudents;
// เปิดรับสมัคร + วันเริ่มเรียนภายใน 30 วันข้างหน้า (และยังไม่เริ่ม)
const isOpeningSoon = (cls: Class) => {
  if (cls.status !== 'published') return false;
  const start = new Date(cls.startDate).getTime();
  const now = Date.now();
  return start >= now && start <= now + 30 * 24 * 60 * 60 * 1000;
};

export default function ClassesPage() {
  const isPhone = useIsAppShell();
  const { selectedBranchId, isAllBranches } = useBranch();
  const { isSuperAdmin } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  usePageRefresh(); // all React Query
  
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updateResult, setUpdateResult] = useState<{
    updated: number;
    errors: string[];
  } | null>(null);
  
  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('active');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedTeacher, setSelectedTeacher] = useState<string>('all');
  // extra: 'all' | 'notFull' (ยังไม่เต็ม) | 'openingSoon' (ใกล้เปิด)
  const [selectedAvailability, setSelectedAvailability] = useState<string>('all');

  // ============================================
  // 🎯 Query 1: Classes (Load First)
  // ============================================
  const { data: classes = [], isLoading: loadingClasses } = useQuery({
    queryKey: ['classes', selectedBranchId],
    queryFn: () => getClasses(selectedBranchId),
    staleTime: Infinity,
  });

  // ============================================
  // 🎯 Query 2: Lookup Data (single RPC replaces 3 queries)
  // ============================================
  const { data: lookupData, isLoading: loadingLookup } = useQuery({
    queryKey: ['classLookupData', selectedBranchId],
    queryFn: () => getClassLookupData(selectedBranchId),
    staleTime: 5 * 60 * 1000, // 5 min — so teacher avatar/name changes show up without a hard reload
  });

  const branches = lookupData?.branches || [];
  const subjects = lookupData?.subjects || [];
  const teachers = lookupData?.teachers || [];
  const rooms = lookupData?.rooms || [];
  const classStats = lookupData?.classStats || {};

  // Create lookup maps for better performance
  const branchesMap = useMemo(() => 
    new Map(branches.map(b => [b.id, b])), 
    [branches]
  );
  
  const subjectsMap = useMemo(() => 
    new Map(subjects.map(s => [s.id, s])), 
    [subjects]
  );
  
  const teachersMap = useMemo(() => 
    new Map(teachers.map(t => [t.id, t])), 
    [teachers]
  );

  // Helper functions using maps
  const getBranchName = (branchId: string) => branchesMap.get(branchId)?.name || 'Unknown';
  const getSubjectName = (subjectId: string) => subjectsMap.get(subjectId)?.name || 'Unknown';
  const getSubjectColor = (subjectId: string) => subjectsMap.get(subjectId)?.color || '#gray';
  const getTeacher = (teacherId: string) => teachersMap.get(teacherId);
  const getTeacherName = (teacherId: string) => {
    const teacher = teachersMap.get(teacherId);
    return teacher?.nickname || teacher?.name || 'Unknown';
  };

  // Filter classes with memoization
  const filteredClasses = useMemo(() => {
    return classes.filter(cls => {
      // Branch safety filter: never show a class from another branch when a
      // specific branch is selected (guards against the query returning
      // cross-branch rows, e.g. before the branch id has hydrated).
      if (selectedBranchId && cls.branchId !== selectedBranchId) return false;

      // Search filter
      if (searchTerm) {
        const search = searchTerm.toLowerCase();
        const matchesSearch =
          cls.name.toLowerCase().includes(search) ||
          cls.code.toLowerCase().includes(search);

        if (!matchesSearch) return false;
      }

      // Status filter
      if (selectedStatus === 'active') {
        if (!isRunning(cls)) return false;
      } else if (selectedStatus !== 'all' && cls.status !== selectedStatus) return false;
      if (selectedSubject !== 'all' && cls.subjectId !== selectedSubject) return false;
      if (selectedTeacher !== 'all' && cls.teacherId !== selectedTeacher) return false;

      // Availability filter
      if (selectedAvailability === 'notFull') {
        if (!isNotFull(cls)) return false;
      } else if (selectedAvailability === 'openingSoon') {
        if (!isOpeningSoon(cls)) return false;
      }
      return true;
    });
  }, [classes, selectedBranchId, searchTerm, selectedStatus, selectedSubject, selectedTeacher, selectedAvailability]);

  // Classes scoped to the selected branch — basis for stats so the status-tab
  // counts match the rows actually shown (not inflated by other branches).
  const branchClasses = useMemo(
    () => (selectedBranchId ? classes.filter(c => c.branchId === selectedBranchId) : classes),
    [classes, selectedBranchId]
  );

  // Calculate statistics with memoization
  const stats = useMemo(() => ({
    total: branchClasses.length,
    draft: branchClasses.filter(c => c.status === 'draft').length,
    published: branchClasses.filter(c => c.status === 'published').length,
    started: branchClasses.filter(c => c.status === 'started').length,
    completed: branchClasses.filter(c => c.status === 'completed').length,
    cancelled: branchClasses.filter(c => c.status === 'cancelled').length,
    notFull: branchClasses.filter(c => isRunning(c) && isNotFull(c)).length,
    openingSoon: branchClasses.filter(isOpeningSoon).length,
    totalSeats: branchClasses.reduce((sum, c) => sum + c.maxStudents, 0),
    enrolledSeats: branchClasses.reduce((sum, c) => sum + c.enrolledCount, 0),
  }), [branchClasses]);

  // Get unique subjects used in current classes (for subject chips)
  const usedSubjects = useMemo(() => {
    const subjectIds = [...new Set(classes.map(c => c.subjectId))];
    return subjectIds
      .map(id => subjects.find(s => s.id === id))
      .filter(Boolean) as typeof subjects;
  }, [classes, subjects]);

  // Get unique teachers used in current classes (for teacher filter), sorted by name
  const usedTeachers = useMemo(() => {
    const teacherIds = [...new Set(classes.map(c => c.teacherId).filter(Boolean))];
    return teacherIds
      .map(id => teachersMap.get(id))
      .filter(Boolean)
      .sort((a, b) => (a!.nickname || a!.name).localeCompare(b!.nickname || b!.name, 'th')) as NonNullable<ReturnType<typeof teachersMap.get>>[];
  }, [classes, teachersMap]);

  const handleDeleteClass = async (classId: string, className: string) => {
    setDeletingId(classId);
    try {
      await deleteClass(classId);
      toast.success(`ลบคลาส ${className} เรียบร้อยแล้ว`);
      queryClient.invalidateQueries({ queryKey: ['classes', selectedBranchId] });
    } catch (error: any) {
      console.error('Error deleting class:', error);
      if (error.message === 'Cannot delete class with enrolled students') {
        toast.error('ไม่สามารถลบคลาสที่มีนักเรียนลงทะเบียนแล้ว');
      } else {
        toast.error('ไม่สามารถลบคลาสได้');
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleUpdateClassStatuses = async () => {
    setUpdatingStatus(true);
    setUpdateResult(null);
    
    try {
      const result = await batchUpdateClassStatuses();
      setUpdateResult(result);
      
      if (result.updated > 0) {
        toast.success(`อัปเดตสถานะคลาสสำเร็จ ${result.updated} คลาส`);
        queryClient.invalidateQueries({ queryKey: ['classes', selectedBranchId] });
      } else {
        toast.info('ไม่มีคลาสที่ต้องอัปเดตสถานะ');
      }
      
      if (result.errors.length > 0) {
        toast.error(`พบข้อผิดพลาด ${result.errors.length} รายการ`);
      }
    } catch (error) {
      console.error('Error updating class statuses:', error);
      toast.error('เกิดข้อผิดพลาดในการอัปเดตสถานะ');
    } finally {
      setUpdatingStatus(false);
    }
  };

  // ============================================
  // 🎯 Table columns (central DataTable — sorts + pages on the client)
  // ============================================
  const seatInfo = (cls: Class) => {
    // Seat fill: green < 80%, amber 80–99%, red full
    const ratio = cls.maxStudents > 0 ? cls.enrolledCount / cls.maxStudents : 0;
    const full = cls.enrolledCount >= cls.maxStudents;
    return {
      ratio,
      full,
      color: full ? 'bg-red-500' : ratio >= 0.8 ? 'bg-amber-500' : 'bg-green-500',
      text: full ? 'text-red-600' : ratio >= 0.8 ? 'text-amber-600' : 'text-gray-900',
    };
  };

  const columns: DataTableColumn<Class>[] = [
    {
      key: 'subject',
      label: 'คลาส',
      alwaysVisible: true,
      defaultWidth: 220,
      sortValue: (cls) => getSubjectName(cls.subjectId),
      render: (cls) => (
        <div className="flex items-center gap-2">
          <div
            className="w-3 h-3 rounded-full flex-shrink-0"
            style={{ backgroundColor: getSubjectColor(cls.subjectId) }}
          />
          <div className="min-w-0">
            <Tooltip label={cls.name}><div className="font-medium truncate">{cls.name}</div></Tooltip>
            <Tooltip label={cls.code}><div className="text-sm text-gray-500 truncate">{cls.code}</div></Tooltip>
          </div>
        </div>
      ),
    },
    ...(isAllBranches ? [{
      key: 'branch',
      label: 'สาขา',
      defaultWidth: 80,
      sortValue: (cls: Class) => getBranchName(cls.branchId),
      render: (cls: Class) => (loadingLookup ? <InlineLoading /> : <BranchBadge branchId={cls.branchId} name={getBranchName(cls.branchId)} size="sm" />),
    }] : []),
    {
      key: 'teacher',
      label: 'ครูผู้สอน',
      defaultWidth: 130,
      sortValue: (cls) => getTeacherName(cls.teacherId),
      render: (cls) => (loadingLookup ? (
        <InlineLoading />
      ) : (
        <TeacherBadge name={getTeacherName(cls.teacherId)} imageUrl={getTeacher(cls.teacherId)?.profileImage} size="md" />
      )),
    },
    {
      key: 'schedule',
      label: 'วัน/เวลา',
      defaultWidth: 110,
      sortable: false,
      render: (cls) => (
        <>
          <div className="leading-tight">{cls.daysOfWeek.map(d => getDayName(d)).join(', ')}</div>
          <div className="text-sm text-gray-500">{cls.startTime?.substring(0, 5)}-{cls.endTime?.substring(0, 5)}</div>
        </>
      ),
    },
    {
      key: 'seats',
      label: 'ที่นั่ง',
      defaultWidth: 120,
      sortValue: (cls) => (cls.maxStudents > 0 ? cls.enrolledCount / cls.maxStudents : 0),
      render: (cls) => {
        const seat = seatInfo(cls);
        return (
          <>
            <div className="flex items-center justify-between text-sm mb-1">
              <span className={`font-medium ${seat.text}`}>{cls.enrolledCount}/{cls.maxStudents}</span>
              {seat.full ? (
                <span className="text-red-600 font-medium">เต็ม</span>
              ) : (
                <span className="text-gray-400">ว่าง {cls.maxStudents - cls.enrolledCount}</span>
              )}
            </div>
            <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${seat.color}`}
                style={{ width: `${Math.min(100, Math.round(seat.ratio * 100))}%` }}
              />
            </div>
          </>
        );
      },
    },
    {
      key: 'progress',
      label: 'ความคืบหน้า',
      defaultWidth: 140,
      sortValue: (cls) => (cls.totalSessions > 0 ? (classStats[cls.id] || 0) / cls.totalSessions : 0),
      render: (cls) => {
        // Progress: completed sessions / total
        const done = classStats[cls.id] || 0;
        const total = cls.totalSessions || 0;
        const progressPct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
        return (
          <>
            <div className="flex items-center justify-between text-sm mb-1">
              <span className="text-gray-700">
                {done > 0 ? <span className="text-blue-600 font-medium">{done}/{total}</span> : <span>{total}</span>} ครั้ง
              </span>
              <span className="text-gray-400">{formatDate(cls.endDate, 'short')}</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full rounded-full bg-blue-500" style={{ width: `${progressPct}%` }} />
            </div>
          </>
        );
      },
    },
    {
      key: 'price',
      label: 'ราคา',
      align: 'right',
      defaultWidth: 90,
      cellClassName: 'font-medium text-green-600',
      sortValue: (cls) => cls.pricing.totalPrice,
      render: (cls) => formatCurrency(cls.pricing.totalPrice),
    },
    {
      key: 'status',
      label: 'สถานะ',
      align: 'center',
      defaultWidth: 100,
      sortable: false,
      render: (cls) => (
        <Badge
          className={`${statusColors[cls.status as keyof typeof statusColors] || 'bg-gray-100 text-gray-700'}`}
          variant={!cls.status ? 'destructive' : 'default'}
        >
          {statusLabels[cls.status as keyof typeof statusLabels] || 'ไม่ระบุ'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'จัดการ',
      align: 'right',
      defaultWidth: 136,
      sortable: false,
      alwaysVisible: true,
      stopPropagation: true,
      render: (cls) => {
        const isDeletable = cls.enrolledCount <= 0 || cls.status === 'cancelled';
        return (
          <RowActions>
            <RowAction kind="view" href={`/classes/${cls.id}`} />
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              <RowAction kind="edit" href={`/classes/${cls.id}/edit`} />
            </PermissionGuard>
            {isDeletable && (
              <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
                <RowAction
                  kind="delete"
                  label="ลบคลาส"
                  disabled={deletingId === cls.id}
                  confirm={{
                    title: 'ยืนยันการลบคลาส',
                    description: `คุณแน่ใจหรือไม่ที่จะลบคลาส "${cls.name}"? การกระทำนี้ไม่สามารถยกเลิกได้`,
                  }}
                  onClick={() => handleDeleteClass(cls.id, cls.name)}
                />
              </PermissionGuard>
            )}
          </RowActions>
        );
      },
    },
  ];

  // ============================================
  // 🎨 Loading States (Progressive)
  // ============================================
  
  // Phase 1: Classes Loading (Show skeleton)
  if (loadingClasses && !isPhone) {
    return <SectionLoading />;
  }

  const subjectOptions = [
    { value: 'all', label: 'ทุกวิชา' },
    ...usedSubjects.map((s) => ({ value: s.id, label: s.name, color: s.color })),
  ];
  const teacherOptions = [
    { value: 'all', label: 'ครูทั้งหมด' },
    ...usedTeachers.map((t) => ({ value: t.id, label: t.nickname || t.name })),
  ];
  const availabilityOptions = [
    { value: 'all', label: 'ทุกคลาส' },
    { value: 'notFull', label: 'คลาสที่ยังไม่เต็ม' },
    { value: 'openingSoon', label: 'คลาสที่ใกล้เปิด (ภายใน 30 วัน)' },
  ];

  // Phone chips: every status tab + the two availability presets over running classes
  const phoneChips: ClassChip[] = [
    { status: 'active', availability: 'all', label: 'กำลังดำเนินการ', count: stats.published + stats.started, always: true },
    { status: 'started', availability: 'all', label: 'กำลังเรียน', count: stats.started },
    { status: 'published', availability: 'all', label: 'เปิดรับสมัคร', count: stats.published },
    { status: 'active', availability: 'notFull', label: 'ยังไม่เต็ม', count: stats.notFull },
    { status: 'active', availability: 'openingSoon', label: 'ใกล้เปิด', count: stats.openingSoon },
    { status: 'completed', availability: 'all', label: 'จบแล้ว', count: stats.completed },
    { status: 'draft', availability: 'all', label: 'ร่าง', count: stats.draft },
    { status: 'cancelled', availability: 'all', label: 'ยกเลิก', count: stats.cancelled },
    { status: 'all', availability: 'all', label: 'ทั้งหมด', count: stats.total, always: true },
  ];
  const changeFilters = (patch: Partial<ClassFilters>) => {
    if (patch.search !== undefined) setSearchTerm(patch.search);
    if (patch.status !== undefined) setSelectedStatus(patch.status);
    if (patch.subject !== undefined) setSelectedSubject(patch.subject);
    if (patch.teacher !== undefined) setSelectedTeacher(patch.teacher);
    if (patch.availability !== undefined) setSelectedAvailability(patch.availability);
  };

  return (
    <div>
      {/* Phone: title + branch are in the app top bar (menu item `phoneTitle`) */}
      <PageHeader
        title="คลาสเรียน"
        className="mb-6 hidden lg:flex"
        badge={!isAllBranches && (
          <span className="text-red-600 text-base sm:text-lg">(เฉพาะสาขาที่เลือก)</span>
        )}
        description={
          <span className="text-sm">
            จัดการตารางเรียนและคลาสทั้งหมด
            {(loadingLookup || loadingLookup || loadingLookup) && (
              <span className="text-orange-500 ml-2">(กำลังโหลดข้อมูลเพิ่มเติม...)</span>
            )}
          </span>
        }
        action={
          <>
            {isSuperAdmin() && (
              <Tooltip label="อัปเดตสถานะคลาส"><Button
                variant="outline"
                size="icon"
                onClick={handleUpdateClassStatuses}
                disabled={updatingStatus}
                className="h-9 w-9"
              >
                <RefreshCw className={`h-4 w-4 ${updatingStatus ? 'animate-spin' : ''}`} />
              </Button></Tooltip>
            )}
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              <Link href="/classes/new">
                <ActionButton action="create" size="sm" className="bg-red-500 hover:bg-red-600">
                  <Plus className="h-4 w-4 mr-2" />
                  สร้างคลาสใหม่
                </ActionButton>
              </Link>
            </PermissionGuard>
          </>
        }
      />

      {/* Show update result */}
      {updateResult && (
        <Card className="mb-6 border-blue-200 bg-blue-50">
          <CardContent className="pt-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-green-600" />
                <span className="font-medium">อัปเดตสถานะสำเร็จ: {updateResult.updated} คลาส</span>
              </div>
              {updateResult.errors.length > 0 && (
                <div className="flex items-start gap-2">
                  <XCircle className="h-5 w-5 text-red-600 mt-0.5" />
                  <div>
                    <span className="font-medium text-red-600">พบข้อผิดพลาด: {updateResult.errors.length} รายการ</span>
                    <ul className="text-sm text-red-600 mt-1">
                      {updateResult.errors.map((error, index) => (
                        <li key={index}>{error}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {isPhone ? (
        <>
          <ClassPhoneView
            classes={filteredClasses}
            loading={loadingClasses}
            loadingInfo={loadingLookup}
            info={(cls) => ({
              subject: subjectsMap.get(cls.subjectId),
              teacher: getTeacher(cls.teacherId)?.nickname || getTeacher(cls.teacherId)?.name,
              room: rooms.find(r => r.id === cls.roomId)?.name,
              branch: branchesMap.get(cls.branchId)?.name,
              done: classStats[cls.id] || 0,
            })}
            showBranch={isAllBranches}
            chips={phoneChips}
            filters={{ search: searchTerm, status: selectedStatus, subject: selectedSubject, teacher: selectedTeacher, availability: selectedAvailability }}
            onFilters={changeFilters}
            subjectOptions={subjectOptions}
            teacherOptions={teacherOptions}
            availabilityOptions={availabilityOptions}
            emptyText={classes.length === 0 ? 'ยังไม่มีคลาสเรียน' : 'ไม่พบคลาสที่ตรงกับเงื่อนไข'}
            deletingId={deletingId}
            onDelete={handleDeleteClass}
            onUpdateStatuses={isSuperAdmin() ? handleUpdateClassStatuses : undefined}
            updatingStatuses={updatingStatus}
          />
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <AppFab href="/classes/new" icon={Plus} label="สร้างคลาส" />
          </PermissionGuard>
        </>
      ) : (
      <>
      {/* Status Filter Cards */}
      <StatusFilterTabs
        value={selectedStatus}
        onChange={setSelectedStatus}
        className="mb-6"
        tabs={[
          { value: 'active', label: 'กำลังดำเนินการ', count: stats.published + stats.started, activeBg: 'bg-gray-900', inactiveBg: 'bg-gray-100', inactiveLabel: 'text-gray-600', inactiveCount: 'text-gray-800', always: true },
          { value: 'started', label: 'กำลังเรียน', count: stats.started, activeBg: 'bg-green-600', inactiveBg: 'bg-green-50', inactiveLabel: 'text-green-600', inactiveCount: 'text-green-700' },
          { value: 'published', label: 'เปิดรับสมัคร', count: stats.published, activeBg: 'bg-blue-600', inactiveBg: 'bg-blue-50', inactiveLabel: 'text-blue-600', inactiveCount: 'text-blue-700' },
          { value: 'completed', label: 'จบแล้ว', count: stats.completed, activeBg: 'bg-gray-600', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-500', inactiveCount: 'text-gray-700' },
          { value: 'draft', label: 'ร่าง', count: stats.draft, activeBg: 'bg-gray-500', inactiveBg: 'bg-gray-50', inactiveLabel: 'text-gray-500', inactiveCount: 'text-gray-700' },
          { value: 'cancelled', label: 'ยกเลิก', count: stats.cancelled, activeBg: 'bg-red-500', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-600', inactiveCount: 'text-red-700' },
          { value: 'all', label: 'ทั้งหมด', count: stats.total, activeBg: 'bg-indigo-500', inactiveBg: 'bg-indigo-50', inactiveLabel: 'text-indigo-600', inactiveCount: 'text-indigo-700', always: true, separatorBefore: true },
        ]}
      />

      {/* Filters — all on one row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <SearchInput
          placeholder="ค้นหาชื่อคลาส, รหัสคลาส..."
          value={searchTerm}
          onChange={setSearchTerm}
        />

        <FormSelect
          value={selectedSubject}
          onValueChange={setSelectedSubject}
          className="h-11"
          placeholder="ทุกวิชา"
          searchPlaceholder="ค้นหาวิชา..."
          options={subjectOptions}
        />

        <FormSelect
          value={selectedTeacher}
          onValueChange={setSelectedTeacher}
          className="h-11"
          placeholder="ครูทั้งหมด"
          searchPlaceholder="ค้นหาครู..."
          options={teacherOptions}
        />

        <FormSelect
          value={selectedAvailability}
          onValueChange={setSelectedAvailability}
          className="h-11"
          placeholder="ทุกคลาส"
          options={availabilityOptions}
        />
      </div>

      {/* Classes Table */}
      <DataTable
        storageKey={isAllBranches ? "classes-list-all" : "classes-list"}
        columns={columns}
        data={filteredClasses}
        getRowId={(cls) => cls.id}
        onRowClick={(cls) => router.push(`/classes/${cls.id}`)}
        pageSize={20}
        pageSizeOptions={[10, 20, 50, 100]}
        emptyIcon={Calendar}
        emptyMessage={classes.length === 0 ? 'ยังไม่มีคลาสเรียน' : 'ไม่พบคลาสที่ตรงกับเงื่อนไข'}
        emptyDescription={classes.length === 0 ? 'เริ่มต้นด้วยการสร้างคลาสแรก' : 'ลองปรับเงื่อนไขการค้นหาใหม่'}
        emptyAction={classes.length === 0 ? (
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <Link href="/classes/new">
              <ActionButton action="create" className="bg-red-500 hover:bg-red-600">
                <Plus className="h-4 w-4 mr-2" />
                สร้างคลาสใหม่
              </ActionButton>
            </Link>
          </PermissionGuard>
        ) : undefined}
      />
      </>
      )}
    </div>
  );
}
