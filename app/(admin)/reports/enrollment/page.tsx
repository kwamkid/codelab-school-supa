'use client'
import { authFetch } from '@/lib/auth-fetch'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ParentBadge } from '@/components/ui/parent-badge'
import { usePagination } from '@/components/ui/pagination'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import {
  Users,
  UserPlus,
  TestTube,
  Footprints,
  Loader2,
  Filter,
  RefreshCw,
  Calendar,
  CreditCard,
  DollarSign,
  TrendingUp,
  Phone,
  Eye
} from 'lucide-react'
import { useBranch } from '@/contexts/BranchContext'
import Link from 'next/link'

// Default: last 7 days
const getDefault7Days = () => {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }))
  const today = now.toISOString().split('T')[0]
  const sevenDaysAgo = new Date(now)
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6)
  return { from: sevenDaysAgo.toISOString().split('T')[0], to: today }
}

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount)
}


interface EnrollmentStats {
  total: number
  fromTrial: number
  walkIn: number
  byPaymentStatus: {
    paid: number
    partial: number
    pending: number
  }
  byStatus: {
    active: number
    completed: number
    dropped: number
    transferred: number
  }
  totalRevenue: number
  paidRevenue: number
  pendingRevenue: number
  bySubject: Array<{
    subjectId: string
    subjectName: string
    total: number
    revenue: number
  }>
  byBranch: Array<{
    branchId: string
    branchName: string
    total: number
    fromTrial: number
    revenue: number
  }>
}

interface Enrollment {
  id: string
  student_name: string
  student_nickname: string | null
  class_name: string
  subject_name: string | null
  branch_name: string | null
  enrolled_at: string
  status: string
  payment_status: string
  final_price: number
  paid_amount: number
  from_trial: boolean
  parent_name: string | null
  parent_phone: string | null
}

export default function EnrollmentReportPage() {
  const { selectedBranchId } = useBranch()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<EnrollmentStats | null>(null)
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [total, setTotal] = useState(0)
  const {
    currentPage,
    pageSize,
    handlePageChange,
    handlePageSizeChange,
    resetPagination,
  } = usePagination(50)

  const [dateRange, setDateRange] = useState<{ from: string; to: string } | undefined>(getDefault7Days)
  const [subjectSortBy, setSubjectSortBy] = useState<'revenue' | 'students'>('revenue')

  const loadData = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (dateRange?.from) params.append('startDate', dateRange.from)
      if (dateRange?.to) params.append('endDate', dateRange.to)
      if (selectedBranchId) params.append('branchId', selectedBranchId)
      params.append('page', currentPage.toString())
      params.append('pageSize', pageSize.toString())

      const response = await authFetch(`/api/reports/enrollment?${params}`)
      const data = await response.json()

      if (data.success) {
        setStats(data.stats)
        setEnrollments(data.enrollments)
        setTotal(data.total)
      }
    } catch (error) {
      console.error('Error loading enrollment report:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [dateRange, selectedBranchId, currentPage, pageSize])

  const handleDateRangeChange = (range: { from: string; to: string } | undefined) => {
    setDateRange(range)
    resetPagination()
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800">กำลังเรียน</Badge>
      case 'completed':
        return <Badge className="bg-blue-100 text-blue-800">เรียนจบ</Badge>
      case 'dropped':
        return <Badge className="bg-red-100 text-red-800">ยกเลิก</Badge>
      case 'transferred':
        return <Badge className="bg-yellow-100 text-yellow-800">โอนย้าย</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getPaymentBadge = (status: string) => {
    switch (status) {
      case 'paid':
        return <Badge className="bg-green-100 text-green-800">ชำระแล้ว</Badge>
      case 'partial':
        return <Badge className="bg-yellow-100 text-yellow-800">ชำระบางส่วน</Badge>
      case 'pending':
        return <Badge className="bg-red-100 text-red-800">รอชำระ</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const enrollmentColumns: DataTableColumn<Enrollment>[] = [
    {
      key: 'enrolled_at',
      label: 'วันที่สมัคร',
      defaultWidth: 130,
      cellClassName: 'whitespace-nowrap',
      render: (e) => (
        <div className="flex items-center gap-1">
          <Calendar className="w-4 h-4 text-muted-foreground" />
          {new Date(e.enrolled_at).toLocaleDateString('th-TH')}
        </div>
      ),
    },
    {
      key: 'student',
      label: 'นักเรียน',
      defaultWidth: 200,
      alwaysVisible: true,
      render: (e) => (
        <>
          <div className="font-medium">{e.student_nickname || e.student_name}</div>
          {e.parent_name && (
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              ผู้ปกครอง: <ParentBadge name={e.parent_name} size="sm" />
            </div>
          )}
        </>
      ),
    },
    {
      key: 'class',
      label: 'คลาส',
      defaultWidth: 200,
      render: (e) => (
        <>
          <div>{e.class_name}</div>
          {e.subject_name && <div className="text-sm text-muted-foreground">{e.subject_name}</div>}
        </>
      ),
    },
    { key: 'branch', label: 'สาขา', defaultWidth: 120, render: (e) => e.branch_name || '-' },
    {
      key: 'source',
      label: 'ที่มา',
      defaultWidth: 110,
      render: (e) => e.from_trial ? (
        <Badge className="bg-cyan-100 text-cyan-800">
          <TestTube className="w-3 h-3 mr-1" />
          Trial
        </Badge>
      ) : (
        <Badge variant="outline">Walk-in</Badge>
      ),
    },
    { key: 'status', label: 'สถานะ', defaultWidth: 110, render: (e) => getStatusBadge(e.status) },
    { key: 'payment', label: 'การชำระเงิน', defaultWidth: 120, render: (e) => getPaymentBadge(e.payment_status) },
    {
      key: 'amount',
      label: 'ยอดเงิน',
      align: 'right',
      defaultWidth: 130,
      render: (e) => (
        <>
          <div className="num font-medium">{formatCurrency(e.final_price)}</div>
          {e.paid_amount > 0 && e.paid_amount < e.final_price && (
            <div className="num text-sm text-green-600">ชำระแล้ว {formatCurrency(e.paid_amount)}</div>
          )}
        </>
      ),
    },
    {
      key: 'actions',
      label: 'ดำเนินการ',
      defaultWidth: 110,
      stopPropagation: true,
      render: (e) => (
        <div className="flex items-center gap-2">
          {e.parent_phone && (
            <a href={`tel:${e.parent_phone}`}>
              <Button variant="ghost" size="sm">
                <Phone className="w-4 h-4" />
              </Button>
            </a>
          )}
          <Link href={`/enrollments/${e.id}`}>
            <Button variant="ghost" size="sm">
              <Eye className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-3xl font-bold flex items-center gap-2">
          <UserPlus className="w-8 h-8" />
          รายงานการสมัครเรียน (Enrollment)
        </h1>
        <p className="text-muted-foreground mt-2">
          สรุปข้อมูลการสมัครเรียนและรายได้
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Filter className="w-4 h-4" />
              ช่วงเวลา
            </div>
            <DateRangePicker
              value={dateRange}
              onChange={handleDateRangeChange}
              placeholder="เลือกช่วงวันที่"
              className="w-full sm:w-auto sm:min-w-[300px]"
            />
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Users className="w-4 h-4" />
                สมัครเรียนทั้งหมด
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-3xl font-bold">{stats.total}</div>
              <p className="text-xs text-muted-foreground mt-1">คน</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2 text-cyan-600">
                <TestTube className="w-4 h-4" />
                จาก Trial
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-3xl font-bold text-cyan-600">{stats.fromTrial}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.total > 0 ? Math.round((stats.fromTrial / stats.total) * 100) : 0}% ของทั้งหมด
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2 text-orange-600">
                <Footprints className="w-4 h-4" />
                Walk-in / Direct
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-3xl font-bold text-orange-600">{stats.walkIn}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.total > 0 ? Math.round((stats.walkIn / stats.total) * 100) : 0}% ของทั้งหมด
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2 text-green-600">
                <DollarSign className="w-4 h-4" />
                รายได้รวม
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(stats.totalRevenue)}</div>
              <p className="text-xs text-muted-foreground mt-1">
                ชำระแล้ว {formatCurrency(stats.paidRevenue)}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Revenue & Payment Stats */}
      {stats && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Payment Status */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="w-5 h-5" />
                สถานะการชำระเงิน
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-green-500" />
                    <span>ชำระแล้ว</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-medium">{stats.byPaymentStatus.paid} คน</span>
                    <span className="text-sm text-muted-foreground">
                      {stats.total > 0 ? Math.round((stats.byPaymentStatus.paid / stats.total) * 100) : 0}%
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-yellow-500" />
                    <span>ชำระบางส่วน</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-medium">{stats.byPaymentStatus.partial} คน</span>
                    <span className="text-sm text-muted-foreground">
                      {stats.total > 0 ? Math.round((stats.byPaymentStatus.partial / stats.total) * 100) : 0}%
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-red-500" />
                    <span>รอชำระ</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-medium">{stats.byPaymentStatus.pending} คน</span>
                    <span className="text-sm text-muted-foreground">
                      {stats.total > 0 ? Math.round((stats.byPaymentStatus.pending / stats.total) * 100) : 0}%
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">ยอดค้างชำระ</span>
                    <span className="font-medium text-red-600">{formatCurrency(stats.pendingRevenue)}</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* By Branch */}
          <Card>
            <CardHeader>
              <CardTitle>แยกตามสาขา</CardTitle>
              <CardDescription>จำนวนการสมัครและรายได้</CardDescription>
            </CardHeader>
            <CardContent>
              {stats.byBranch.length > 0 ? (
                <div className="space-y-3">
                  {stats.byBranch.map((branch) => (
                    <div key={branch.branchId} className="flex items-center justify-between">
                      <div>
                        <span className="font-medium">{branch.branchName}</span>
                        <div className="text-xs text-muted-foreground">
                          {branch.fromTrial} จาก Trial
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">{branch.total} คน</div>
                        <div className="text-xs text-green-600">{formatCurrency(branch.revenue)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-4">ไม่มีข้อมูล</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* By Subject */}
      {stats && stats.bySubject.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  แยกตามวิชา
                </CardTitle>
                <CardDescription>
                  {subjectSortBy === 'revenue' ? 'เรียงตามรายได้สูงสุด' : 'เรียงตามจำนวนนักเรียน'}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  variant={subjectSortBy === 'revenue' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSubjectSortBy('revenue')}
                >
                  <DollarSign className="w-4 h-4 mr-1" />
                  รายได้
                </Button>
                <Button
                  variant={subjectSortBy === 'students' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSubjectSortBy('students')}
                >
                  <Users className="w-4 h-4 mr-1" />
                  จำนวนคน
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...stats.bySubject]
                .sort((a, b) => subjectSortBy === 'revenue' ? b.revenue - a.revenue : b.total - a.total)
                .map((subject, index) => {
                  // Subject colors array
                  const colors = [
                    { bg: 'bg-gradient-to-br from-green-500 to-green-600', text: 'text-white', badge: 'bg-green-700' },
                    { bg: 'bg-gradient-to-br from-blue-500 to-blue-600', text: 'text-white', badge: 'bg-blue-700' },
                    { bg: 'bg-gradient-to-br from-purple-500 to-purple-600', text: 'text-white', badge: 'bg-purple-700' },
                    { bg: 'bg-gradient-to-br from-orange-500 to-orange-600', text: 'text-white', badge: 'bg-orange-700' },
                    { bg: 'bg-gradient-to-br from-pink-500 to-pink-600', text: 'text-white', badge: 'bg-pink-700' },
                    { bg: 'bg-gradient-to-br from-cyan-500 to-cyan-600', text: 'text-white', badge: 'bg-cyan-700' },
                    { bg: 'bg-gradient-to-br from-amber-500 to-amber-600', text: 'text-white', badge: 'bg-amber-700' },
                    { bg: 'bg-gradient-to-br from-indigo-500 to-indigo-600', text: 'text-white', badge: 'bg-indigo-700' },
                  ]
                  const color = colors[index % colors.length]
                  const maxValue = subjectSortBy === 'revenue'
                    ? Math.max(...stats.bySubject.map(s => s.revenue))
                    : Math.max(...stats.bySubject.map(s => s.total))
                  const currentValue = subjectSortBy === 'revenue' ? subject.revenue : subject.total
                  const progressPercent = maxValue > 0 ? (currentValue / maxValue) * 100 : 0

                  return (
                    <div
                      key={subject.subjectId}
                      className={`p-4 rounded-lg ${color.bg} ${color.text} shadow-md relative overflow-hidden`}
                    >
                      {/* Rank badge */}
                      {index < 3 && (
                        <div className={`absolute top-2 right-2 w-6 h-6 rounded-full ${color.badge} flex items-center justify-center text-xs font-bold`}>
                          {index + 1}
                        </div>
                      )}

                      <div className="font-semibold text-lg mb-3">{subject.subjectName}</div>

                      {/* Progress bar */}
                      <div className="w-full h-1.5 bg-white/30 rounded-full mb-3">
                        <div
                          className="h-full bg-white rounded-full transition-all duration-500"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>

                      <div className="flex justify-between items-end">
                        <div>
                          <div className="text-xl sm:text-3xl font-bold">{subject.total}</div>
                          <div className="text-xs opacity-80">คน</div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-bold">{formatCurrency(subject.revenue)}</div>
                          <div className="text-xs opacity-80">รายได้</div>
                        </div>
                      </div>
                    </div>
                  )
                })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Enrollments Table */}
      <Card>
        <CardHeader>
          <CardTitle>รายการสมัครเรียน</CardTitle>
          <CardDescription>
            แสดง {enrollments.length} รายการจากทั้งหมด {total} รายการ
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            storageKey="rpt-enrollment-list"
            columns={enrollmentColumns}
            data={enrollments}
            getRowId={(e) => e.id}
            loading={loading}
            emptyMessage="ไม่พบข้อมูล"
            serverPaging={{
              page: currentPage,
              pageSize,
              totalRecords: total,
              onPageChange: handlePageChange,
              onPageSizeChange: handlePageSizeChange,
            }}
          />
        </CardContent>
      </Card>
    </div>
  )
}
