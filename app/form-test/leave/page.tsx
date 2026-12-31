'use client'

// แจ้งลา in admin test mode — same ScheduleView as /liff/schedule, data from the admin test route.
import { ScheduleView } from '@/components/liff/schedule/schedule-view'
import { LEAVE_TEST_KEY, leaveTestCall } from './call'

export default function Page() {
  return <ScheduleView call={leaveTestCall} userKey={LEAVE_TEST_KEY} onProfile={() => {}} makeupHref="/form-test/leave/makeup" />
}
