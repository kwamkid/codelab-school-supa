// Browser calls of the leave-request test pages → guarded admin test route (same payloads as /api/liff/<route>).
import { formTestCall } from '@/lib/form-test-client'

export const leaveTestCall = (route: string, body: Record<string, any>) =>
  formTestCall<any>('/api/admin/makeup/test', { ...body, action: route })

/** cache key of the shared views — never a real LINE id */
export const LEAVE_TEST_KEY = 'form-test'
