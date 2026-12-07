'use client'

// Row actions of the trips list. super_admin → "⋯" menu (copy link · edit · delete);
// everyone else → just the copy-link icon.

import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Link2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { useAuth } from '@/hooks/useSupabaseAuth'
import { authFetch } from '@/lib/auth-fetch'
import { TripLinkButton, tripFormUrl } from '@/components/vex/trips/trip-link-button'

/** Ask, then DELETE the trip. Returns true when deleted. Shared by the list and the detail page. */
export function useDeleteTrip() {
  const confirm = useConfirm()
  return async (trip: { id: string; name: string }) => {
    if (!(await confirm({ title: `ลบทริป “${trip.name}”?`, description: 'ข้อมูลผู้ลงทะเบียน พาสปอร์ต และการโอนของทริปนี้จะถูกลบทั้งหมด', destructive: true, confirmText: 'ลบทริป' }))) return false
    const res = await authFetch(`/api/admin/vex/trips/${trip.id}`, { method: 'DELETE' })
    if (!res.ok) {
      toast.error((await res.json().catch(() => null))?.error || 'ลบไม่สำเร็จ')
      return false
    }
    toast.success('ลบทริปแล้ว')
    return true
  }
}

export function TripRowActions({ trip, onDeleted }: { trip: { id: string; name: string }; onDeleted: () => void }) {
  const router = useRouter()
  const { isSuperAdmin } = useAuth()
  const deleteTrip = useDeleteTrip()
  if (!isSuperAdmin()) return <TripLinkButton tripId={trip.id} variant="outline" compact />

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tripFormUrl(trip.id))
      toast.success('คัดลอกลิงก์ฟอร์มแล้ว — วางในไลน์กรุ๊ปได้เลย')
    } catch {
      toast.error('คัดลอกไม่สำเร็จ')
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="เปิดเมนู"><MoreHorizontal className="h-5 w-5" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={copy}><Link2 className="mr-2 h-4 w-4" />คัดลอกลิงก์ฟอร์ม</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push(`/vexteam/trips/${trip.id}?tab=settings`)}><Pencil className="mr-2 h-4 w-4" />แก้ไข</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-red-600 focus:text-red-600" onSelect={async () => { if (await deleteTrip(trip)) onDeleted() }}>
          <Trash2 className="mr-2 h-4 w-4" />ลบทริป
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
