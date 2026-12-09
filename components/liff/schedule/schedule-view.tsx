'use client'

// components/liff/schedule/schedule-view.tsx — moved out of app/liff/(portal)/schedule/page.tsx (2026-12-10).

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Loader2, Calendar, Users, Clock, MapPin, User, List, CalendarRange, AlertCircle } from 'lucide-react'
import type { StudentStats } from '@/lib/supabase/services/liff-data'
import { getLiffCache, setLiffCache } from '@/lib/line/liff-cache'
import { toast } from 'sonner'
import { PageLoading, SectionLoading } from '@/components/ui/loading'
import { StudentChips } from '@/components/ui/student-badge'
import { Skeleton, SkeletonRows, } from '@/components/ui/skeleton'
import { LiffPageHeader } from '@/components/liff/page-header'
import { ScheduleEvent } from '@/components/liff/schedule-calendar'

// Import new components
import CourseList from '@/components/liff/schedule/course-list'
import MonthlyCalendar from '@/components/liff/schedule/monthly-calendar'

// Server events carry timezone-less local strings for start/end; revive to Date
// on the client (parents are in Thailand, so local parse = correct wall-clock).
// The cache stores the RAW strings — sessionStorage JSON round-trips would
// silently turn cached Date objects back into strings.
const reviveEvents = (list: any[]): ScheduleEvent[] =>
  (list || []).map((e: any) => ({ ...e, start: new Date(e.start), end: new Date(e.end) }))

/** LIFF route call: '<route>' under /api/liff (schedule | leave-request | cancel-leave) → its JSON; throws its error */
export type LiffCall = (route: string, body: Record<string, any>) => Promise<any>

/**
 * Parent schedule + leave request ("แจ้งลา") — shared by the LIFF page (app/liff/(portal)/schedule) and the
 * admin test page (app/form-test/leave, pattern lib/server/form-test.ts). `userKey` = who is viewing
 * (null = not ready yet); `call` decides where requests go.
 */
export function ScheduleView({ call, userKey, onProfile }: { call: LiffCall; userKey: string | null; onProfile?: () => void }) {
  const router = useRouter()
  const cacheKey = userKey ? `schedule:${userKey}` : null
  const cached = cacheKey ? getLiffCache<{ events: any[]; students: any[]; stats: Record<string, StudentStats> }>(cacheKey) : undefined
  const [loading, setLoading] = useState(!cached)
  const [events, setEvents] = useState<ScheduleEvent[]>(cached ? reviveEvents(cached.events) : [])
  const [students, setStudents] = useState<any[]>(cached?.students ?? [])
  const [selectedStudentId, setSelectedStudentId] = useState<string>('')
  const [overallStats, setOverallStats] = useState<Record<string, StudentStats>>(cached?.stats ?? {})
  const [loadingStats, setLoadingStats] = useState(!cached)
  const [dataLoaded, setDataLoaded] = useState(false)
  const [authChecked, setAuthChecked] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState<ScheduleEvent | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false)
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [activeTab, setActiveTab] = useState('list')

  // The host resolves who is viewing (LIFF login / admin test) — ready once userKey is set
  useEffect(() => {
    if (userKey) setAuthChecked(true)
  }, [userKey])

  // Load all data for the current year
  const loadYearData = useCallback(async () => {
    if (!userKey || !authChecked || dataLoaded) return

    try {
      // Only show the full-screen loader on the very first load (no cache);
      // otherwise revalidate silently so tab switches feel instant.
      if (events.length === 0) setLoading(true)

      // Load data for current year and next year to cover cross-year courses
      const now = new Date()
      // Start from 3 months ago to include recent past classes
      const yearStart = new Date(now.getFullYear(), now.getMonth() - 3, 1)
      // End at next year to include courses that extend into next year
      const yearEnd = new Date(now.getFullYear() + 1, 11, 31) // December 31st next year
      
      console.log(`Loading data from ${yearStart.toDateString()} to ${yearEnd.toDateString()} (covering cross-year courses)`)

      // Fetch via server route (service role + verified LINE ID token) — LIFF
      // users aren't Supabase-authed, so client-side reads are blocked by RLS.
      const data = await call('schedule', {
        start: yearStart.toISOString(),
        end: yearEnd.toISOString(),
      })

      const fetchedEvents = reviveEvents(data.events || [])
      const studentsData = data.students || []

      setEvents(fetchedEvents)
      setStudents(studentsData)
      setOverallStats(data.stats || {})
      setLoadingStats(false)
      setDataLoaded(true)
      // Cache the raw (string) events — they must survive a JSON round-trip.
      if (cacheKey) setLiffCache(cacheKey, { events: data.events || [], students: studentsData, stats: data.stats || {} })
      
      // Set default selected student
      if (studentsData.length > 0 && !selectedStudentId) {
        // If only one student, select that student automatically
        if (studentsData.length === 1) {
          setSelectedStudentId(studentsData[0].student.id)
        }
        // If multiple students, show all by default
      }
      
      console.log(`Loaded ${fetchedEvents.length} events for the year`)
    } catch (error) {
      console.error('Error loading schedules:', error)
      toast.error('ไม่สามารถโหลดตารางเรียนได้')
    } finally {
      setLoading(false)
    }
  }, [userKey, call, selectedStudentId, dataLoaded, authChecked])

  // Force refresh function
  const forceRefresh = useCallback(async () => {
    setDataLoaded(false)
    await loadYearData()
  }, [loadYearData])

  // Overall stats are returned by the /api/liff/schedule route (set in loadYearData),
  // so there's nothing extra to load here.

  // Initial load
  useEffect(() => {
    if (userKey && authChecked) {
      loadYearData()
    }
  }, [userKey, authChecked, loadYearData])

  // Handle leave request
  const handleLeaveRequest = (event: ScheduleEvent) => {
    setSelectedEvent(event)
    setConfirmLeaveOpen(true)
  }

  // Submit leave request
  const submitLeaveRequest = async () => {
    if (!selectedEvent) return

    try {
      setIsSubmitting(true)
      
      // ใช้ ids ตรงจาก extendedProps — event.id เป็น UUID 3 ตัวต่อกันด้วย '-'
      // การ split('-') ได้เศษ UUID (บั๊กเดิม: ลาแล้ว 404 ไม่พบข้อมูลการลงทะเบียน)
      // fallback: ประกอบ UUID จาก 5 กลุ่มต่อตัว เผื่อ event เก่าจาก cache ยังไม่มี props
      let classId = selectedEvent.extendedProps.classId as string | undefined
      let scheduleId = selectedEvent.extendedProps.scheduleId as string | undefined
      if (!classId || !scheduleId) {
        const parts = selectedEvent.id.split('-')
        classId = parts.slice(0, 5).join('-')
        scheduleId = parts.slice(5, 10).join('-')
      }
      
      console.log('[LIFF] Submitting leave request:', {
        classId,
        scheduleId,
        studentId: selectedEvent.extendedProps.studentId
      })
      
      // Call API to create makeup request (token attached by liffFetch;
      // lineUserId included as fallback when the ID token can't be verified)
      const data = await call('leave-request', {
        studentId: selectedEvent.extendedProps.studentId,
        classId: classId,
        scheduleId: scheduleId,
        reason: 'ลาผ่านระบบ LIFF',
        type: 'scheduled', // Since parent requests in advance
      })
      console.log('[LIFF] Leave request response:', data)

      // Show success message with quota info if available
      if (data.quotaDetails) {
        toast.success('บันทึกการลาเรียนเรียบร้อยแล้ว', {
          description: `รอนัดเรียนชดเชย (ใช้สิทธิ์ ${data.quotaDetails.total}/${data.quotaLimit} - ลา ${data.quotaDetails.scheduled} + ขาด ${data.quotaDetails.absences})`
        })
      } else if (data.quotaUsed && data.quotaLimit) {
        toast.success('บันทึกการลาเรียนเรียบร้อยแล้ว', {
          description: `รอเจ้าหน้าที่นัดเรียนชดเชย (ใช้สิทธิ์ ${data.quotaUsed}/${data.quotaLimit} ครั้ง)`
        })
      } else {
        toast.success('บันทึกการลาเรียนเรียบร้อยแล้ว', {
          description: 'รอเจ้าหน้าที่นัดหมายวันเรียนชดเชยใหม่'
        })
      }
      
      setDialogOpen(false)
      setConfirmLeaveOpen(false)
      setSelectedEvent(null)
      
      // Force refresh to show red color
      if (forceRefresh) {
        setTimeout(() => {
          forceRefresh()
        }, 1000) // Increase delay
      }
    } catch (error) {
      console.error('[LIFF] Error submitting leave request:', error)
      toast.error(error instanceof Error ? error.message : 'ไม่สามารถบันทึกการลาได้')
    } finally {
      setIsSubmitting(false)
    }
  }

  // ยกเลิกการลา — ทำได้จากคาบนั้นในปฏิทินเลย ไม่ต้องไปหาในหน้าลาและชดเชย
  const handleCancelLeave = async () => {
    if (!selectedEvent) return
    const props = selectedEvent.extendedProps
    if (!props.makeupId) return

    setIsSubmitting(true)
    try {
      await call('cancel-leave', {
        makeupId: props.makeupId,
        studentId: props.studentId,
        classId: props.classId,
        scheduleId: props.scheduleId,
      })
      toast.success('ยกเลิกการลาแล้ว', { description: 'นักเรียนกลับมาเรียนตามปกติในคาบนี้' })
      setDialogOpen(false)
      setConfirmCancelOpen(false)
      setSelectedEvent(null)
      if (forceRefresh) setTimeout(() => forceRefresh(), 1000)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'ไม่สามารถยกเลิกการลาได้')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle event click
  const handleEventClick = (event: ScheduleEvent) => {
    setSelectedEvent(event)
    setDialogOpen(true)
  }

  // Show loading while checking auth or loading initial data
  // Show the full-screen loader only when we truly have nothing to display yet.
  // (Don't gate on authChecked — it resets on every remount and would hide cached data.)
  if (loading && events.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <LiffPageHeader title="ตารางเรียน" />
        <div className="p-3 space-y-3">
          <div className="flex gap-2">
            <Skeleton className="h-10 w-20 rounded-full" />
            <Skeleton className="h-10 w-24 rounded-full" />
          </div>
          <Skeleton className="h-12 w-full rounded-md" />
          <SkeletonRows count={4} className="rounded-lg overflow-hidden" />
        </div>
      </div>
    )
  }

  // Get stats for selected student
  const selectedStudent = students.find(s => s.student.id === selectedStudentId)
  const selectedStudentStats = selectedStudentId && overallStats[selectedStudentId]
    ? overallStats[selectedStudentId]
    : null

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <LiffPageHeader title="ตารางเรียน" />

      <div className="p-3 space-y-3">
        {/* เลือกลูก — ชิปสีประจำตัวเด็ก (ตัวเดียวกับหน้าทีม/ป้ายชื่อในหน้าหลัก) */}
        {students.length > 1 && (
          <StudentChips
            options={students.map((data: any) => ({
              id: data.student.id,
              name: data.student.nickname || data.student.name,
            }))}
            value={selectedStudentId}
            onChange={setSelectedStudentId}
            allLabel="ทุกคน"
            className="pb-2"
          />
        )}

        {/* Tabs */}
        {students.length === 0 && !loading ? (
          <Card>
            <CardContent className="pt-6">
              <div className="text-center py-8">
                <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground mb-4">ไม่มีข้อมูลตารางเรียน</p>
                <Button onClick={() => (onProfile ? onProfile() : router.push('/liff/profile'))}>
                  กลับไปหน้าโปรไฟล์
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="list" className="text-xs">
                <List className="h-4 w-4 mr-1" />
                รายการ
              </TabsTrigger>
              <TabsTrigger value="monthly" className="text-xs">
                <CalendarRange className="h-4 w-4 mr-1" />
                ปฏิทิน
              </TabsTrigger>
            </TabsList>

            {/* List View */}
            <TabsContent value="list" className="mt-4">
              {loading ? (
                <SectionLoading />
              ) : (
                <CourseList 
                  events={events}
                  selectedStudentId={selectedStudentId}
                  students={students}
                  onLeaveRequest={handleLeaveRequest}
                />
              )}
            </TabsContent>

            {/* Monthly Calendar View */}
            <TabsContent value="monthly" className="mt-4">
              {loading ? (
                <SectionLoading />
              ) : (
                <MonthlyCalendar 
                  events={events}
                  selectedStudentId={selectedStudentId}
                  students={students}
                  onEventClick={handleEventClick}
                />
              )}
            </TabsContent>
          </Tabs>
        )}

        {/* Statistics - Show only in list view */}
        {activeTab === 'list' && selectedStudentStats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-primary">
                  {loadingStats ? (
                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                  ) : (
                    selectedStudentStats.totalClasses
                  )}
                </p>
                <p className="text-xs text-muted-foreground">คลาสทั้งหมด</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-green-600">
                  {loadingStats ? (
                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                  ) : (
                    selectedStudentStats.completedClasses
                  )}
                </p>
                <p className="text-xs text-muted-foreground">เรียนแล้ว</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-blue-600">
                  {loadingStats ? (
                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                  ) : (
                    selectedStudentStats.upcomingClasses
                  )}
                </p>
                <p className="text-xs text-muted-foreground">กำลังจะถึง</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-purple-600">
                  {loadingStats ? (
                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                  ) : (
                    selectedStudentStats.makeupClasses
                  )}
                </p>
                <p className="text-xs text-muted-foreground">เรียนชดเชย</p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Event Detail Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              รายละเอียดคลาสเรียน
            </DialogTitle>
          </DialogHeader>
          
          {selectedEvent && (
            <div className="space-y-4">
              {/* Student Info */}
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <User className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="font-semibold">
                    {selectedEvent.extendedProps.studentNickname || selectedEvent.extendedProps.studentName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {selectedEvent.extendedProps.studentName}
                  </p>
                </div>
              </div>

              {/* Class Type Badge */}
              <div>
                {selectedEvent.extendedProps.type === 'makeup' ? (
                  <Badge variant="secondary" className="bg-purple-100 text-purple-700">
                    Makeup Class
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    คลาสปกติ
                  </Badge>
                )}
              </div>

              {/* Class Details */}
              <div className="space-y-3">
                <div>
                  <p className="text-sm text-muted-foreground">คลาสเรียน</p>
                  <div className="font-medium flex items-center gap-2">
                    {selectedEvent.extendedProps.subjectColor && (
                      <div 
                        className="w-3 h-3 rounded-full" 
                        style={{ backgroundColor: selectedEvent.extendedProps.subjectColor }}
                      />
                    )}
                    <span>
                      {selectedEvent.extendedProps.subjectName || selectedEvent.extendedProps.className}
                      {selectedEvent.extendedProps.sessionNumber && selectedEvent.extendedProps.type !== 'makeup' && (
                        <span className="text-muted-foreground ml-2">
                          (ครั้งที่ {selectedEvent.extendedProps.sessionNumber})
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-sm text-muted-foreground">วันที่และเวลา</p>
                  <p className="font-medium">
                    {selectedEvent.start.toLocaleDateString('th-TH', { 
                      weekday: 'long', 
                      year: 'numeric', 
                      month: 'long', 
                      day: 'numeric' 
                    })}
                  </p>
                  <p className="text-sm">
                    {selectedEvent.start.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} - 
                    {selectedEvent.end.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                  </p>
                </div>

                <div>
                  <p className="text-sm text-muted-foreground">สถานที่</p>
                  <p className="font-medium">{selectedEvent.extendedProps.branchName}</p>
                  <p className="text-sm">ห้อง {selectedEvent.extendedProps.roomName}</p>
                </div>

                <div>
                  <p className="text-sm text-muted-foreground">ครูผู้สอน</p>
                  <p className="font-medium">ครู{selectedEvent.extendedProps.teacherName}</p>
                </div>
              </div>

              {/* Status */}
              {selectedEvent.extendedProps.status === 'completed' && (
                <div className="pt-3 border-t">
                  <Badge className="w-full justify-center" variant="default">
                    เรียนเสร็จแล้ว
                  </Badge>
                </div>
              )}
              
              {(selectedEvent.extendedProps.status === 'absent' || selectedEvent.extendedProps.status === 'leave-requested') && (
                <div className="pt-3 border-t">
                  <Badge className="w-full justify-center bg-red-600 hover:bg-red-700">
                    ลาเรียน
                  </Badge>
                  <p className="text-base text-center text-muted-foreground mt-2">
                    {selectedEvent.extendedProps.makeupScheduled 
                      ? `นัดเรียนชดเชย: ${new Date(selectedEvent.extendedProps.makeupDate!).toLocaleDateString('th-TH')} เวลา ${selectedEvent.extendedProps.makeupTime}`
                      : 'รอเจ้าหน้าที่นัดเรียนชดเชย'}
                  </p>

                  {/* ยกเลิกการลาได้เอง ถ้าเป็นใบที่แจ้งผ่านแอปเอง + ยังไม่ถูกนัดชดเชย
                      + ยังไม่ถึงวันเรียน (เงื่อนไขเดียวกับฝั่ง server) */}
                  {selectedEvent.extendedProps.status === 'leave-requested' &&
                   !selectedEvent.extendedProps.makeupScheduled &&
                   selectedEvent.extendedProps.makeupId &&
                   selectedEvent.extendedProps.makeupRequestedVia === 'liff' &&
                   new Date(selectedEvent.start) > new Date() && (
                    <Button
                      className="w-full mt-3"
                      variant="outline"
                      onClick={() => setConfirmCancelOpen(true)}
                    >
                      ยกเลิกการลา (กลับมาเรียนตามปกติ)
                    </Button>
                  )}
                </div>
              )}
              
              {/* Leave Request Button */}
              {selectedEvent.extendedProps.type === 'class' && 
               selectedEvent.extendedProps.status !== 'completed' &&
               selectedEvent.extendedProps.status !== 'absent' &&
               selectedEvent.extendedProps.status !== 'leave-requested' &&
               new Date(selectedEvent.start) > new Date() && (
                <div className="pt-3 border-t">
                  <Button 
                    className="w-full" 
                    variant="destructive"
                    onClick={() => handleLeaveRequest(selectedEvent)}
                  >
                    ขอลาเรียน
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm Leave Dialog */}
      <AlertDialog open={confirmLeaveOpen} onOpenChange={setConfirmLeaveOpen}>
        <AlertDialogContent className="max-w-[320px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              ยืนยันการขอลาเรียน
            </AlertDialogTitle>
          </AlertDialogHeader>
          <div className="space-y-2 text-sm text-muted-foreground">
            {selectedEvent && (
              <>
                <div>คุณต้องการขอลาเรียนสำหรับ:</div>
                <div className="bg-gray-50 p-3 rounded-md space-y-1 text-foreground">
                  <p className="font-medium">{selectedEvent.extendedProps.studentNickname || selectedEvent.extendedProps.studentName}</p>
                  <p className="text-sm">
                    คลาส: {selectedEvent.extendedProps.subjectName || selectedEvent.extendedProps.className}
                    {selectedEvent.extendedProps.sessionNumber && (
                      <span className="text-muted-foreground"> (ครั้งที่ {selectedEvent.extendedProps.sessionNumber})</span>
                    )}
                  </p>
                  <p className="text-sm">
                    วันที่: {selectedEvent.start.toLocaleDateString('th-TH', { 
                      weekday: 'long', 
                      year: 'numeric', 
                      month: 'long', 
                      day: 'numeric' 
                    })}
                  </p>
                  <p className="text-sm">
                    เวลา: {selectedEvent.start.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                  </p>
                </div>
                <div className="text-sm text-muted-foreground mt-3">
                  หลังจากยืนยันการลา ระบบจะแจ้งให้เจ้าหน้าที่นัดหมายวันเรียนชดเชยให้
                </div>
              </>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction 
              onClick={submitLeaveRequest}
              disabled={isSubmitting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  กำลังบันทึก...
                </>
              ) : (
                'ยืนยันการลา'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Cancel-Leave Dialog */}
      <AlertDialog open={confirmCancelOpen} onOpenChange={setConfirmCancelOpen}>
        <AlertDialogContent className="max-w-[320px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-amber-500" />
              ยกเลิกการลา
            </AlertDialogTitle>
          </AlertDialogHeader>
          <div className="space-y-2 text-base text-muted-foreground">
            {selectedEvent && (
              <>
                <div>ยกเลิกการลาของ:</div>
                <div className="bg-gray-50 p-3 rounded-md space-y-1 text-foreground">
                  <p className="font-medium">
                    {selectedEvent.extendedProps.studentNickname || selectedEvent.extendedProps.studentName}
                  </p>
                  <p className="text-base">
                    คลาส: {selectedEvent.extendedProps.subjectName || selectedEvent.extendedProps.className}
                    {selectedEvent.extendedProps.sessionNumber && (
                      <span className="text-muted-foreground"> (ครั้งที่ {selectedEvent.extendedProps.sessionNumber})</span>
                    )}
                  </p>
                  <p className="text-base">
                    วันที่: {selectedEvent.start.toLocaleDateString('th-TH', {
                      weekday: 'long',
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </p>
                </div>
                <div className="text-base text-muted-foreground mt-3">
                  นักเรียนจะกลับมาเรียนตามปกติในคาบนี้ และได้สิทธิ์ลาคืน 1 ครั้ง
                </div>
              </>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>ปิด</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancelLeave} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  กำลังยกเลิก...
                </>
              ) : (
                'ยืนยันยกเลิกการลา'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Loading Overlay */}
      {isSubmitting && (
        <PageLoading text="กำลังบันทึก..." />
      )}
    </div>
  )
}
