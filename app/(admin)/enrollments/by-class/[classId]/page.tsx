'use client';

import { allergyText } from '@/lib/allergy';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Enrollment, Class, Student, Parent } from '@/types/models';
import { getEnrollmentsByClass } from '@/lib/services/enrollments';
import { getClass } from '@/lib/services/classes';
import { getParent, getStudent } from '@/lib/services/parents';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Section } from '@/components/ui/section';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { 
  Users, 
  Search,
  Phone,
  Mail,
  Download,
  Printer,
  UserCheck,
  AlertCircle,
  MoreVertical
} from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/page-header';
import { toast } from 'sonner';
import { SectionLoading } from '@/components/ui/loading';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { calculateAge } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useBranch } from '@/contexts/BranchContext';
import { PermissionGuard } from '@/components/auth/permission-guard';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ClassRosterPhone } from '@/components/enrollments/class-roster-phone';
import { useIsAppShell } from '@/hooks/useMediaQuery';
import { usePageRefresh } from '@/hooks/usePageRefresh';

interface StudentWithParent extends Student {
  parent?: Parent;
  enrollment?: Enrollment;
}

export default function EnrollmentsByClassPage() {
  const params = useParams();
  const router = useRouter();
  const classId = params.classId as string;
  const { canViewBranch } = useBranch();
  const isPhone = useIsAppShell();
  
  const [classData, setClassData] = useState<Class | null>(null);
  const [students, setStudents] = useState<StudentWithParent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (classId) {
      loadData();
    }
  }, [classId]);

  const loadData = async () => {
    try {
      // Load class data
      const cls = await getClass(classId);
      if (!cls) {
        toast.error('ไม่พบข้อมูลคลาส');
        router.push('/classes');
        return;
      }
      
      // Check if user can view this class's branch
      if (!canViewBranch(cls.branchId)) {
        toast.error('คุณไม่มีสิทธิ์ดูข้อมูลคลาสนี้');
        router.push('/classes');
        return;
      }
      
      setClassData(cls);

      // Load enrollments
      const enrollments = await getEnrollmentsByClass(classId);
      
      // Load student and parent data for each enrollment
      const studentsData: StudentWithParent[] = await Promise.all(
        enrollments.map(async (enrollment) => {
          const [student, parent] = await Promise.all([
            getStudent(enrollment.parentId, enrollment.studentId),
            getParent(enrollment.parentId)
          ]);
          
          return {
            ...student!,
            parent,
            enrollment
          };
        })
      );
      
      setStudents(studentsData);
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
    } finally {
      setLoading(false);
    }
  };

  usePageRefresh(loadData);

  // Filter students
  const filteredStudents = students.filter(student => {
    if (!searchTerm) return true;
    
    const searchLower = searchTerm.toLowerCase();
    return (
      student.name.toLowerCase().includes(searchLower) ||
      student.nickname.toLowerCase().includes(searchLower) ||
      student.parent?.displayName.toLowerCase().includes(searchLower) ||
      student.parent?.phone?.includes(searchTerm)
    );
  });

  const handlePrintList = () => {
    // TODO: Implement print functionality
    toast.info('ฟังก์ชันพิมพ์รายชื่อจะเพิ่มในภายหลัง');
  };

  const handleExportList = () => {
    // TODO: Implement export functionality
    toast.info('ฟังก์ชันส่งออกรายชื่อจะเพิ่มในภายหลัง');
  };

  const paymentLabel = (s: StudentWithParent) => {
    const st = s.enrollment?.payment.status;
    if (!st) return null;
    return st === 'paid' ? 'ชำระแล้ว' : st === 'partial' ? 'ชำระบางส่วน' : 'รอชำระ';
  };

  const columns: DataTableColumn<StudentWithParent>[] = [
    {
      key: 'no',
      label: 'ลำดับ',
      align: 'center',
      defaultWidth: 70,
      sortable: false,
      render: (_s, index) => index + 1,
    },
    {
      key: 'name',
      label: 'ชื่อ-นามสกุล',
      alwaysVisible: true,
      defaultWidth: 200,
      sortValue: (s) => s.name,
      render: (s) => <span className="font-medium">{s.name}</span>,
    },
    {
      key: 'nickname',
      label: 'ชื่อเล่น',
      defaultWidth: 110,
      sortValue: (s) => s.nickname,
      render: (s) => s.nickname,
    },
    {
      key: 'age',
      label: 'อายุ',
      align: 'center',
      defaultWidth: 80,
      sortValue: (s) => calculateAge(s.birthdate),
      render: (s) => `${calculateAge(s.birthdate)} ปี`,
    },
    {
      key: 'gender',
      label: 'เพศ',
      align: 'center',
      defaultWidth: 80,
      sortValue: (s) => s.gender,
      render: (s) => (
        <Badge variant={s.gender === 'M' ? 'secondary' : 'default'}>
          {s.gender === 'M' ? 'ชาย' : 'หญิง'}
        </Badge>
      ),
    },
    {
      key: 'parent',
      label: 'ผู้ปกครอง',
      defaultWidth: 160,
      sortValue: (s) => s.parent?.displayName,
      render: (s) => s.parent?.displayName || '-',
    },
    {
      key: 'contact',
      label: 'ติดต่อ',
      defaultWidth: 200,
      sortValue: (s) => s.parent?.phone,
      render: (s) => (
        <div className="space-y-1">
          {s.parent?.phone && (
            <div className="flex items-center gap-1 text-sm">
              <Phone className="h-3 w-3" />
              {s.parent.phone}
            </div>
          )}
          {s.parent?.email && (
            <div className="flex items-center gap-1 text-sm">
              <Mail className="h-3 w-3" />
              {s.parent.email}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'payment',
      label: 'การชำระเงิน',
      align: 'center',
      defaultWidth: 130,
      sortValue: (s) => paymentLabel(s),
      render: (s) => s.enrollment && (
        <Badge className={
          s.enrollment.payment.status === 'paid'
            ? 'bg-green-100 text-green-700'
            : s.enrollment.payment.status === 'partial'
            ? 'bg-orange-100 text-orange-700'
            : 'bg-yellow-100 text-yellow-700'
        }>
          {paymentLabel(s)}
        </Badge>
      ),
    },
    {
      key: 'note',
      label: 'หมายเหตุ',
      defaultWidth: 180,
      sortValue: (s) => allergyText(s.allergies),
      render: (s) => allergyText(s.allergies) && (
        <span className="text-sm text-red-600">แพ้: {allergyText(s.allergies)}</span>
      ),
    },
  ];

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!classData) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลคลาส</p>
        <Link href="/classes" className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้ารายการคลาส
        </Link>
      </div>
    );
  }

  const availableSeats = classData.maxStudents - classData.enrolledCount;
  const ages = students.map(s => calculateAge(s.birthdate));
  const ageRange = ages.length > 0 ? `${Math.min(...ages)}-${Math.max(...ages)}` : '-';

  return (
    <div className="app-page">
      <PageHeader
        backHref="/classes"
        title={classData.name}
        description={<>รหัสคลาส: {classData.code}</>}
        action={
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <Button variant="outline" className="max-lg:hidden" onClick={handlePrintList}>
              <Printer className="h-4 w-4 mr-2" />
              พิมพ์รายชื่อ
            </Button>
            <Button variant="outline" className="max-lg:hidden" onClick={handleExportList}>
              <Download className="h-4 w-4 mr-2" />
              ส่งออก Excel
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="lg:hidden" aria-label="จัดการ">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="min-h-11 text-base" onSelect={handlePrintList}>
                  <Printer />พิมพ์รายชื่อ
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11 text-base" onSelect={handleExportList}>
                  <Download />ส่งออก Excel
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </PermissionGuard>
        }
      />

      {isPhone ? (
        <ClassRosterPhone
          classData={classData}
          students={filteredStudents}
          total={students.length}
          ageRange={ageRange}
          paymentLabel={paymentLabel}
          search={searchTerm}
          onSearch={setSearchTerm}
        />
      ) : (
      <>
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">นักเรียนทั้งหมด</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{classData.enrolledCount}</div>
            <p className="text-sm text-gray-500 mt-1">จาก {classData.maxStudents} ที่นั่ง</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">ที่นั่งคงเหลือ</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${availableSeats === 0 ? 'text-red-600' : 'text-green-600'}`}>
              {availableSeats}
            </div>
            <p className="text-sm text-gray-500 mt-1">
              {availableSeats === 0 ? 'เต็มแล้ว' : 'ยังรับได้'}
            </p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">อัตราการเข้าเรียน</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">-</div>
            <p className="text-sm text-gray-500 mt-1">จะคำนวณเมื่อเริ่มเรียน</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">ช่วงอายุ</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {ageRange}
            </div>
            <p className="text-sm text-gray-500 mt-1">ปี</p>
          </CardContent>
        </Card>
      </div>

      {/* Alerts */}
      {classData.enrolledCount < classData.minStudents && (
        <Alert className="mb-6 border-yellow-200 bg-yellow-50">
          <AlertCircle className="h-4 w-4 text-yellow-600" />
          <AlertDescription>
            <strong className="text-yellow-800">คำเตือน:</strong> จำนวนนักเรียนยังไม่ถึงขั้นต่ำ 
            (ต้องการอย่างน้อย {classData.minStudents} คน)
          </AlertDescription>
        </Alert>
      )}

      {/* Search */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
          <Input
            placeholder="ค้นหาชื่อนักเรียน, ผู้ปกครอง, เบอร์โทร..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Students Table */}
      <Section title={`รายชื่อนักเรียน (${filteredStudents.length} คน)`} icon={Users}>
        <DataTable
          storageKey="enrollments-by-class"
          columns={columns}
          data={filteredStudents}
          getRowId={(s) => s.enrollment?.id ?? s.id}
          emptyIcon={UserCheck}
          emptyMessage={students.length === 0 ? 'ยังไม่มีนักเรียนในคลาสนี้' : 'ไม่พบข้อมูลที่ค้นหา'}
          emptyDescription={students.length === 0 ? 'เริ่มต้นด้วยการลงทะเบียนนักเรียน' : 'ลองค้นหาด้วยคำค้นอื่น'}
          emptyAction={students.length === 0 ? (
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              <Link href="/enrollments/new">
                <Button className="bg-red-500 hover:bg-red-600">
                  ลงทะเบียนนักเรียน
                </Button>
              </Link>
            </PermissionGuard>
          ) : undefined}
        />
      </Section>
      </>
      )}
    </div>
  );
}