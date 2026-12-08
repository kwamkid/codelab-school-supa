'use client';

import { useEffect, useState } from 'react';
import { Subject } from '@/types/models';
import { getSubjects } from '@/lib/services/subjects';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Edit, BookOpen, Code, Cpu, Sparkles } from 'lucide-react';
import { SectionLoading } from '@/components/ui/loading';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { ActionButton } from '@/components/ui/action-button';
import { useAuth } from '@/hooks/useAuth';
import { Alert, AlertDescription } from '@/components/ui/alert';

const categoryIcons = {
  'Coding': Code,
  'Robotics': Cpu,
  'AI': Sparkles,
  'Other': BookOpen,
};

const categoryColors = {
  'Coding': 'bg-blue-100 text-blue-700',
  'Robotics': 'bg-green-100 text-green-700',
  'AI': 'bg-purple-100 text-purple-700',
  'Other': 'bg-gray-100 text-gray-700',
};

const levelColors = {
  'Beginner': 'bg-emerald-100 text-emerald-700',
  'Intermediate': 'bg-amber-100 text-amber-700',
  'Advanced': 'bg-red-100 text-red-700',
};

export default function SubjectsPage() {
  const { adminUser, isSuperAdmin, loading: authLoading } = useAuth();
  const router = useRouter();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Permission check - redirect if not super_admin or branch_admin
  useEffect(() => {
    if (!authLoading && adminUser) {
      if (!isSuperAdmin() && adminUser.role !== 'branch_admin') {
        router.push('/dashboard');
      }
    }
  }, [authLoading, adminUser, isSuperAdmin, router]);

  useEffect(() => {
    loadSubjects();
  }, []);

  const loadSubjects = async () => {
    try {
      const data = await getSubjects();
      setSubjects(data);
    } catch (error) {
      console.error('Error loading subjects:', error);
      toast.error('ไม่สามารถโหลดข้อมูลวิชาได้');
    } finally {
      setLoading(false);
    }
  };

  const filteredSubjects = selectedCategory === 'all' 
    ? subjects 
    : subjects.filter(s => s.category === selectedCategory);

  const categoryCounts = subjects.reduce((acc, subject) => {
    acc[subject.category] = (acc[subject.category] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const canEdit = isSuperAdmin() || adminUser?.role === 'branch_admin';

  const columns: DataTableColumn<Subject>[] = [
    {
      key: 'code', label: 'รหัสวิชา', defaultWidth: 130,
      sortValue: (s) => s.code,
      render: (s) => <span className="font-medium">{s.code}</span>,
    },
    {
      key: 'name', label: 'ชื่อวิชา', alwaysVisible: true, defaultWidth: 260, grow: true,
      sortValue: (s) => s.name,
      render: (s) => (
        <div className="flex items-center gap-2">
          <div
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: s.color }}
          />
          {s.name}
        </div>
      ),
    },
    {
      key: 'category', label: 'หมวดหมู่', defaultWidth: 140,
      sortValue: (s) => s.category,
      render: (s) => {
        const CategoryIcon = categoryIcons[s.category as keyof typeof categoryIcons];
        return (
          <Badge className={categoryColors[s.category as keyof typeof categoryColors]}>
            {CategoryIcon && <CategoryIcon className="h-3 w-3 mr-1" />}
            {s.category}
          </Badge>
        );
      },
    },
    {
      key: 'level', label: 'ระดับ', defaultWidth: 140,
      sortValue: (s) => s.level,
      render: (s) => (
        <Badge
          variant="secondary"
          className={levelColors[s.level as keyof typeof levelColors]}
        >
          {s.level}
        </Badge>
      ),
    },
    {
      key: 'ageRange', label: 'ช่วงอายุ', align: 'center', defaultWidth: 120,
      sortValue: (s) => s.ageRange.min,
      render: (s) => <>{s.ageRange.min}-{s.ageRange.max} ปี</>,
    },
    {
      key: 'status', label: 'สถานะ', align: 'center', defaultWidth: 110,
      sortValue: (s) => (s.isActive ? 1 : 0),
      render: (s) => s.isActive ? (
        <Badge className="bg-green-100 text-green-700">เปิดสอน</Badge>
      ) : (
        <Badge variant="destructive">ปิด</Badge>
      ),
    },
    {
      key: 'actions', label: 'จัดการ', alwaysVisible: true, align: 'right', defaultWidth: 110,
      sortable: false, stopPropagation: true,
      render: (s) => (
        <>
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <Link href={`/subjects/${s.id}/edit`}>
              <Button variant="ghost" size="sm">
                <Edit className="h-4 w-4" />
              </Button>
            </Link>
          </PermissionGuard>
          {!canEdit && (
            <span className="text-gray-400">ดูอย่างเดียว</span>
          )}
        </>
      ),
    },
  ];

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-xl sm:text-3xl font-bold text-gray-900">จัดการวิชาเรียน</h1>
          <p className="text-gray-600 mt-1">จัดการหลักสูตรและวิชาที่เปิดสอน</p>
        </div>
        <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
          <Link href="/subjects/new">
            <ActionButton action="create" className="bg-red-500 hover:bg-red-600">
              <Plus className="h-4 w-4 mr-2" />
              เพิ่มวิชาใหม่
            </ActionButton>
          </Link>
        </PermissionGuard>
      </div>

      {/* Alert for teacher role */}
      {!isSuperAdmin() && adminUser?.role !== 'branch_admin' && (
        <Alert className="mb-6">
          <AlertDescription>
            คุณสามารถดูข้อมูลวิชาได้เท่านั้น การเพิ่มหรือแก้ไขวิชาต้องติดต่อ Admin
          </AlertDescription>
        </Alert>
      )}

      {/* Category Filter Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        <Card 
          className={`cursor-pointer transition-all ${selectedCategory === 'all' ? 'ring-2 ring-red-500' : 'hover:shadow-md'}`}
          onClick={() => setSelectedCategory('all')}
        >
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center justify-between">
              <span>ทั้งหมด</span>
              <BookOpen className="h-4 w-4 text-gray-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{subjects.length}</div>
          </CardContent>
        </Card>

        {Object.entries(categoryIcons).map(([category, Icon]) => (
          <Card 
            key={category}
            className={`cursor-pointer transition-all ${selectedCategory === category ? 'ring-2 ring-red-500' : 'hover:shadow-md'}`}
            onClick={() => setSelectedCategory(category)}
          >
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center justify-between">
                <span>{category}</span>
                <Icon className="h-4 w-4 text-gray-400" />
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{categoryCounts[category] || 0}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Subjects Table */}
      <Card>
        <CardHeader>
          <CardTitle>
            {selectedCategory === 'all' ? 'รายการวิชาทั้งหมด' : `วิชา ${selectedCategory}`}
            <span className="text-sm font-normal text-gray-500 ml-2">
              (ข้อมูลกลางใช้ร่วมกันทุกสาขา)
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            storageKey="subjects-list"
            columns={columns}
            data={filteredSubjects}
            getRowId={(subject) => subject.id}
            rowClassName={(subject) => (!subject.isActive ? 'opacity-60' : '')}
            emptyIcon={BookOpen}
            emptyMessage={selectedCategory === 'all' ? 'ยังไม่มีวิชา' : `ยังไม่มีวิชา ${selectedCategory}`}
            emptyDescription="เริ่มต้นด้วยการเพิ่มวิชาแรก"
            emptyAction={
              <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
                <Link href="/subjects/new">
                  <ActionButton action="create" className="bg-red-500 hover:bg-red-600">
                    <Plus className="h-4 w-4 mr-2" />
                    เพิ่มวิชาใหม่
                  </ActionButton>
                </Link>
              </PermissionGuard>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}