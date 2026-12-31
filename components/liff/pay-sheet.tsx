'use client'

// "แจ้งโอน": what is still owed for one course, the branch's bank accounts, slip sent in the LINE chat.

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CopyButton } from '@/components/ui/copy-button'
import { useLiff } from '@/components/liff/liff-provider'
import { LineButton } from '@/components/liff/parts'
import { openOaChat } from '@/lib/line/oa-chat'
import { kidName } from '@/lib/line/kid-name'
import { formatNumber } from '@/lib/format'
import type { FamilyBranch, FamilyCourse } from '@/lib/supabase/services/liff-courses'

export function PaySheet({ course, branches, onClose }: { course: FamilyCourse | null; branches: FamilyBranch[]; onClose: () => void }) {
  const { liff } = useLiff()
  const branch = branches.find((b) => b.id === course?.branchId)
  return (
    <Dialog open={!!course} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>แจ้งโอนค่าเรียน</DialogTitle>
          <DialogDescription className="sr-only">ยอดค้าง บัญชีของสาขา และส่งสลิปทาง LINE</DialogDescription>
        </DialogHeader>
        {course && (
          <div className="space-y-4 text-base">
            <div>
              <p className="text-muted-foreground">ยอดค้าง {course.subjectName} · {kidName(course.studentName)}</p>
              <p className="liff-amount">{formatNumber(course.unpaid)} บาท</p>
            </div>
            {branch?.accounts.length ? (
              <div className="divide-y divide-border">
                {branch.accounts.map((a) => (
                  <div key={a.accountNumber} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-muted-foreground">{a.bankName}</p>
                      <p className="num text-lg font-bold">{a.accountNumber}</p>
                      <p className="text-muted-foreground">{a.accountName}</p>
                    </div>
                    <CopyButton text={a.accountNumber.replace(/\D/g, '')} size="default" variant="secondary" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-foreground/5 px-4 py-3">ขอเลขบัญชีของสาขา{branch ? branch.name : ''}ได้ในแชท LINE</p>
            )}
            <LineButton onClick={() => openOaChat(liff, `แจ้งโอนค่าเรียน ${course.subjectName} ของ${kidName(course.studentName)} ยอด ${formatNumber(course.unpaid)} บาท${course.branchName ? ` (${course.branchName})` : ''} แนบสลิปด้านล่างค่ะ`)}>
              ส่งสลิปทาง LINE
            </LineButton>
            <p className="text-center text-muted-foreground">แอดมินตรวจแล้ว ยอดค้างจะหายไปเอง</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
