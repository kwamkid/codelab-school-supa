'use client'

// ลาและชดเชย in admin test mode — same MakeupView as /liff/makeup, data from the admin test route.
import { useRouter } from 'next/navigation'
import { MakeupView } from '@/components/liff/makeup/makeup-view'
import { LEAVE_TEST_KEY, leaveTestCall } from '../call'

export default function Page() {
  const router = useRouter()
  return <MakeupView call={leaveTestCall} userKey={LEAVE_TEST_KEY} onBack={() => router.push('/form-test/leave')} />
}
