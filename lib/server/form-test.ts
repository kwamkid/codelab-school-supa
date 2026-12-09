// Admin test mode for parent forms — ONE pattern for every form (owner 2026-12-10).
// Every parent-facing form (LIFF) must be testable by staff before it goes out: fill it for real,
// send it, see it on the admin side, export it — without a LINE account mapped to a real family.
//
// How a form plugs in:
//  ข้อ 1) server: the form's data layer takes an "actor" = parent (LINE id) | FormTestActor;
//          test rows are written with is_test = true (+ parent_id = admin id where a parent id is needed)
//  ข้อ 2) route: /api/admin/<form>/test → requireFormTester(request) → same functions as the LIFF route
//  ข้อ 3) admin page: <FormTestFrame> (components/ui/form-test-frame.tsx) renders the SAME form component
//  ข้อ 4) admin lists/counts/badges skip is_test; a "ข้อมูลทดสอบ" filter shows them; exports include them
//          only when that filter is on; a clear button deletes them (clear<Form>TestData)

import { requireAdmin } from '@/lib/vex/api'

export interface FormTestActor {
  testAdminId: string
  adminName: string
}

/** Staff who may manage forms (super_admin / branch_admin) → test actor; actor null = reply with status/error. */
export async function requireFormTester(request: Request): Promise<{ actor: FormTestActor | null; status: number; error: string }> {
  const admin = await requireAdmin(request)
  if (!admin.ok || !admin.adminId) return { actor: null, status: admin.status || 401, error: admin.error || 'Unauthorized' }
  return { actor: { testAdminId: admin.adminId, adminName: admin.name || 'แอดมิน' }, status: 200, error: '' }
}
