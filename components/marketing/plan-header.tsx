'use client'

// Header shared by the plan list and each plan

import Link from 'next/link'
import { CalendarDays, CalendarHeart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'

export function PlanHeader({ backHref }: { backHref?: string }) {
  return (
    <PageHeader
      title="แผนการตลาด"
      icon={CalendarHeart}
      iconColor="text-orange-500"
      description="แผนกิจกรรมและโปรโมตตามวันสำคัญ"
      backHref={backHref}
      action={
        <Button asChild variant="outline">
          <Link href="/marketing/calendar"><CalendarDays className="h-4 w-4" /> ปฏิทินคอนเทนต์</Link>
        </Button>
      }
    />
  )
}
