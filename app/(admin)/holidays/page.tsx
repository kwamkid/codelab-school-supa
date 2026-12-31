'use client';

import { useEffect, useState } from 'react';
import { Holiday, Branch } from '@/types/models';
import { getHolidays, deleteHoliday, deleteAllHolidays } from '@/lib/services/holidays';
import { getActiveBranches } from '@/lib/services/branches';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Section } from '@/components/ui/section';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Plus, Calendar, Trash2, AlertTriangle } from 'lucide-react';
import { SectionLoading } from '@/components/ui/loading';
import { EmptyState } from '@/components/ui/empty-state';
import { toast } from 'sonner';
import { Badge } from "@/components/ui/badge";
import { formatDate } from '@/lib/utils';
import HolidayDialog from '@/components/holidays/holiday-dialog';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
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
import { RowActions, RowAction } from '@/components/ui/row-actions';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBranch } from '@/contexts/BranchContext';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { ActionButton } from '@/components/ui/action-button';
import { BranchBadge } from '@/components/ui/branch-badge';
import { HolidaySessionMoves } from '@/components/holidays/holiday-session-moves';

export default function HolidaysPage() {
  const { selectedBranchId, isAllBranches } = useBranch();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedFilterBranch, setSelectedFilterBranch] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  // +1 after a holiday is saved: re-check booked sessions and open the move dialog
  const [savedCount, setSavedCount] = useState(0);
  const [selectedHoliday, setSelectedHoliday] = useState<Holiday | null>(null);
  const [deleteAllDialogOpen, setDeleteAllDialogOpen] = useState(false);

  useEffect(() => {
    loadData();
  }, [selectedYear, selectedBranchId]);

  const loadData = async () => {
    try {
      // Load holidays
      const holidaysData = await getHolidays(selectedYear);
      setHolidays(holidaysData);
      
      // Try to load branches (don't fail if error)
      try {
        const branchesData = await getActiveBranches();
        setBranches(branchesData);
      } catch (branchError) {
        console.error('Error loading branches:', branchError);
        setBranches([]); // Set empty branches
      }
    } catch (error) {
      console.error('Error loading holidays:', error);
      toast.error('ไม่สามารถโหลดข้อมูลวันหยุดได้');
    } finally {
      setLoading(false);
    }
  };

  const handleAddHoliday = () => {
    setSelectedHoliday(null);
    setDialogOpen(true);
  };

  const handleEditHoliday = (holiday: Holiday) => {
    setSelectedHoliday(holiday);
    setDialogOpen(true);
  };

  const handleDeleteHoliday = async (holiday: Holiday) => {
    try {
      await deleteHoliday(holiday.id);
      toast.success('ลบวันหยุดเรียบร้อยแล้ว');
      loadData();
    } catch (error) {
      console.error('Error deleting holiday:', error);
      toast.error('ไม่สามารถลบวันหยุดได้');
    }
  };

  const confirmDeleteAllHolidays = async () => {
    try {
      const count = await deleteAllHolidays(selectedYear);
      toast.success(`ลบวันหยุดทั้งหมด ${count} วันเรียบร้อยแล้ว`);
      setDeleteAllDialogOpen(false);
      loadData();
    } catch (error) {
      console.error('Error deleting all holidays:', error);
      toast.error('ไม่สามารถลบวันหยุดทั้งหมดได้');
    }
  };

  const handleHolidaySaved = () => {
    loadData();
    setDialogOpen(false);
    setSavedCount((n) => n + 1);
  };

  // Filter holidays - ถ้าเลือกสาขาเฉพาะ จะแสดงเฉพาะวันหยุดที่เกี่ยวข้องกับสาขานั้น
  const getRelevantHolidays = () => {
    let relevantHolidays = holidays;
    
    // ถ้าเลือกสาขาเฉพาะจาก context แสดงเฉพาะวันหยุดที่เกี่ยวกับสาขานั้น
    if (!isAllBranches && selectedBranchId) {
      relevantHolidays = holidays.filter(holiday => {
        // วันหยุด national แสดงเสมอ
        if (holiday.type === 'national') return true;
        // วันหยุด branch ต้องมีสาขาที่เลือกอยู่ใน list
        return holiday.branches?.includes(selectedBranchId);
      });
    }
    
    // Apply additional filter จาก dropdown
    if (selectedFilterBranch === 'national') {
      return relevantHolidays.filter(h => h.type === 'national');
    } else if (selectedFilterBranch !== 'all') {
      return relevantHolidays.filter(h => 
        h.type === 'national' || h.branches?.includes(selectedFilterBranch)
      );
    }
    
    return relevantHolidays;
  };

  const filteredHolidays = getRelevantHolidays();

  // Group holidays by month
  const holidaysByMonth = filteredHolidays.reduce((acc, holiday) => {
    const month = new Date(holiday.date).getMonth();
    if (!acc[month]) acc[month] = [];
    acc[month].push(holiday);
    return acc;
  }, {} as Record<number, Holiday[]>);

  const monthNames = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];

  // Get current and next year for year selector
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1];

  const holidayColumns: DataTableColumn<Holiday>[] = [
    {
      key: 'date', label: 'วันที่', alwaysVisible: true, defaultWidth: 220,
      sortValue: (holiday) => new Date(holiday.date).toISOString(),
      render: (holiday) => <span className="font-medium">{formatDate(holiday.date, 'long')}</span>,
    },
    {
      key: 'name', label: 'ชื่อวันหยุด', defaultWidth: 240,
      sortValue: (holiday) => holiday.name,
      render: (holiday) => holiday.name,
    },
    {
      key: 'type', label: 'ประเภท', defaultWidth: 140,
      sortValue: (holiday) => holiday.type,
      render: (holiday) => (
        <Badge variant={holiday.type === 'national' ? 'default' : 'secondary'}>
          {holiday.type === 'national' ? 'ทุกสาขา' : 'ประจำสาขา'}
        </Badge>
      ),
    },
    {
      key: 'branches', label: 'สาขาที่หยุด', defaultWidth: 260, sortable: false,
      render: (holiday) => holiday.type === 'national' ? (
        <Badge variant="outline">ทุกสาขา</Badge>
      ) : (
        <div className="flex flex-wrap gap-1">
          {holiday.branches?.map(branchId => {
            const branch = branches.find(b => b.id === branchId);
            return branch ? (
              <BranchBadge key={branchId} branchId={branchId} name={branch.name} />
            ) : null;
          })}
        </div>
      ),
    },
    {
      key: 'actions', label: 'จัดการ', alwaysVisible: true, sortable: false, stopPropagation: true,
      align: 'right', defaultWidth: 96,
      render: (holiday) => (
        <RowActions>
          <PermissionGuard action="update">
            <RowAction kind="edit" onClick={() => handleEditHoliday(holiday)} />
          </PermissionGuard>
          <PermissionGuard action="delete">
            <RowAction
              kind="delete"
              confirm={{
                title: 'ยืนยันการลบวันหยุด',
                description: (
                  <>
                    คุณแน่ใจหรือไม่ที่จะลบวันหยุด <strong>&quot;{holiday.name}&quot;</strong>?
                    <br />
                    วันที่ {formatDate(holiday.date, 'long')}
                    <br /><br />
                    <span className="text-amber-800">
                      <strong>หมายเหตุ:</strong> คาบเรียนที่เลื่อนหนีวันหยุดนี้ไปแล้วจะไม่ย้ายกลับมาเอง
                    </span>
                  </>
                ),
                confirmText: 'ยืนยันลบ',
              }}
              onClick={() => handleDeleteHoliday(holiday)}
            />
          </PermissionGuard>
        </RowActions>      ),
    },
  ];

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  return (
    <div>
      <PageHeader
        title="จัดการวันหยุด"
        badge={!isAllBranches && (
          <span className="text-red-600 text-lg">(เฉพาะสาขาที่เลือก)</span>
        )}
        description="กำหนดวันหยุดประจำปีและวันหยุดพิเศษของแต่ละสาขา"
        action={
          <>
            <PermissionGuard action="create">
              <ActionButton 
                action="create"
                onClick={handleAddHoliday}
                className="bg-red-500 hover:bg-red-600"
              >
                <Plus className="h-4 w-4 mr-2" />
                เพิ่มวันหยุด
              </ActionButton>
            </PermissionGuard>
          </>
        }
      />

      <HolidaySessionMoves savedCount={savedCount} />

      {/* Filters */}
      <div className="flex gap-4 mb-6">
        <Select 
          value={selectedYear.toString()} 
          onValueChange={(value) => setSelectedYear(parseInt(value))}
        >
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {yearOptions.map(year => (
              <SelectItem key={year} value={year.toString()}>
                {year}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedFilterBranch} onValueChange={setSelectedFilterBranch}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="เลือกสาขา" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">ทั้งหมด</SelectItem>
            <SelectItem value="national">วันหยุดทุกสาขา</SelectItem>
            {/* แสดงเฉพาะสาขาที่ user มีสิทธิ์ */}
            {isAllBranches ? (
              branches.map(branch => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.name}
                </SelectItem>
              ))
            ) : (
              selectedBranchId && branches
                .filter(b => b.id === selectedBranchId)
                .map(branch => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {branch.name}
                  </SelectItem>
                ))
            )}
          </SelectContent>
        </Select>

        {filteredHolidays.length > 0 && (
          <PermissionGuard action="delete">
            <Button 
              variant="destructive"
              onClick={() => setDeleteAllDialogOpen(true)}
              className="ml-auto"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              ลบทั้งหมด
            </Button>
          </PermissionGuard>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">วันหยุดทั้งหมด</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{filteredHolidays.length}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">วันหยุดทุกสาขา</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {filteredHolidays.filter(h => h.type === 'national').length}
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">วันหยุดประจำสาขา</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {filteredHolidays.filter(h => h.type === 'branch').length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Holidays by Month */}
      {Object.keys(holidaysByMonth).length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Calendar}
              title="ยังไม่มีวันหยุด"
              description="เริ่มต้นด้วยการเพิ่มวันหยุดแรก"
              action={
                <PermissionGuard action="create">
                  <ActionButton
                    action="create"
                    onClick={handleAddHoliday}
                    className="bg-red-500 hover:bg-red-600"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    เพิ่มวันหยุด
                  </ActionButton>
                </PermissionGuard>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {Object.entries(holidaysByMonth)
            .sort(([a], [b]) => parseInt(a) - parseInt(b))
            .map(([month, monthHolidays]) => (
              <Section key={month} title={`${monthNames[parseInt(month)]} ${selectedYear}`} icon={Calendar}>
                <DataTable
                  storageKey="holidays-list"
                  columns={holidayColumns}
                  data={[...monthHolidays].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())}
                  getRowId={(holiday) => holiday.id}
                  loading={loading}
                  emptyIcon={Calendar}
                  emptyMessage="ไม่มีวันหยุดในเดือนนี้"
                  hideFooter
                />
              </Section>
            ))}
        </div>
      )}

      {/* Holiday Dialog */}
      <HolidayDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        holiday={selectedHoliday}
        branches={branches}
        onSaved={handleHolidaySaved}
      />

      {/* Delete All Holidays Dialog */}
      <AlertDialog open={deleteAllDialogOpen} onOpenChange={setDeleteAllDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-100 rounded-full">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              <AlertDialogTitle className="text-xl">
                ยืนยันการลบวันหยุดทั้งหมด
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="mt-4">
              <div className="space-y-2">
                <p>คุณแน่ใจหรือไม่ที่จะลบวันหยุดทั้งหมดในปี {selectedYear}?</p>
                <p className="font-medium text-red-600">
                  จะลบวันหยุด {filteredHolidays.length} วัน
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mt-4">
                  <p className="text-sm text-amber-800">
                    <strong>คำเตือน:</strong> คาบเรียนที่เลื่อนหนีวันหยุดไปแล้วจะไม่ย้ายกลับมาเอง
                  </p>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDeleteAllHolidays}
              className="bg-red-500 hover:bg-red-600"
            >
              ยืนยันลบทั้งหมด
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}