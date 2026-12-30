'use client';

// Print buttons for the class detail header. Two documents, each opening its own
// dialog (pick a student or print the whole class):
//   - Teacher-feedback report → ReportPrintDialog
//   - Certificate → CertificatePrintDialog (no completion gate — printable anytime)

import { Button } from '@/components/ui/button';
import { FileText, Award } from 'lucide-react';
import { ReportPrintDialog, type PrintStudent } from '@/components/reports/report-print-dialog';
import { CertificatePrintDialog } from '@/components/reports/certificate-print-dialog';

interface Props {
  classId: string;
  teacherId?: string;
  students: PrintStudent[];
  /** which dialog is open — lives in the page so the phone's ⋯ menu can open them too */
  open: ClassPrintDoc | null;
  onOpen: (doc: ClassPrintDoc | null) => void;
}

export type ClassPrintDoc = 'report' | 'certificate';

export function ClassPrintMenu({ classId, teacherId, students, open, onOpen }: Props) {
  return (
    <>
      <Button variant="outline" className="max-lg:hidden" onClick={() => onOpen('report')}>
        <FileText className="h-4 w-4 mr-2" />
        รายงาน
      </Button>
      <Button variant="outline" className="max-lg:hidden" onClick={() => onOpen('certificate')}>
        <Award className="h-4 w-4 mr-2" />
        ประกาศนียบัตร
      </Button>

      <ReportPrintDialog
        open={open === 'report'}
        onOpenChange={(o) => onOpen(o ? 'report' : null)}
        classId={classId}
        students={students}
      />
      <CertificatePrintDialog
        open={open === 'certificate'}
        onOpenChange={(o) => onOpen(o ? 'certificate' : null)}
        classId={classId}
        teacherId={teacherId}
        students={students}
      />
    </>
  );
}
