'use client'

// ยอดที่ยังไม่ได้ลง (super_admin เท่านั้น) — การลงทะเบียนที่เงินยังบันทึกไม่ครบ
//  • "ยังไม่ได้ลงยอด" = สถานะชำระแล้ว (มีวันที่จ่าย/วิธีจ่าย) แต่ยอดรับน้อยกว่าราคาคอร์ส —
//    ส่วนใหญ่เป็นข้อมูลก่อนมีระบบบันทึกรับเงิน (payment_transactions)
//  • "ค้างชำระ" = ยังจ่ายไม่ครบจริง
// แสดงว่าลงทะเบียน/จ่ายเมื่อไหร่ คอร์สไหน เรียนไปกี่ครั้งแล้ว จบเมื่อไหร่ — คลิกแถวเพื่อไปแก้ที่หน้าการลงทะเบียน
// ข้อมูลจาก RPC get_payment_gaps ผ่าน /api/admin/reports/payment-gaps

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileWarning, RefreshCw } from 'lucide-react'
import { useAdminJson } from '@/hooks/useAdminJson'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { useIsAppShell } from '@/hooks/useMediaQuery'
import { RoleGate } from '@/components/auth/role-gate'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { FormSelect } from '@/components/ui/form-select'
import { SearchInput } from '@/components/ui/search-input'
import { StatusFilterTabs } from '@/components/ui/status-filter-tabs'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { PageLoading } from '@/components/ui/loading'
import { LoadingOverlay } from '@/components/ui/loading-overlay'
import { METHOD_LABEL, PaymentGapsPhone, ProgressCell, type GapRow, type GapTab } from '@/components/reports/payment-gaps-phone'
import { bangkokToday, formatBaht, thaiDateLabel, thaiMonthLabel } from '@/lib/format'
import { cn } from '@/lib/utils'

const UNRECORDED_NOTE = (
  <>
    รายการเหล่านี้ติดสถานะ <b>ชำระแล้ว</b> มีวันที่จ่ายและวิธีจ่าย แต่ยอดรับในระบบน้อยกว่าราคาคอร์ส (ส่วนใหญ่เป็น 0 และไม่มีรายการรับเงิน)
    มักเป็นข้อมูลสมัยก่อนมีระบบบันทึกรับเงิน — ถ้าลูกค้าจ่ายครบจริง ให้เพิ่มรายการรับเงินในหน้าการลงทะเบียน ถ้ายังไม่ได้จ่าย ให้เปลี่ยนเป็นค้างชำระ
  </>
)

export default function PaymentGapsPage() {
  return (
    <RoleGate roles={['super_admin']}>
      <PaymentGaps />
    </RoleGate>
  )
}

function PaymentGaps() {
  usePageRefresh()
  const isPhone = useIsAppShell()
  const router = useRouter()
  const { data, loading, reload } = useAdminJson<{ rows: GapRow[] }>('/api/admin/reports/payment-gaps')
  const rows = useMemo(() => data?.rows ?? [], [data])
  const [tab, setTab] = useState<GapTab>('unrecorded')
  const [branch, setBranch] = useState('all')
  const [search, setSearch] = useState('')

  // วันนี้ตามเวลาไทย (ตรงกับ sessionsDone ที่ server นับ) — ไม่ใช้เวลาเครื่องผู้ใช้
  const today = useMemo(() => bangkokToday(), [])

  const branchOptions = useMemo(() => {
    const map = new Map<string, string>()
    rows.forEach((r) => map.set(r.branchId, r.branchName))
    return [{ value: 'all', label: 'ทุกสาขา' }, ...Array.from(map, ([value, label]) => ({ value, label }))]
  }, [rows])

  // กรองสาขา + ค้นหาก่อน แล้วค่อยนับแต่ละแท็บ
  const base = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (branch !== 'all' && r.branchId !== branch) return false
      if (!q) return true
      return [r.studentName, r.studentNickname, r.parentName, r.parentPhone, r.subject, r.classCode]
        .some((v) => v && v.toLowerCase().includes(q))
    })
  }, [rows, branch, search])

  const stat = (kind: GapRow['kind'] | 'all') => {
    const list = kind === 'all' ? base : base.filter((r) => r.kind === kind)
    return { count: list.length, sum: list.reduce((a, r) => a + Number(r.gap), 0) }
  }
  const sUnrec = stat('unrecorded'), sUnpaid = stat('unpaid'), sAll = stat('all')

  const list = useMemo(() => (tab === 'all' ? base : base.filter((r) => r.kind === tab)), [base, tab])

  // สรุปตามเดือนที่ลงทะเบียน (ของแท็บที่เลือก)
  const byMonth = useMemo(() => {
    const map = new Map<string, { count: number; sum: number }>()
    for (const r of list) {
      const m = r.enrolledAt.slice(0, 7)
      const x = map.get(m) ?? { count: 0, sum: 0 }
      x.count += 1
      x.sum += Number(r.gap)
      map.set(m, x)
    }
    return Array.from(map, ([m, v]) => ({ m, ...v })).sort((a, b) => b.m.localeCompare(a.m))
  }, [list])

  const columns: DataTableColumn<GapRow>[] = [
    {
      key: 'student', label: 'นักเรียน', defaultWidth: 200, alwaysVisible: true,
      sortValue: (r) => r.studentNickname || r.studentName,
      render: (r) => (
        <>
          <div className="font-medium">{r.studentNickname || r.studentName}</div>
          {r.studentNickname && r.studentNickname !== r.studentName && (
            <div className="text-gray-500">{r.studentName}</div>
          )}
          <div className="text-gray-500">{r.parentName || '—'}{r.parentPhone && ` · ${r.parentPhone}`}</div>
        </>
      ),
    },
    { key: 'branch', label: 'สาขา', defaultWidth: 120, sortValue: (r) => r.branchName, render: (r) => <span className="whitespace-nowrap">{r.branchName}</span> },
    {
      key: 'subject', label: 'คอร์ส', defaultWidth: 200, sortValue: (r) => r.subject,
      render: (r) => (
        <>
          <div>{r.subject}</div>
          <div className="text-gray-500">{r.classCode}</div>
        </>
      ),
    },
    { key: 'enrolled', label: 'ลงทะเบียน', defaultWidth: 120, sortValue: (r) => r.enrolledAt, render: (r) => <span className="whitespace-nowrap num">{thaiDateLabel(r.enrolledAt)}</span> },
    {
      key: 'paid', label: 'วันที่จ่าย', defaultWidth: 120, sortValue: (r) => r.paidDate,
      render: (r) => (
        <div className="whitespace-nowrap num">
          <div>{thaiDateLabel(r.paidDate)}</div>
          {r.paymentMethod && <div className="text-gray-500">{METHOD_LABEL[r.paymentMethod] ?? r.paymentMethod}</div>}
        </div>
      ),
    },
    {
      key: 'gap', label: 'ยอด', defaultWidth: 200, sortValue: (r) => Number(r.gap),
      render: (r) => (
        <div className="num">
          <div className="font-medium text-orange-600">ขาด {formatBaht(r.gap)}</div>
          <div className="text-gray-500">ราคา {formatBaht(r.finalPrice)} · ลงแล้ว {formatBaht(r.paidAmount)}</div>
          <div className="text-gray-500">รายการรับเงิน {r.transactions} รายการ</div>
        </div>
      ),
    },
    {
      key: 'progress', label: 'เรียนไปแล้ว', defaultWidth: 180,
      sortValue: (r) => (r.sessionsTotal ? r.sessionsDone / r.sessionsTotal : 0),
      render: (r) => <ProgressCell row={r} today={today} />,
    },
    {
      key: 'end', label: 'จบคอร์ส', defaultWidth: 120, sortValue: (r) => r.classEnd,
      render: (r) => (
        <div className="whitespace-nowrap num">
          <div>{thaiDateLabel(r.classEnd)}</div>
          <div className="text-gray-500">เริ่ม {thaiDateLabel(r.classStart)}</div>
        </div>
      ),
    },
  ]

  if (loading && !data) return <PageLoading />

  return (
    <div className="lg:p-6 text-base relative min-w-0">
      <LoadingOverlay show={loading && !!data} />
      <PageHeader
        className="hidden lg:flex"
        title="ยอดที่ยังไม่ได้ลง"
        backHref="/reports/business"
        icon={FileWarning}
        iconColor="text-orange-500"
        description="การลงทะเบียนที่ยอดเงินในระบบยังไม่ครบราคาคอร์ส · คลิกแถวเพื่อไปแก้ที่หน้าการลงทะเบียน"
        action={
          <Button variant="outline" onClick={reload} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> รีเฟรช
          </Button>
        }
      />

      {isPhone ? (
        <PaymentGapsPhone
          rows={list} today={today} tab={tab} onTab={setTab}
          stats={{ unrecorded: sUnrec, unpaid: sUnpaid, all: sAll }}
          branch={branch} onBranch={setBranch} branchOptions={branchOptions}
          search={search} onSearch={setSearch} byMonth={byMonth}
          note={tab === 'unrecorded' && <p>{UNRECORDED_NOTE}</p>}
        />
      ) : (
      <div className="space-y-5 min-w-0">
        <StatusFilterTabs
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
          tabs={[
            {
              value: 'unrecorded', label: 'ยังไม่ได้ลงยอด', count: sUnrec.count, always: true,
              subtitle: formatBaht(sUnrec.sum),
              activeBg: 'bg-orange-500', inactiveBg: 'bg-orange-50', inactiveLabel: 'text-orange-600', inactiveCount: 'text-orange-700',
            },
            {
              value: 'unpaid', label: 'ค้างชำระ', count: sUnpaid.count, always: true,
              subtitle: formatBaht(sUnpaid.sum),
              activeBg: 'bg-red-500', inactiveBg: 'bg-red-50', inactiveLabel: 'text-red-600', inactiveCount: 'text-red-700',
            },
            {
              value: 'all', label: 'ทั้งหมด', count: sAll.count, always: true, separatorBefore: true,
              subtitle: formatBaht(sAll.sum),
              activeBg: 'bg-indigo-500', inactiveBg: 'bg-indigo-50', inactiveLabel: 'text-indigo-600', inactiveCount: 'text-indigo-700',
            },
          ]}
        />

        {tab === 'unrecorded' && (
          <p className="text-gray-600 max-w-4xl">
            {UNRECORDED_NOTE}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <FormSelect value={branch} onValueChange={setBranch} options={branchOptions} className="w-[200px]" />
          <SearchInput value={search} onChange={setSearch} placeholder="ค้นหาชื่อนักเรียน ผู้ปกครอง เบอร์ หรือคอร์ส" className="w-full sm:w-[360px]" />
        </div>

        {byMonth.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {byMonth.map((x) => (
              <span key={x.m} className="num rounded-lg bg-gray-100 px-3 py-1.5">
                ลงทะเบียน {thaiMonthLabel(x.m)}: <b>{x.count}</b> รายการ · {formatBaht(x.sum)}
              </span>
            ))}
          </div>
        )}

        {list.length === 0 ? (
          <EmptyState icon={FileWarning} title="ไม่มีรายการ" description="ยอดเงินของทุกการลงทะเบียนในกลุ่มนี้ครบแล้ว" />
        ) : (
          <DataTable
            storageKey="rpt-payment-gaps"
            columns={columns}
            data={list}
            getRowId={(r) => r.id}
            onRowClick={(r) => router.push(`/enrollments/${r.id}`)}
          />
        )}
      </div>
      )}
    </div>
  )
}
