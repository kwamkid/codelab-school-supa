'use client';

import { useState, useCallback, useEffect } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import { usePageRefresh } from '@/hooks/usePageRefresh';
import DailyTimetable, { TimetableEvent, TimetableRoom } from '@/components/dashboard/daily-timetable';
import { DayAgenda } from '@/components/dashboard/day-agenda';
import { PeopleSearch } from '@/components/shared/people-search';
import { AppFab } from '@/components/layout/app-fab';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import CareTabs from '@/components/dashboard/care-tabs';
import { TodayTasks } from '@/components/dashboard/today-tasks';
import ClassDetailDialog from '@/components/dashboard/class-detail-dialog';
import { CalendarEvent, clearDashboardCache } from '@/lib/services/dashboard';
import { Section } from '@/components/ui/section';
import { LoadingOverlay } from '@/components/ui/loading-overlay';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { getClient } from '@/lib/supabase/client';

function toDateStr(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateThai(date: Date): string {
  const days = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `วัน${days[date.getDay()]}ที่ ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear() + 543}`;
}

function isToday(dateStr: string): boolean {
  return dateStr === toDateStr(new Date());
}

export default function DashboardPage() {
  const { selectedBranchId, isAllBranches } = useBranch();
  const isPhone = useIsAppShell();

  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<TimetableEvent[]>([]);
  const [rooms, setRooms] = useState<TimetableRoom[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(toDateStr(new Date()));

  // Dialog state (reuse existing ClassDetailDialog)
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [checkIn, setCheckIn] = useState(false);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');

  // Fetch data from RPC
  const loadTimetable = useCallback(async (dateStr: string) => {
    setLoading(true);
    try {
      const supabase = getClient();
      const { data, error } = await supabase.rpc('get_daily_timetable', {
        p_date: dateStr,
        p_branch_id: selectedBranchId || null,
      });

      if (error) throw error;

      const timetable = data as { events?: TimetableEvent[]; rooms?: TimetableRoom[] } | null;
      setEvents(timetable?.events || []);
      setRooms(timetable?.rooms || []);
    } catch (error) {
      console.error('Error loading timetable:', error);
      toast.error('ไม่สามารถโหลดตารางเรียนได้');
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  // Load on mount + when branch/date changes
  useEffect(() => {
    loadTimetable(selectedDate);
  }, [selectedDate, selectedBranchId]); // eslint-disable-line react-hooks/exhaustive-deps
  usePageRefresh(() => loadTimetable(selectedDate));

  // Convert TimetableEvent to CalendarEvent for the existing ClassDetailDialog
  const openEvent = (event: TimetableEvent, startCheckIn = false) => {
    const dateStr = selectedDate;
    const [sh, sm] = event.start_time.split(':').map(Number);
    const [eh, em] = event.end_time.split(':').map(Number);
    const startDate = new Date(dateStr + 'T00:00:00');
    startDate.setHours(sh, sm, 0, 0);
    const endDate = new Date(dateStr + 'T00:00:00');
    endDate.setHours(eh, em, 0, 0);

    const calEvent: CalendarEvent = {
      id: `${event.class_id}-${event.schedule_id}`,
      classId: event.class_id,
      title: event.subject_name,
      start: startDate,
      end: endDate,
      backgroundColor: '',
      borderColor: '',
      textColor: '',
      extendedProps: {
        type: event.event_type,
        className: event.class_name,
        classCode: event.class_code,
        branchId: event.branch_id,
        branchName: event.branch_name,
        roomName: event.room_name,
        roomId: event.room_id,
        teacherName: event.teacher_name,
        teacherImage: event.teacher_image ?? undefined,
        subjectColor: event.subject_color,
        enrolled: event.enrolled_count ?? undefined,
        maxStudents: event.max_students ?? undefined,
        sessionNumber: event.session_number ?? undefined,
        status: event.schedule_status,
        isFullyAttended: false,
        startTime: event.start_time,
        endTime: event.end_time,
        attendance: event.attendance,
        // Makeup
        studentName: event.event_type === 'makeup' ? event.student_info ?? undefined : undefined,
        studentNickname: event.event_type === 'makeup' ? event.student_info ?? undefined : undefined,
        originalClassName: event.event_type === 'makeup' ? event.extra_info ?? undefined : undefined,
        // Trial
        trialStudentName: event.event_type === 'trial' ? event.student_info ?? undefined : undefined,
        trialSubjectName: event.event_type === 'trial' ? event.extra_info ?? undefined : undefined,
      }
    };

    const scheduleId = event.schedule_id;
    setSelectedEvent(calEvent);
    setSelectedScheduleId(scheduleId);
    setCheckIn(startCheckIn && event.event_type === 'class');
    setDialogOpen(true);
  };
  const handleEventClick = (event: TimetableEvent) => openEvent(event);

  const handleDialogClose = (open: boolean) => {
    if (!open) setDialogOpen(false);
  };

  const handleAttendanceSaved = async () => {
    setDialogOpen(false);
    clearDashboardCache();
    await loadTimetable(selectedDate);
    toast.success('บันทึกการเช็คชื่อเรียบร้อยแล้ว');
  };

  const handleTeacherChanged = async () => {
    // Keep the detail modal open (it reflects the change locally); just refresh the grid behind it
    clearDashboardCache();
    await loadTimetable(selectedDate);
  };

  const handleRefresh = async () => {
    clearDashboardCache();
    await loadTimetable(selectedDate);
    toast.success('รีเฟรชข้อมูลเรียบร้อยแล้ว');
  };

  const handleDateChange = (date: string | undefined) => {
    if (date) setSelectedDate(date);
  };

  const datePicker = (
    <DateRangePicker
      mode="single"
      value={selectedDate}
      onChange={handleDateChange}
      placeholder="เลือกวันที่"
      withStepper
      withToday
      onRefresh={handleRefresh}
      refreshing={loading}
      className="w-full lg:w-[380px]"
    />
  );

  const dateObj = new Date(selectedDate + 'T00:00:00');

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Phone: title + branch are in the app top bar (menu item `phoneTitle`) */}
      <PeopleSearch className="lg:hidden" />

      {/* Header — desktop */}
      <div className="hidden lg:flex justify-between items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">ตารางเรียน</h1>
          <p className="text-base text-gray-600 mt-1">
            {formatDateThai(dateObj)}
            {isToday(selectedDate) && <span className="text-orange-600 font-medium ml-1">(วันนี้)</span>}
            {!isAllBranches && <span className="text-red-600 font-medium ml-2">(เฉพาะสาขาที่เลือก)</span>}
          </p>
        </div>

        {datePicker}
      </div>

      {/* งานวันนี้: งานที่รอทีมอยู่ (ตัวเลขเดียวกับเมนู) */}
      <TodayTasks />

      {/* เด็กที่ต้องดูแล: แพ้ · ต้องถ่ายรูป · วันเกิด — one tabbed box (hidden when all empty) */}
      <CareTabs date={selectedDate} summary />

      {isPhone ? (
        <section className="space-y-3 pb-16">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">{isToday(selectedDate) ? 'ตารางวันนี้' : 'ตารางเรียน'}</h2>
            <span className="text-muted-foreground">{events.length} คาบ</span>
          </div>
          {datePicker}
          <DayAgenda
            events={events}
            date={selectedDate}
            loading={loading}
            showBranch={isAllBranches}
            onOpen={handleEventClick}
            onCheckIn={(event) => openEvent(event, true)}
          />
          <AppFab href="/enrollments/new" icon={Plus} label="ลงทะเบียน" />
        </section>
      ) : (
      /* Timetable Grid — no card (the grid draws its own lines); "เต็มจอ" button = Section expandable */
      <Section title="ตาราง เวลา × ห้อง" count={events.length} expandable>
        <div className="relative">
          <LoadingOverlay show={loading} />
          <DailyTimetable
            events={events}
            rooms={rooms}
            onEventClick={handleEventClick}
          />
        </div>
      </Section>
      )}

      {/* Class Detail Dialog */}
      <ClassDetailDialog
        open={dialogOpen}
        onOpenChange={handleDialogClose}
        event={selectedEvent}
        scheduleId={selectedScheduleId}
        startWithAttendance={checkIn}
        onAttendanceSaved={handleAttendanceSaved}
        onTeacherChanged={handleTeacherChanged}
      />
    </div>
  );
}
