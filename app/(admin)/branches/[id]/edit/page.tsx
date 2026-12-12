'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Branch } from '@/types/models';
import { getBranch } from '@/lib/services/branches';
import BranchForm from '@/components/branches/branch-form';
import Link from 'next/link';
import { SectionLoading } from '@/components/ui/loading';
import { PageHeader } from '@/components/ui/page-header';

export default function EditBranchPage() {
  const params = useParams();
  const [branch, setBranch] = useState<Branch | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.id) {
      loadBranch(params.id as string);
    }
  }, [params.id]);

  const loadBranch = async (id: string) => {
    try {
      const data = await getBranch(id);
      setBranch(data);
    } catch (error) {
      console.error('Error loading branch:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!branch) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลสาขา</p>
        <Link href="/branches" className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้ารายการสาขา
        </Link>
      </div>
    );
  }

  return (
    <div>
      <PageHeader backHref="/branches" title="แก้ไขข้อมูลสาขา" description={<>แก้ไขข้อมูลสาขา {branch.name}</>} />

      <BranchForm branch={branch} isEdit />
    </div>
  );
}