'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { TeacherBadge } from '@/components/ui/teacher-badge';
import { TeacherSelect } from '@/components/ui/teacher-select';
import SubjectSearchSelect from '@/components/ui/subject-search-select';
import { SearchInput } from '@/components/ui/search-input';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Button } from '@/components/ui/button';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { StickyBar } from '@/components/ui/sticky-bar';
import { Section } from '@/components/ui/section';
import { EmptyState } from '@/components/ui/empty-state';
import { Pill, type PillTone } from '@/components/ui/pill';
import { SubjectBadge } from '@/components/ui/subject-badge';
import { useAuth } from '@/hooks/useAuth';
import { useBranch } from '@/contexts/BranchContext';
import { getClasses, getClassSchedules } from '@/lib/services/classes';
import { getActiveSubjects } from '@/lib/services/subjects';
import { getActiveTeachers } from '@/lib/services/teachers';
import { getActiveBranches } from '@/lib/services/branches';
import { getRoomsByBranch } from '@/lib/services/rooms';
// Removed: getEnrollmentsByClass - use cls.enrolledCount instead to reduce egress
import { Class, ClassSchedule, Subject, Teacher, Branch, Room } from '@/types/models';
import { formatTime, getDayName } from '@/lib/utils';
import { format } from 'date-fns';
import { th } from 'date-fns/locale';
import {
  Calendar as CalendarIcon,
  MapPin,
  CheckCircle,
  XCircle,
  AlertCircle,
  ClipboardCheck,
  Building2
} from 'lucide-react';
import { RowActions, RowAction } from '@/components/ui/row-actions';
import { SectionLoading } from '@/components/ui/loading';
import { AttendanceDialog } from '@/components/attendance/attendance-dialog';
import { BranchBadge } from '@/components/ui/branch-badge';
import { AttendancePhoneView } from '@/components/attendance/attendance-phone-view';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { usePageRefresh } from '@/hooks/usePageRefresh';

interface ClassWithDetails extends Class {
  subject?: Subject;
  teacher?: Teacher;
  actualTeacher?: Teacher; // substitute who actually taught this session (if any)
  branch?: Branch;
  room?: Room;
  todaySchedule?: ClassSchedule;
  actualEnrolledCount?: number;
}

// Cache key constants
const QUERY_KEYS = {
  subjects: ['subjects', 'active'],
  teachers: ['teachers', 'active'],
  branches: ['branches', 'active'],
  classes: (branchId?: string | null, teacherId?: string) => ['classes', branchId, teacherId],
  classSchedules: (classId: string) => ['classSchedules', classId],
  rooms: (branchId: string) => ['rooms', branchId],
  attendanceData: (date: string, branchId?: string | null) => ['attendance', date, branchId],
};

// Custom hook to fetch attendance data for a specific date
const useAttendanceData = (selectedDate: Date, selectedBranchId: string | null, isAllBranches: boolean) => {
  const { user, adminUser, isTeacher, isSuperAdmin, canAccessBranch } = useAuth();
  
  // A teacher only ever sees their own classes — filter by their linked teacher
  // profile id (admin_users.teacher_id), NOT the admin_users row id.
  const teacherFilterId = isTeacher() ? adminUser?.teacherId : undefined;

  // Fetch classes
  const { data: classes = [], isLoading: classesLoading } = useQuery({
    queryKey: QUERY_KEYS.classes(selectedBranchId, teacherFilterId),
    queryFn: async () => {
      if (!user) return [];

      // Teacher account not linked to a teacher profile → no classes to show
      if (isTeacher() && !teacherFilterId) return [];

      if (isAllBranches && isSuperAdmin()) {
        return getClasses(undefined, teacherFilterId);
      } else if (selectedBranchId) {
        if (!canAccessBranch(selectedBranchId)) return [];
        return getClasses(selectedBranchId, teacherFilterId);
      }
      return [];
    },
    enabled: !!user && (!!selectedBranchId || isAllBranches),
    staleTime: Infinity,
  });

  // Fetch subjects
  const { data: subjects = [], isLoading: subjectsLoading } = useQuery({
    queryKey: QUERY_KEYS.subjects,
    queryFn: () => getActiveSubjects(),
    staleTime: Infinity,
  });

  // Fetch teachers
  const { data: teachers = [], isLoading: teachersLoading } = useQuery({
    queryKey: QUERY_KEYS.teachers,
    queryFn: () => getActiveTeachers(),
    staleTime: Infinity,
  });

  // Fetch branches
  const { data: branches = [], isLoading: branchesLoading } = useQuery({
    queryKey: QUERY_KEYS.branches,
    queryFn: () => getActiveBranches(),
    staleTime: Infinity,
  });
  
  // attendanceData only runs once all source data is present. When a teacher has
  // no classes, this stays disabled — so we must NOT treat "no data" as loading.
  const attendanceEnabled =
    classes.length > 0 && subjects.length > 0 && teachers.length > 0 && branches.length > 0;

  // Process attendance data
  const { data: attendanceData, isLoading: attendanceLoading, refetch: refetchAttendance } = useQuery({
    queryKey: QUERY_KEYS.attendanceData(selectedDate.toISOString(), selectedBranchId),
    queryFn: async () => {
      const dayOfWeek = selectedDate.getDay();
      
      // Filter active classes that have selected day in their schedule
      const activeClasses = classes.filter(cls => 
        (cls.status === 'published' || cls.status === 'started') &&
        cls.daysOfWeek.includes(dayOfWeek)
      );
      
      if (activeClasses.length === 0) return [];
      
      // Create maps for quick lookup
      const subjectMap = new Map(subjects.map(s => [s.id, s]));
      const teacherMap = new Map(teachers.map(t => [t.id, t]));
      const branchMap = new Map(branches.map(b => [b.id, b]));
      
      // Batch load schedules
      const schedulePromises = activeClasses.map(cls => 
        getClassSchedules(cls.id).then(schedules => ({
          classId: cls.id,
          schedules
        }))
      );
      
      const allSchedules = await Promise.all(schedulePromises);
      const scheduleMap = new Map(allSchedules.map(({ classId, schedules }) => [classId, schedules]));
      
      // Get unique branch IDs
      const uniqueBranchIds = [...new Set(activeClasses.map(cls => cls.branchId))];
      
      // Load rooms for branches
      const roomPromises = uniqueBranchIds.map(async (branchId) => {
        const rooms = await getRoomsByBranch(branchId);
        return { branchId, rooms };
      });
      
      const roomResults = await Promise.all(roomPromises);
      const roomsByBranch = new Map(roomResults.map(({ branchId, rooms }) => [branchId, rooms]));
      
      // Build class details
      const classesWithDetails: ClassWithDetails[] = [];

      for (const cls of activeClasses) {
        if (!isSuperAdmin() && !canAccessBranch(cls.branchId)) continue;

        const schedules = scheduleMap.get(cls.id) || [];
        const selectedSchedule = schedules.find(schedule => {
          const scheduleDate = new Date(schedule.sessionDate);
          return scheduleDate.toDateString() === selectedDate.toDateString();
        });

        if (selectedSchedule) {
          const subject = subjectMap.get(cls.subjectId);
          const teacher = teacherMap.get(cls.teacherId);
          // Substitute teacher for this specific session (if any)
          const actualTeacher = selectedSchedule.actualTeacherId
            && selectedSchedule.actualTeacherId !== cls.teacherId
            ? teacherMap.get(selectedSchedule.actualTeacherId)
            : undefined;
          const branch = branchMap.get(cls.branchId);
          const branchRooms = roomsByBranch.get(cls.branchId) || [];
          const room = branchRooms.find(r => r.id === cls.roomId);

          classesWithDetails.push({
            ...cls,
            subject,
            teacher,
            actualTeacher,
            branch,
            room,
            todaySchedule: selectedSchedule,
            actualEnrolledCount: cls.enrolledCount
          });
        }
      }
      
      // Sort by branch (if showing all) and time
      classesWithDetails.sort((a, b) => {
        if (isAllBranches) {
          const branchCompare = (a.branch?.name || '').localeCompare(b.branch?.name || '');
          if (branchCompare !== 0) return branchCompare;
        }
        
        const timeA = parseInt(a.startTime.replace(':', ''));
        const timeB = parseInt(b.startTime.replace(':', ''));
        return timeA - timeB;
      });
      
      return classesWithDetails;
    },
    enabled: attendanceEnabled,
    staleTime: Infinity,
  });

  return {
    classes: attendanceData || [],
    subjects,
    teachers,
    branches,
    // Spinner only while something is actually fetching — not when the attendance
    // query is idle because there are simply no classes to process.
    isLoading:
      classesLoading || subjectsLoading || teachersLoading || branchesLoading ||
      (attendanceEnabled && attendanceLoading),
    refetch: refetchAttendance,
  };
};

export default function AttendancePage() {
  const router = useRouter();
  const isPhone = useIsAppShell();
  usePageRefresh(); // all React Query
  const { user, isTeacher, isSuperAdmin, isBranchAdmin, adminUser, loading: authLoading } = useAuth();
  const { selectedBranchId, isAllBranches } = useBranch();

  // Permission check - redirect if not super_admin, branch_admin, or teacher
  useEffect(() => {
    if (!authLoading && adminUser) {
      if (!isSuperAdmin() && !isBranchAdmin() && !isTeacher()) {
        router.push('/dashboard');
      }
    }
  }, [authLoading, adminUser, isSuperAdmin, isBranchAdmin, isTeacher, router]);
  
  // Filter states
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [searchTerm, setSearchTerm] = useState('');
  // '' = all (FormSelect "all" row)
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [selectedTeacher, setSelectedTeacher] = useState<string>('');
  
  // Fetch attendance data
  const { classes, subjects, teachers, isLoading, refetch: refetchAttendance } = useAttendanceData(
    selectedDate,
    selectedBranchId,
    isAllBranches
  );

  // Attendance modal state
  const [attClass, setAttClass] = useState<ClassWithDetails | null>(null);
  
  // Filter teachers based on selection and role
  const availableTeachers = useMemo(() => {
    let filteredTeachers = teachers;
    
    // Filter by branch if specific branch selected
    if (selectedBranchId && !isAllBranches) {
      filteredTeachers = filteredTeachers.filter(t => t.availableBranches.includes(selectedBranchId));
    }
    
    // If teacher role, only show themselves (match the linked teacher profile id)
    if (isTeacher() && adminUser?.teacherId) {
      filteredTeachers = filteredTeachers.filter(t => t.id === adminUser.teacherId);
    }
    
    return filteredTeachers;
  }, [teachers, selectedBranchId, isAllBranches, isTeacher, adminUser]);
  
  // Apply filters with memoization
  const filteredClasses = useMemo(() => {
    let filtered = [...classes];
    
    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter(cls => 
        cls.name.toLowerCase().includes(searchLower) ||
        cls.code.toLowerCase().includes(searchLower) ||
        cls.subject?.name.toLowerCase().includes(searchLower) ||
        cls.teacher?.name.toLowerCase().includes(searchLower) ||
        cls.teacher?.nickname?.toLowerCase().includes(searchLower) ||
        cls.branch?.name.toLowerCase().includes(searchLower)
      );
    }
    
    // Subject filter
    if (selectedSubject) {
      filtered = filtered.filter(cls => cls.subjectId === selectedSubject);
    }
    
    // Teacher filter
    if (selectedTeacher) {
      filtered = filtered.filter(cls => cls.teacherId === selectedTeacher);
    }
    
    return filtered;
  }, [classes, searchTerm, selectedSubject, selectedTeacher]);
  
  // Status badge color rule:
  //   มาครบ (all came)        → green
  //   มาไม่ครบ (some came)     → yellow
  //   ขาดหมด (no one came)     → orange
  //   ยังไม่เช็ค               → red
  //   ยกเลิก                  → gray
  // "came" = present or late.
  const getAttendanceStatus = (schedule?: ClassSchedule) => {
    type Icon = 'check' | 'alert' | 'cancel';
    const checked = schedule?.status === 'completed' || (schedule?.attendance && schedule.attendance.length > 0);

    if (schedule && checked) {
      const att = schedule.attendance || [];
      const total = att.length;
      const came = att.filter(a => a.status === 'present' || a.status === 'late').length;

      if (total === 0) {
        return { label: 'เช็คแล้ว', icon: 'check' as Icon, tone: 'green' as PillTone };
      }
      if (came === total) {
        return { label: `มาครบ ${came}/${total}`, icon: 'check' as Icon, tone: 'green' as PillTone };
      }
      if (came === 0) {
        return { label: `ขาดหมด 0/${total}`, icon: 'cancel' as Icon, tone: 'orange' as PillTone };
      }
      return { label: `มาเรียน ${came}/${total}`, icon: 'alert' as Icon, tone: 'amber' as PillTone };
    }

    if (schedule?.status === 'cancelled') {
      return { label: 'ยกเลิก', icon: 'cancel' as Icon, tone: 'gray' as PillTone };
    }

    return { label: 'ยังไม่เช็คชื่อ', icon: 'alert' as Icon, tone: 'red' as PillTone };
  };
  
  // Open the attendance modal for a class (defaults to the selected date's session)
  const openAttendance = (cls: ClassWithDetails) => {
    if (cls.todaySchedule) {
      setAttClass(cls);
    } else {
      router.push(`/attendance/${cls.id}`);
    }
  };
  
  const columns: DataTableColumn<ClassWithDetails>[] = [
    {
      key: 'time', label: 'เวลา', defaultWidth: 120,
      sortValue: (cls) => cls.startTime,
      render: (cls) => (
        <span className="num whitespace-nowrap font-medium">
          {formatTime(cls.startTime)} - {formatTime(cls.endTime)}
        </span>
      ),
    },
    {
      key: 'class', label: 'คลาสเรียน', alwaysVisible: true, defaultWidth: 280,
      sortValue: (cls) => cls.subject?.name,
      render: (cls) => (
        <div className="min-w-0 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {cls.subject && <SubjectBadge name={cls.subject.name} color={cls.subject.color} size="xs" />}
            <span className="whitespace-nowrap text-sm text-muted-foreground">
              ครั้งที่ {cls.todaySchedule?.sessionNumber}{cls.totalSessions ? `/${cls.totalSessions}` : ''}
            </span>
          </div>
          <div className="truncate text-sm text-muted-foreground">{cls.name}</div>
        </div>
      ),
    },
    ...(isAllBranches ? [{
      key: 'branch', label: 'สาขา', defaultWidth: 110,
      sortValue: (cls: ClassWithDetails) => cls.branch?.name,
      render: (cls: ClassWithDetails) => (
        <BranchBadge branchId={cls.branchId} name={cls.branch?.name} size="xs" />
      ),
    }] : []),
    {
      key: 'teacher', label: 'ครู / ห้อง', defaultWidth: 180,
      sortValue: (cls) => (cls.actualTeacher || cls.teacher)?.nickname || (cls.actualTeacher || cls.teacher)?.name,
      render: (cls) => {
        const shown = cls.actualTeacher || cls.teacher;
        return (
          <div className="min-w-0 space-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <TeacherBadge name={shown?.nickname || shown?.name} imageUrl={shown?.profileImage} size="sm" />
              {cls.actualTeacher && (
                // Substitute actually taught this session — regular teacher struck through
                <>
                  <Pill tone="amber" size="xs">แทน</Pill>
                  <span className="text-sm text-muted-foreground line-through">
                    {cls.teacher?.nickname || cls.teacher?.name}
                  </span>
                </>
              )}
            </div>
            {cls.room?.name && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="h-4 w-4 shrink-0" />
                <span className="truncate">{cls.room.name}</span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'students', label: 'นักเรียน', align: 'center', defaultWidth: 80,
      sortValue: (cls) => cls.actualEnrolledCount ?? cls.enrolledCount,
      render: (cls) => (
        <span className="num">{cls.actualEnrolledCount ?? cls.enrolledCount} คน</span>
      ),
    },
    {
      key: 'status', label: 'สถานะ', defaultWidth: 140,
      sortValue: (cls) => getAttendanceStatus(cls.todaySchedule).label,
      render: (cls) => {
        const st = getAttendanceStatus(cls.todaySchedule);
        const Icon = st.icon === 'check' ? CheckCircle : st.icon === 'cancel' ? XCircle : AlertCircle;
        return (
          <Pill tone={st.tone} size="sm" className="whitespace-nowrap">
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {st.label}
          </Pill>
        );
      },
    },
    {
      key: 'actions', label: 'จัดการ', align: 'right', defaultWidth: 64, sortable: false, stopPropagation: true,
      render: (cls) => (
        <RowActions>
          <RowAction icon={ClipboardCheck} label="เช็คชื่อ" tone="primary" onClick={() => openAttendance(cls)} />
        </RowActions>
      ),
    },
  ];

  const clearFilters = () => {
    setSearchTerm('');
    setSelectedSubject('');
    setSelectedTeacher('');
    setSelectedDate(new Date());
  };
  
  const hasActiveFilters = !!(searchTerm || selectedSubject || selectedTeacher);
  const isToday = selectedDate.toDateString() === new Date().toDateString();
  
  // Format date for input
  const formatDateForInput = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  
  // Loading state
  if (isLoading && !isPhone) {
    return <SectionLoading />;
  }
  
  // Show empty state if no branch selected and not super admin viewing all branches
  if (!selectedBranchId && !isAllBranches) {
    return (
      <div className="space-y-6">
        <PageHeader title="เช็คชื่อนักเรียน" description="เลือกสาขาเพื่อดูคลาสเรียน" className="mb-0 hidden lg:flex" />
        
        <EmptyState icon={Building2} title="กรุณาเลือกสาขาเพื่อดูคลาสเรียน" />
      </div>
    );
  }
  
  const pickDate = (date?: string | null) => {
    if (!date) return;
    const [year, month, day] = date.split('-').map(Number);
    const newDate = new Date(year, month - 1, day);
    newDate.setHours(0, 0, 0, 0);
    setSelectedDate(newDate);
  };

  const emptyText = hasActiveFilters ? 'ไม่พบคลาสที่ตรงกับเงื่อนไข' : `ไม่มีคลาสเรียนใน${isToday ? 'วันนี้' : 'วันที่เลือก'}`;

  const attendanceModal = attClass?.todaySchedule && (
    <AttendanceDialog
      open={!!attClass}
      onOpenChange={(o) => { if (!o) setAttClass(null); }}
      classId={attClass.id}
      className={attClass.name}
      classCode={attClass.code}
      scheduleId={attClass.todaySchedule.id}
      onSaved={() => { refetchAttendance(); }}
    />
  );

  if (isPhone) {
    return (
      <>
        <AttendancePhoneView
          rows={filteredClasses}
          loading={isLoading}
          date={formatDateForInput(selectedDate)}
          onDate={pickDate}
          stateOf={getAttendanceStatus}
          onOpen={openAttendance}
          showBranch={isAllBranches}
          search={searchTerm}
          onSearch={setSearchTerm}
          subjects={subjects}
          subject={selectedSubject}
          onSubject={setSelectedSubject}
          teachers={availableTeachers}
          teacher={selectedTeacher}
          onTeacher={setSelectedTeacher}
          emptyText={emptyText}
        />
        {attendanceModal}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="เช็คชื่อนักเรียน"
        icon={ClipboardCheck}
        className="mb-0"
        description={
          <>
            {isToday ? 'วันนี้' : ''} {getDayName(selectedDate.getDay())} {format(selectedDate, 'd MMMM yyyy', { locale: th })}
            {isAllBranches && ' - ทุกสาขา'}
          </>
        }
        action={
          <DateRangePicker
            mode="single"
            withStepper
            value={formatDateForInput(selectedDate)}
            onChange={pickDate}
            placeholder="เลือกวันที่"
          />
        }
      />

      {/* Filters — sticky bar, never inside a Card */}
      <StickyBar className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="ค้นหาคลาส, รหัส, ครู..."
          value={searchTerm}
          onChange={setSearchTerm}
          className="min-w-[12rem] flex-[1_1_14rem]"
        />
        <div className="w-full sm:w-56">
          <SubjectSearchSelect
            subjects={subjects}
            value={selectedSubject}
            onValueChange={setSelectedSubject}
            allLabel="ทุกวิชา"
            placeholder="ทุกวิชา"
          />
        </div>
        <TeacherSelect
          value={selectedTeacher}
          onValueChange={(id) => setSelectedTeacher(id)}
          teachers={availableTeachers}
          allLabel="ทุกครู"
          placeholder="ทุกครู"
          className="w-full sm:w-56"
        />
        {hasActiveFilters && (
          <Button variant="ghost" onClick={clearFilters}>ล้างตัวกรอง</Button>
        )}
      </StickyBar>

      <Section title="คลาสที่ต้องเช็คชื่อ" count={filteredClasses.length}>
        <DataTable<ClassWithDetails>
          storageKey={isAllBranches ? 'attendance-list-all-v2' : 'attendance-list-v2'}
          fitWidth
          columns={columns}
          data={filteredClasses}
          getRowId={(cls) => cls.id}
          onRowClick={openAttendance}
          emptyIcon={CalendarIcon}
          emptyMessage={emptyText}
        />
      </Section>

      {attendanceModal}
    </div>
  );
}