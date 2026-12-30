// app/(admin)/reports/availability/page.tsx

'use client';

import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Building2, 
  Clock, 
  Filter,
  AlertCircle,
  Camera,
  Download,
  Copy
} from 'lucide-react';
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from '@/components/ui/date-range-picker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/utils';
import { getDayConflicts } from '@/lib/utils/availability';
import { getRoomsByBranch } from '@/lib/services/rooms';
import { getTeachersByBranch } from '@/lib/services/teachers';
import { getSubjects } from '@/lib/services/subjects';
import { Room, Teacher, Subject } from '@/types/models';
import { toast } from 'sonner';
import { useBranch } from '@/contexts/BranchContext';

// Import separated components
import { Timeline } from '@/components/reports/availability/Timeline';
import { RoomAvailability } from '@/components/reports/availability/RoomAvailability';
import { TeacherAvailability } from '@/components/reports/availability/TeacherAvailability';
import { RoomAvailabilityPhone, TeacherAvailabilityPhone } from '@/components/reports/availability/availability-phone';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/form-layout';
import { FormSelect } from '@/components/ui/form-select';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { usePageRefresh } from '@/hooks/usePageRefresh';

interface TimeSlot {
  startTime: string;
  endTime: string;
  available: boolean;
  conflicts?: Array<{
    type: 'class' | 'makeup' | 'trial';
    name: string;
    subjectId?: string;
    subjectColor?: string;
    classId?: string;
    sessionNumber?: number;
    totalSessions?: number;
    isCompleted?: boolean;
  }>;
}

interface RoomAvailabilityData {
  room: Room;
  slots: TimeSlot[];
}

interface TeacherAvailabilityData {
  teacher: Teacher;
  slots: TimeSlot[];
  specialties: Subject[];
}

// Generate time options (00:00, 00:30, 01:00, ...)
const generateTimeOptions = () => {
  const options = [];
  for (let hour = 0; hour < 24; hour++) {
    options.push(`${String(hour).padStart(2, '0')}:00`);
    options.push(`${String(hour).padStart(2, '0')}:30`);
  }
  return options;
};

const timeOptions = generateTimeOptions();

export default function AvailabilityReportPage() {
  // Get current date in Thailand timezone with proper handling
  const getCurrentThaiDate = () => {
    // Create date in Thailand timezone
    const now = new Date();
    // Get Bangkok timezone offset
    const bangkokOffset = 7 * 60; // UTC+7 in minutes
    const localOffset = now.getTimezoneOffset(); // Local timezone offset in minutes
    const offsetDiff = bangkokOffset + localOffset;
    
    // Adjust the date
    const thailandDate = new Date(now.getTime() + offsetDiff * 60 * 1000);

    // Set to start of day
    thailandDate.setHours(0, 0, 0, 0);

    return thailandDate;
  };

  // Use Branch Context
  const { selectedBranchId, isAllBranches } = useBranch();
  const isPhone = useIsAppShell();
  const [filtersOpen, setFiltersOpen] = useState(false);
  
  const [selectedDate, setSelectedDate] = useState<Date>(getCurrentThaiDate());
  const [timeRange, setTimeRange] = useState({ start: '08:30', end: '17:30' });
  const [timeAlignment, setTimeAlignment] = useState<'00' | '30'>('30');
  const [loading, setLoading] = useState(false);
  
  // Data states
  const [roomAvailability, setRoomAvailability] = useState<RoomAvailabilityData[]>([]);
  const [teacherAvailability, setTeacherAvailability] = useState<TeacherAvailabilityData[]>([]);
  const [dayInfo, setDayInfo] = useState<{
    isHoliday: boolean;
    holidayName?: string;
    busySlots: any[];
  } | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [activeTab, setActiveTab] = useState<string>('timeline');

  // Load initial data
  useEffect(() => {
    loadSubjects();
  }, []);

  // Load availability when filters change or on mount
  useEffect(() => {
    if (!selectedDate) return;
    if (!isPhone) {
      loadAvailability();
      return;
    }
    // phone day stepper: one load after the last tap (a load reads every class and trial)
    const timer = setTimeout(loadAvailability, 300);
    return () => clearTimeout(timer);
  }, [selectedBranchId, selectedDate, timeRange, timeAlignment]);

  const loadSubjects = async () => {
    try {
      const data = await getSubjects();
      setSubjects(data);
    } catch (error) {
      console.error('Error loading subjects:', error);
    }
  };

  // tapping through days starts several loads: only the last one may write
  const loadId = useRef(0);

  const loadAvailability = async () => {
    const id = ++loadId.current;
    const stale = () => id !== loadId.current;
    setLoading(true);
    try {
      // For "all branches", we need to load data differently
      if (!selectedBranchId && isAllBranches) {
        // When viewing all branches, show empty state or aggregate view
        setRoomAvailability([]);
        setTeacherAvailability([]);
        setDayInfo(null);
        return;
      }

      if (!selectedBranchId) {
        // No branch selected
        return;
      }

      // Get day conflicts
      const conflicts = await getDayConflicts(selectedDate, selectedBranchId);
      if (stale()) return;
      setDayInfo(conflicts);

      // Get rooms
      const rooms = await getRoomsByBranch(selectedBranchId);
      if (stale()) return;
      const roomData = processRoomAvailability(rooms, conflicts.busySlots);
      setRoomAvailability(roomData);

      // Get teachers
      const teachers = await getTeachersByBranch(selectedBranchId);
      if (stale()) return;
      setTeachers(teachers);
      const teacherData = await processTeacherAvailability(teachers, conflicts.busySlots);
      if (stale()) return;
      setTeacherAvailability(teacherData);

    } catch (error) {
      console.error('Error loading availability:', error);
      if (!stale()) toast.error('เกิดข้อผิดพลาดในการโหลดข้อมูล');
    } finally {
      if (!stale()) setLoading(false);
    }
  };

  usePageRefresh(loadAvailability);

  const processRoomAvailability = (
    rooms: Room[], 
    busySlots: any[]
  ): RoomAvailabilityData[] => {
    return rooms.map(room => {
      const slots = generateTimeSlots(timeRange.start, timeRange.end);
      
      // Mark busy slots
      slots.forEach(slot => {
        const conflicts = busySlots.filter(busy => 
          busy.roomId === room.id &&
          isTimeOverlap(slot.startTime, slot.endTime, busy.startTime, busy.endTime)
        );
        
        if (conflicts.length > 0) {
          slot.available = false;
          slot.conflicts = conflicts.map(c => ({
            type: c.type,
            name: c.name,
            subjectId: c.subjectId,
            subjectColor: c.subjectColor,
            classId: c.classId,
            sessionNumber: c.sessionNumber,
            totalSessions: c.totalSessions,
            isCompleted: c.isCompleted
          }));
        }
      });
      
      return { room, slots };
    });
  };

  const processTeacherAvailability = async (
    teachers: Teacher[], 
    busySlots: any[]
  ): Promise<TeacherAvailabilityData[]> => {
    return Promise.all(teachers.map(async teacher => {
      const slots = generateTimeSlots(timeRange.start, timeRange.end);
      
      // Mark busy slots
      slots.forEach(slot => {
        const conflicts = busySlots.filter(busy => 
          busy.teacherId === teacher.id &&
          isTimeOverlap(slot.startTime, slot.endTime, busy.startTime, busy.endTime)
        );
        
        if (conflicts.length > 0) {
          slot.available = false;
          slot.conflicts = conflicts.map(c => ({
            type: c.type,
            name: c.name
          }));
        }
      });
      
      // Get teacher specialties
      const teacherSpecialties = subjects.filter(s => 
        teacher.specialties.includes(s.id)
      );
      
      return { teacher, slots, specialties: teacherSpecialties };
    }));
  };

  const generateTimeSlots = (start: string, end: string): TimeSlot[] => {
    const slots: TimeSlot[] = [];
    let [startHour, startMin] = start.split(':').map(Number);
    const [endHour, endMin] = end.split(':').map(Number);
    
    // Adjust start time based on alignment preference
    if (timeAlignment === '30' && startMin === 0) {
      startMin = 30;
    } else if (timeAlignment === '00' && startMin === 30) {
      startHour += 1;
      startMin = 0;
    }
    
    let currentHour = startHour;
    let currentMin = startMin;
    
    while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
      const slotStart = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;
      
      // Add 1 hour
      currentHour += 1;
      
      // Don't exceed end time
      if (currentHour > endHour || (currentHour === endHour && currentMin > endMin)) {
        currentHour = endHour;
        currentMin = endMin;
      }
      
      const slotEnd = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;
      
      slots.push({
        startTime: slotStart,
        endTime: slotEnd,
        available: true
      });
    }
    
    return slots;
  };

  const isTimeOverlap = (
    start1: string, end1: string, 
    start2: string, end2: string
  ): boolean => {
    return start1 < end2 && end1 > start2;
  };

  // Format date for input[type="date"]
  const formatDateForInput = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const pickDate = (date: string | undefined) => {
    if (!date) return;
    const [year, month, day] = date.split('-').map(Number);
    setSelectedDate(new Date(year, month - 1, day));
  };

  // Handle date change
  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (!value) return;
    
    // Parse the date properly
    const [year, month, day] = value.split('-').map(Number);
    const newDate = new Date(year, month - 1, day);
    newDate.setHours(0, 0, 0, 0);

    setSelectedDate(newDate);
  };

  // Export functions
  const captureElement = async (elementId: string, filename: string) => {
    try {
      const element = document.getElementById(elementId);
      if (!element) {
        toast.error('ไม่พบข้อมูลที่ต้องการ Export');
        return;
      }

      // Dynamically import html2canvas only when needed
      const html2canvas = (await import('html2canvas')).default;
      
      // Add export class for styling
      element.classList.add('exporting');
      
      const canvas = await html2canvas(element, {
        backgroundColor: '#ffffff',
        scale: 2, // Higher quality
        logging: false,
        useCORS: true,
        allowTaint: true
      });
      
      // Remove export class
      element.classList.remove('exporting');
      
      return { canvas, filename };
    } catch (error) {
      console.error('Error capturing element:', error);
      toast.error('เกิดข้อผิดพลาดในการ Export');
      return null;
    }
  };

  const copyToClipboard = async (elementId: string) => {
    const result = await captureElement(elementId, '');
    if (!result) return;
    
    const { canvas } = result;
    
    try {
      // Convert to blob
      canvas.toBlob(async (blob) => {
        if (!blob) {
          toast.error('ไม่สามารถสร้างรูปภาพได้');
          return;
        }
        
        // Copy to clipboard
        if (navigator.clipboard && window.ClipboardItem) {
          const item = new ClipboardItem({ 'image/png': blob });
          await navigator.clipboard.write([item]);
          toast.success('คัดลอกรูปภาพไปยัง Clipboard แล้ว');
        } else {
          toast.error('เบราว์เซอร์ไม่รองรับการคัดลอกรูปภาพ');
        }
      }, 'image/png');
    } catch (error) {
      console.error('Error copying to clipboard:', error);
      toast.error('ไม่สามารถคัดลอกรูปภาพได้');
    }
  };

  const downloadAsImage = async (elementId: string, defaultFilename: string) => {
    const result = await captureElement(elementId, defaultFilename);
    if (!result) return;
    
    const { canvas, filename } = result;
    
    // Convert to blob and download
    canvas.toBlob((blob) => {
      if (!blob) {
        toast.error('ไม่สามารถสร้างรูปภาพได้');
        return;
      }
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filename}_${formatDate(selectedDate, 'short').replace(/\//g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      toast.success('ดาวน์โหลดรูปภาพสำเร็จ');
    }, 'image/png');
  };

  const handleExport = (action: 'copy' | 'download', tabName: string) => {
    const elementId = `export-${tabName}`;
    const filename = `availability-${tabName}`;
    
    if (action === 'copy') {
      copyToClipboard(elementId);
    } else {
      downloadAsImage(elementId, filename);
    }
  };

  return (
    <div className="space-y-6 max-lg:space-y-3">
      {/* Phone: day stepper + time range in a sheet (title + branch are in the top bar) */}
      <div className="flex items-center gap-2 lg:hidden">
        <DateRangePicker mode="single" withStepper value={formatDateForInput(selectedDate)} onChange={pickDate} className="min-w-0 flex-1" />
        <button type="button" onClick={() => setFiltersOpen(true)} className="class-filter-btn m-pressable" aria-label={`ช่วงเวลา ${timeRange.start} ถึง ${timeRange.end}`}>
          <Clock />
        </button>
      </div>
      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>ช่วงเวลา</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="ตั้งแต่">
                <FormSelect value={timeRange.start} onValueChange={(start) => setTimeRange(prev => ({ ...prev, start }))} options={timeOptions.map(t => ({ value: t, label: `${t} น.` }))} />
              </Field>
              <Field label="ถึง">
                <FormSelect value={timeRange.end} onValueChange={(end) => setTimeRange(prev => ({ ...prev, end }))} options={timeOptions.filter(t => t > timeRange.start).map(t => ({ value: t, label: `${t} น.` }))} />
              </Field>
            </div>
            <Field label="แบ่งช่องเวลาที่นาที">
              <div className="grid grid-cols-2 gap-2">
                {(['00', '30'] as const).map(v => (
                  <Button key={v} type="button" variant={timeAlignment === v ? 'default' : 'outline'} aria-pressed={timeAlignment === v} onClick={() => setTimeAlignment(v)}>:{v}</Button>
                ))}
              </div>
            </Field>
            <Button className="w-full" onClick={() => setFiltersOpen(false)}>เสร็จ</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Header */}
      <div className="max-lg:hidden">
        <div className="flex items-center gap-2">
          <h1 className="text-xl sm:text-3xl font-bold">รายงานห้องและครูว่าง</h1>
          {!isAllBranches && (
            <span className="text-sm text-red-600 font-medium">(เฉพาะสาขาที่เลือก)</span>
          )}
        </div>
        <p className="text-gray-600 mt-1">
          ตรวจสอบห้องเรียนและครูที่ว่างในแต่ละช่วงเวลา
        </p>
      </div>

      {/* Filters */}
      <Card className="max-lg:hidden">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Filter className="w-4 h-4" />
              ตัวกรอง
            </div>

            {/* วันที่ */}
            <DateRangePicker
              mode="single"
              value={formatDateForInput(selectedDate)}
              onChange={(date) => {
                if (!date) return;
                const [year, month, day] = date.split('-').map(Number);
                const newDate = new Date(year, month - 1, day);
                newDate.setHours(0, 0, 0, 0);
                setSelectedDate(newDate);
              }}
              placeholder="เลือกวันที่"
            />

            {/* ช่วงเวลา */}
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground hidden sm:block" />
              <Select
                value={timeRange.start}
                onValueChange={(value) => setTimeRange(prev => ({ ...prev, start: value }))}
              >
                <SelectTrigger className="w-[100px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[300px]">
                  {timeOptions.map(time => (
                    <SelectItem key={time} value={time}>
                      {time} น.
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">—</span>
              <Select
                value={timeRange.end}
                onValueChange={(value) => setTimeRange(prev => ({ ...prev, end: value }))}
              >
                <SelectTrigger className="w-[100px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[300px]">
                  {timeOptions.filter(time => time > timeRange.start).map(time => (
                    <SelectItem key={time} value={time}>
                      {time} น.
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* แสดงช่วง */}
            <div className="flex items-center gap-1 border rounded-md overflow-hidden">
              <button
                onClick={() => setTimeAlignment('00')}
                className={cn(
                  "px-3 py-1.5 text-sm font-medium transition-colors",
                  timeAlignment === '00'
                    ? "bg-gray-900 text-white"
                    : "bg-background text-muted-foreground hover:bg-muted"
                )}
              >
                xx:00
              </button>
              <button
                onClick={() => setTimeAlignment('30')}
                className={cn(
                  "px-3 py-1.5 text-sm font-medium transition-colors",
                  timeAlignment === '30'
                    ? "bg-gray-900 text-white"
                    : "bg-background text-muted-foreground hover:bg-muted"
                )}
              >
                xx:30
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Holiday Alert */}
      {dayInfo?.isHoliday && !(isPhone && loading) && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600" />
          <div>
            <p className="font-medium text-red-900">วันนี้เป็นวันหยุด</p>
            <p className="text-sm text-red-700">{dayInfo.holidayName}</p>
          </div>
        </div>
      )}

      {/* Main Content */}
      {selectedBranchId && !loading && (
        <Tabs 
          defaultValue="timeline" 
          className="space-y-4"
          onValueChange={setActiveTab}
        >
          <div className="flex items-center justify-between max-lg:gap-2">
            <TabsList>
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
              <TabsTrigger value="rooms">ห้องว่าง</TabsTrigger>
              <TabsTrigger value="teachers">ครูว่าง</TabsTrigger>
            </TabsList>
            
            {/* Export Button */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="max-lg:size-11 max-lg:px-0" aria-label="Export">
                  <Camera className="h-4 w-4 mr-2 max-lg:mr-0 max-lg:size-5" />
                  <span className="max-lg:hidden">Export</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => handleExport('copy', activeTab)}>
                  <Copy className="h-4 w-4 mr-2" />
                  คัดลอกรูปภาพ
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport('download', activeTab)}>
                  <Download className="h-4 w-4 mr-2" />
                  ดาวน์โหลด PNG
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Timeline Tab */}
          <TabsContent value="timeline">
            <div id="export-timeline">
              <Timeline 
                roomAvailability={roomAvailability}
                dayInfo={dayInfo}
                teachers={teachers}
                subjects={subjects}
                timeRange={timeRange}
                timeAlignment={timeAlignment}
              />
            </div>
          </TabsContent>

          {/* Rooms Tab */}
          <TabsContent value="rooms">
            <div id="export-rooms">
              {isPhone ? (
                <RoomAvailabilityPhone rows={roomAvailability} busySlots={dayInfo?.busySlots ?? []} teachers={teachers} subjects={subjects} />
              ) : (
                <RoomAvailability
                  roomAvailability={roomAvailability}
                  subjects={subjects}
                />
              )}
            </div>
          </TabsContent>

          {/* Teachers Tab */}
          <TabsContent value="teachers">
            <div id="export-teachers">
              {isPhone ? (
                <TeacherAvailabilityPhone rows={teacherAvailability} busySlots={dayInfo?.busySlots ?? []} subjects={subjects} />
              ) : (
                <TeacherAvailability
                  teacherAvailability={teacherAvailability}
                  timeRange={timeRange}
                  timeAlignment={timeAlignment}
                  subjects={subjects}
                  dayInfo={dayInfo}
                />
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-500 mx-auto"></div>
            <p className="mt-4 text-gray-600">กำลังโหลดข้อมูล...</p>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!selectedBranchId && !loading && (
        <Card className="max-lg:border-0 max-lg:rounded-[var(--app-radius)] max-lg:shadow-[var(--app-shadow)]">
          <CardContent className="p-12 text-center max-lg:px-4 max-lg:py-6">
            <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">
              {isAllBranches ? 'กรุณาเลือกสาขาที่ต้องการดูรายงาน' : 'เลือกสาขาเพื่อดูข้อมูล'}
            </h3>
            <p className="text-gray-600">
              {isAllBranches 
                ? 'รายงานห้องและครูว่างจำเป็นต้องดูแยกตามสาขา เนื่องจากห้องและครูเป็นทรัพยากรเฉพาะของแต่ละสาขา'
                : 'กรุณาเลือกสาขาจาก dropdown ด้านบนเพื่อดูรายงานห้องและครูว่าง'
              }
            </p>
          </CardContent>
        </Card>
      )}
      
      <style jsx global>{`
        /* Export mode styles */
        .exporting {
          padding: 20px !important;
          background: white !important;
        }

        /* phone: the timeline is wider than the screen, capture all of it */
        @media (max-width: 1023px) {
          #export-timeline.exporting { width: 900px !important; }
        }
        
        .exporting .overflow-x-auto {
          overflow: visible !important;
        }
        
        .exporting .min-w-[800px] {
          min-width: auto !important;
        }
      `}</style>
    </div>
  );
}
