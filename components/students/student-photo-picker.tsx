'use client'

// components/students/student-photo-picker.tsx — take / pick / remove a student's
// photo (owner 9 Dec 2026). Photos are private: uploaded to the `student-photos`
// bucket through /api/admin/students/[id]/photo; shown via signed URLs
// (lib/student-photos.ts). Used in the student edit form, the quick "ถ่ายรูป"
// dialog on /students, the dashboard photo-todo card and StudentPhotoNudge.
//
//   <StudentPhotoPicker studentId photo={student.profileImage} name onChange={(path) => …} />
//   <StudentPhotoDialog open onOpenChange student={{ id, name, nickname, profileImage }} />

import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Loader2, Trash2, User } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { resizeImageToJpeg } from '@/lib/utils/image'
import { removeStudentPhoto, uploadStudentPhoto, useStudentPhotoUrl } from '@/lib/student-photos'
import { cn } from '@/lib/utils'

const MAX_PX = 800

/** <img> for a profile_image value (storage path or legacy URL) with an icon fallback. */
export function StudentPhotoImg({ photo, alt, className, iconClassName }: {
  photo?: string | null
  alt: string
  className?: string
  iconClassName?: string
}) {
  const url = useStudentPhotoUrl(photo)
  if (!url) {
    return (
      <div className={cn('flex shrink-0 items-center justify-center bg-gray-100 text-gray-400', className)}>
        <User className={cn('h-1/2 w-1/2', iconClassName)} />
      </div>
    )
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={cn('shrink-0 object-cover', className)} />
}

export function StudentPhotoPicker({ studentId, photo, name, onChange, className }: {
  studentId: string
  photo?: string | null
  name?: string
  /** new storage path, or null after remove */
  onChange?: (path: string | null) => void
  className?: string
}) {
  const confirm = useConfirm()
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const [current, setCurrent] = useState<string | null>(photo || null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null)
  const storedUrl = useStudentPhotoUrl(current)
  const shown = preview || storedUrl

  useEffect(() => setCurrent(photo || null), [photo])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || busyRef.current) return
    busyRef.current = true
    setBusy('upload')
    try {
      const jpeg = await resizeImageToJpeg(file, MAX_PX, 0.85)
      setPreview(URL.createObjectURL(jpeg)) // optimistic
      const { path } = await uploadStudentPhoto(studentId, jpeg)
      setCurrent(path)
      onChange?.(path)
      toast.success('บันทึกรูปแล้ว')
    } catch (err: any) {
      setPreview(null)
      toast.error(err?.message || 'อัปโหลดรูปไม่สำเร็จ')
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  const onRemove = async () => {
    if (busyRef.current) return
    const ok = await confirm({ title: 'ลบรูปนักเรียนนี้?', description: 'รูปจะถูกลบออกจากระบบถาวร', destructive: true, confirmText: 'ลบรูป' })
    if (!ok) return
    busyRef.current = true
    setBusy('remove')
    try {
      await removeStudentPhoto(studentId)
      setPreview(null)
      setCurrent(null)
      onChange?.(null)
      toast.success('ลบรูปแล้ว')
    } catch (err: any) {
      toast.error(err?.message || 'ลบรูปไม่สำเร็จ')
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  return (
    <div className={cn('flex flex-col items-center gap-4 sm:flex-row sm:items-center', className)}>
      <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-2xl bg-gray-100">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt={name || 'รูปนักเรียน'} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-gray-400">
            <User className="h-14 w-14" />
          </div>
        )}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
          <Button type="button" onClick={() => cameraRef.current?.click()} disabled={!!busy}>
            <Camera className="mr-2 h-4 w-4" />ถ่ายรูป
          </Button>
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={!!busy}>
            <ImagePlus className="mr-2 h-4 w-4" />เลือกรูป
          </Button>
          {current && (
            <Button type="button" variant="outline" className="text-red-600 hover:text-red-700" onClick={onRemove} disabled={!!busy}>
              <Trash2 className="mr-2 h-4 w-4" />ลบรูป
            </Button>
          )}
        </div>
        <p className="text-center text-sm text-gray-500 sm:text-left">รูปเก็บแบบส่วนตัว เปิดดูได้เฉพาะทีมงานที่ล็อกอิน</p>
      </div>
      {/* the one allowed native control: hidden file inputs behind the buttons */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
    </div>
  )
}

export interface PhotoDialogStudent {
  id: string
  name: string
  nickname?: string | null
  profileImage?: string | null
}

/** Small dialog around the picker — quick capture from lists. */
export function StudentPhotoDialog({ student, open, onOpenChange, onChange }: {
  student: PhotoDialogStudent | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onChange?: (path: string | null) => void
}) {
  return (
    <Dialog open={open && !!student} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>รูปของ {student?.nickname?.trim() || student?.name}</DialogTitle>
          <DialogDescription>{student?.name}</DialogDescription>
        </DialogHeader>
        {student && (
          <StudentPhotoPicker
            key={student.id}
            studentId={student.id}
            photo={student.profileImage}
            name={student.name}
            onChange={onChange}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
