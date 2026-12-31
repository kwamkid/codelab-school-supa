// app/api/liff/courses/route.ts
// Courses of the family (progress, sessions, end date, unpaid balance) + their branches (phone, map, bank account).
// Identity from a verified LINE ID token, like every other LIFF route.

import { NextRequest, NextResponse } from 'next/server';
import { resolveLiffUser } from '@/lib/line/verify-liff-token';
import { getFamilyCourses } from '@/lib/supabase/services/liff-courses';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const user = await resolveLiffUser(request, await request.json());
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    return NextResponse.json({ success: true, ...(await getFamilyCourses(user.lineUserId)) });
  } catch (error: any) {
    console.error('[liff/courses] Error:', error);
    return NextResponse.json({ success: false, error: 'โหลดข้อมูลคอร์สไม่สำเร็จ' }, { status: 500 });
  }
}
