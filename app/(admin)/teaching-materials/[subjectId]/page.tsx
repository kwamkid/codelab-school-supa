'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Plus,
  ArrowLeft,
  MoreHorizontal,
  Edit,
  Trash2,
  Copy,
  Eye,
  EyeOff,
  Play,
  ArrowUp,
  ArrowDown,
  Clock,
  BookOpen,
  Hash,
  ExternalLink,
} from 'lucide-react';
import { SectionLoading } from '@/components/ui/loading';
import { getSubject } from '@/lib/services/subjects';
import { 
  getTeachingMaterials, 
  deleteTeachingMaterial,
  reorderTeachingMaterials,
  duplicateTeachingMaterial 
} from '@/lib/services/teaching-materials';
import { Subject, TeachingMaterial } from '@/types/models';
import { toast } from 'sonner';
import { ActionButton } from '@/components/ui/action-button';
import { useAuth } from '@/hooks/useAuth';
import { Tooltip } from '@/components/ui/tooltip';

export default function SubjectMaterialsPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const subjectId = params.subjectId as string;
  
  const [subject, setSubject] = useState<Subject | null>(null);
  const [materials, setMaterials] = useState<TeachingMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [reordering, setReordering] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [materialToDelete, setMaterialToDelete] = useState<TeachingMaterial | null>(null);
  const [previewMaterial, setPreviewMaterial] = useState<TeachingMaterial | null>(null);

  useEffect(() => {
    loadData();
  }, [subjectId]);

  const loadData = async () => {
    try {
      const [subjectData, materialsData] = await Promise.all([
        getSubject(subjectId),
        getTeachingMaterials(subjectId)
      ]);
      
      setSubject(subjectData);
      setMaterials(materialsData.sort((a, b) => a.sessionNumber - b.sessionNumber));
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!materialToDelete) return;
    
    try {
      await deleteTeachingMaterial(materialToDelete.id);
      toast.success('ลบสื่อการสอนเรียบร้อยแล้ว');
      loadData();
    } catch (error) {
      console.error('Error deleting material:', error);
      toast.error('ไม่สามารถลบสื่อการสอนได้');
    } finally {
      setDeleteDialogOpen(false);
      setMaterialToDelete(null);
    }
  };

  const handleDuplicate = async (materialId: string) => {
    try {
      await duplicateTeachingMaterial(materialId, user?.uid || '');
      toast.success('คัดลอกสื่อการสอนเรียบร้อยแล้ว');
      loadData();
    } catch (error) {
      console.error('Error duplicating material:', error);
      toast.error('ไม่สามารถคัดลอกสื่อการสอนได้');
    }
  };

  const handleMoveUp = async (index: number) => {
    if (index === 0) return;
    
    const items = [...materials];
    [items[index - 1], items[index]] = [items[index], items[index - 1]];
    
    setMaterials(items);
    setReordering(true);
    
    try {
      const materialIds = items.map(item => item.id);
      await reorderTeachingMaterials(subjectId, materialIds);
      toast.success('จัดเรียงลำดับเรียบร้อยแล้ว');
    } catch (error) {
      console.error('Error reordering materials:', error);
      toast.error('ไม่สามารถจัดเรียงลำดับได้');
      loadData();
    } finally {
      setReordering(false);
    }
  };

  const handleMoveDown = async (index: number) => {
    if (index === materials.length - 1) return;
    
    const items = [...materials];
    [items[index], items[index + 1]] = [items[index + 1], items[index]];
    
    setMaterials(items);
    setReordering(true);
    
    try {
      const materialIds = items.map(item => item.id);
      await reorderTeachingMaterials(subjectId, materialIds);
      toast.success('จัดเรียงลำดับเรียบร้อยแล้ว');
    } catch (error) {
      console.error('Error reordering materials:', error);
      toast.error('ไม่สามารถจัดเรียงลำดับได้');
      loadData();
    } finally {
      setReordering(false);
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'Coding':
        return 'bg-blue-100 text-blue-700';
      case 'Robotics':
        return 'bg-green-100 text-green-700';
      case 'AI':
        return 'bg-purple-100 text-purple-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'Beginner':
        return 'bg-green-100 text-green-700';
      case 'Intermediate':
        return 'bg-blue-100 text-blue-700';
      case 'Advanced':
        return 'bg-purple-100 text-purple-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!subject) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลวิชา</p>
        <Link href="/teaching-materials">
          <Button className="mt-4">กลับไปหน้าหลัก</Button>
        </Link>
      </div>
    );
  }

  const activeMaterials = materials.filter(m => m.isActive);
  const inactiveMaterials = materials.filter(m => !m.isActive);
  const totalDuration = materials.reduce((sum, m) => sum + m.duration, 0);

  const activeColumns: DataTableColumn<TeachingMaterial>[] = [
    {
      key: 'sessionNumber', label: 'ครั้งที่', alwaysVisible: true, defaultWidth: 80,
      sortable: false, // order is set with the ↑↓ buttons — header sorting would fight them
      render: (m) => (
        <Badge variant="default" className="text-lg font-bold bg-blue-500 hover:bg-blue-600">
          {m.sessionNumber}
        </Badge>
      ),
    },
    {
      key: 'title', label: 'ชื่อบทเรียน', alwaysVisible: true, defaultWidth: 320, grow: true,
      sortable: false,
      render: (m) => (
        <div>
          <p className="font-semibold">{m.title}</p>
          {m.description && (
            <p className="text-sm text-gray-600 line-clamp-1 mt-1">{m.description}</p>
          )}
        </div>
      ),
    },
    {
      key: 'tags', label: 'แท็ก', defaultWidth: 200, sortable: false, hideMobile: true,
      render: (m) =>
        m.tags && m.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {m.tags.slice(0, 3).map((tag) => (
              <Badge key={tag} variant="outline">{tag}</Badge>
            ))}
            {m.tags.length > 3 && (
              <span className="text-sm text-gray-500">+{m.tags.length - 3}</span>
            )}
          </div>
        ) : null,
    },
    {
      key: 'reorder', label: 'จัดลำดับ', align: 'center', defaultWidth: 160, sortable: false, stopPropagation: true,
      render: (m) => {
        const index = activeMaterials.indexOf(m);
        return (
          <div className="flex items-center justify-center gap-1">
            <Tooltip label="เลื่อนขึ้น"><Button
              variant="ghost"
              size="sm"
              onClick={() => handleMoveUp(index)}
              disabled={index === 0 || reordering}
            >
              <ArrowUp className="h-4 w-4" />
            </Button></Tooltip>

            <Tooltip label="เลื่อนลง"><Button
              variant="ghost"
              size="sm"
              onClick={() => handleMoveDown(index)}
              disabled={index === activeMaterials.length - 1 || reordering}
            >
              <ArrowDown className="h-4 w-4" />
            </Button></Tooltip>
          </div>
        );
      },
    },
    {
      key: 'actions', label: 'การดำเนินการ', alwaysVisible: true, align: 'center', defaultWidth: 120, sortable: false, stopPropagation: true,
      render: (m) => (
        <div className="flex items-center justify-center gap-1">
          <Tooltip label="ดูตัวอย่าง"><Button
            variant="ghost"
            size="sm"
            onClick={() => setPreviewMaterial(m)}
          >
            <Play className="h-4 w-4" />
          </Button></Tooltip>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => router.push(`/teaching-materials/${subjectId}/${m.id}/edit`)}
              >
                <Edit className="h-4 w-4 mr-2" />
                แก้ไข
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => handleDuplicate(m.id)}>
                <Copy className="h-4 w-4 mr-2" />
                คัดลอก
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => {
                  setMaterialToDelete(m);
                  setDeleteDialogOpen(true);
                }}
                className="text-red-600"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                ลบ
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const inactiveColumns: DataTableColumn<TeachingMaterial>[] = [
    {
      key: 'sessionNumber', label: 'ครั้งที่', alwaysVisible: true, defaultWidth: 80,
      sortValue: (m) => m.sessionNumber,
      render: (m) => <Badge variant="secondary">{m.sessionNumber}</Badge>,
    },
    { key: 'title', label: 'ชื่อบทเรียน', alwaysVisible: true, defaultWidth: 400, grow: true, render: (m) => m.title },
    {
      key: 'actions', label: 'การดำเนินการ', alwaysVisible: true, align: 'right', defaultWidth: 120, sortable: false, stopPropagation: true,
      render: (m) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push(`/teaching-materials/${subjectId}/${m.id}/edit`)}
        >
          <Edit className="h-4 w-4 mr-2" />
          แก้ไข
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <Link href="/teaching-materials">
            <Button variant="outline" className="mb-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              กลับ
            </Button>
          </Link>
          <h1 className="text-xl sm:text-3xl font-bold">{subject.name}</h1>
          <p className="text-gray-600 mt-1">จัดการสื่อการสอนและ Slides</p>
        </div>
        <ActionButton
          action="create"
          onClick={() => router.push(`/teaching-materials/${subjectId}/new`)}
        >
          <Plus className="h-4 w-4 mr-2" />
          เพิ่มบทเรียน
        </ActionButton>
      </div>

      {/* Subject Info - Optimized */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">รหัส:</span>
              <span className="font-semibold">{subject.code}</span>
            </div>
            
            <Badge className={getCategoryColor(subject.category)}>
              {subject.category}
            </Badge>
            
            <Badge variant="outline" className={getLevelColor(subject.level)}>
              {subject.level}
            </Badge>
            
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">อายุ:</span>
              <span className="font-medium">{subject.ageRange.min}-{subject.ageRange.max} ปี</span>
            </div>
            
            <div className="flex items-center gap-2">
              <Hash className="h-4 w-4 text-gray-500" />
              <span className="font-medium">{materials.length} บทเรียน</span>
            </div>
            
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-gray-500" />
              <span className="font-medium">{Math.floor(totalDuration / 60)} ชม. {totalDuration % 60} นาที</span>
            </div>
          </div>
          
          {subject.description && (
            <p className="text-gray-600 mt-4 pt-4 border-t">{subject.description}</p>
          )}
        </CardContent>
      </Card>

      {/* Materials List */}
      {materials.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <BookOpen className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">ยังไม่มีสื่อการสอน</p>
            <ActionButton
              action="create"
              onClick={() => router.push(`/teaching-materials/${subjectId}/new`)}
              className="mt-4"
            >
              <Plus className="h-4 w-4 mr-2" />
              เพิ่มบทเรียนแรก
            </ActionButton>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Active Materials */}
          {activeMaterials.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-5 w-5 text-green-500" />
                  บทเรียนที่ใช้งาน ({activeMaterials.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  storageKey="teaching-materials"
                  columns={activeColumns}
                  data={activeMaterials}
                  getRowId={(m) => m.id}
                  hideFooter
                />
              </CardContent>
            </Card>
          )}

          {/* Inactive Materials */}
          {inactiveMaterials.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <EyeOff className="h-5 w-5 text-gray-400" />
                  บทเรียนที่ไม่ใช้งาน ({inactiveMaterials.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  storageKey="teaching-materials-inactive"
                  columns={inactiveColumns}
                  data={inactiveMaterials}
                  getRowId={(m) => m.id}
                  rowClassName={() => 'opacity-60'}
                  hideFooter
                />
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Preview Dialog */}
      <Dialog
        open={!!previewMaterial}
        onOpenChange={(open) => !open && setPreviewMaterial(null)}
      >
        <DialogContent className="max-w-6xl p-0 gap-0 sm:rounded-lg overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b">
            <div className="flex items-center justify-between gap-4 pr-8">
              <DialogTitle className="truncate">
                {previewMaterial
                  ? `ครั้งที่ ${previewMaterial.sessionNumber} - ${previewMaterial.title}`
                  : 'ตัวอย่าง'}
              </DialogTitle>
              {previewMaterial?.canvaUrl && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.open(previewMaterial.canvaUrl, '_blank')}
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  เปิดในแท็บใหม่
                </Button>
              )}
            </div>
          </DialogHeader>
          <div className="relative w-full bg-black" style={{ aspectRatio: '16 / 9' }}>
            {previewMaterial?.embedUrl ? (
              <iframe
                key={previewMaterial.id}
                src={previewMaterial.embedUrl}
                className="absolute inset-0 w-full h-full"
                allow="fullscreen; autoplay; encrypted-media"
                allowFullScreen
                loading="lazy"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-white text-sm">
                ไม่มี URL สไลด์
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบสื่อการสอน</AlertDialogTitle>
            <AlertDialogDescription>
              คุณต้องการลบ "{materialToDelete?.title}" ใช่หรือไม่? 
              การดำเนินการนี้ไม่สามารถย้อนกลับได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700"
            >
              ลบสื่อการสอน
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}