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
import { forStaff, said, tr } from '@/lib/i18n/parent'

export function PaySheet({ course, branches, onClose }: { course: FamilyCourse | null; branches: FamilyBranch[]; onClose: () => void }) {
  const { liff } = useLiff()
  const branch = branches.find((b) => b.id === course?.branchId)
  return (
    <Dialog open={!!course} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tr('แจ้งโอนค่าเรียน')}</DialogTitle>
          <DialogDescription className="sr-only">{tr('ยอดค้าง บัญชีของสาขา และส่งสลิปทาง LINE')}</DialogDescription>
        </DialogHeader>
        {course && (
          <div className="space-y-4 text-base">
            <div>
              <p className="text-muted-foreground">{tr('ยอดค้าง {0} · {1}', course.subjectName, kidName(course.studentName))}</p>
              <p className="liff-amount">{tr('{0} บาท', formatNumber(course.unpaid))}</p>
            </div>
            {branch?.accounts.length ? (
              <div className="divide-y divide-border">
                {branch.accounts.map((a) => (
                  <div key={a.accountNumber} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-muted-foreground">{said(a.bankName)}</p>
                      <p className="num text-lg font-bold">{a.accountNumber}</p>
                      <p className="text-muted-foreground">{a.accountName}</p>
                    </div>
                    <CopyButton text={a.accountNumber.replace(/\D/g, '')} size="default" variant="secondary" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-foreground/5 px-4 py-3">{tr('ขอเลขบัญชีของสาขา{0}ได้ในแชท LINE', branch ? branch.name : '')}</p>
            )}
            <LineButton onClick={() => openOaChat(liff, forStaff(() => tr('แจ้งโอนค่าเรียน {0} ของ{1} ยอด {2} บาท{3} แนบสลิปด้านล่างค่ะ', course.subjectName, kidName(course.studentName), formatNumber(course.unpaid), course.branchName ? ` (${course.branchName})` : '')))}>
              {tr('ส่งสลิปทาง LINE')}
            </LineButton>
            <p className="text-center text-muted-foreground">{tr('แอดมินตรวจแล้ว ยอดค้างจะหายไปเอง')}</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
