'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pill } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import { DetailRows } from '@/components/ui/detail-panel';
import { ParentInfo, StudentInfo } from '@/components/ui/person-info';
import { FormSheet, FormSection, FieldGrid, Field, FormActions } from '@/components/ui/form-layout';
import { Search, UserCheck, UserPlus, ChevronRight, ChevronLeft, Loader2, BookOpen, X, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { StepProps } from '../enrollment-types';
import { searchParentsUnified, ParentSearchResult, getStudentsByParent } from '@/lib/services/parents';
import { searchTrialBookings, TrialBookingSearchResult } from '@/lib/services/trial-bookings';
import { Parent, Student, TrialBooking } from '@/types/models';

type SearchResult =
  | { type: 'parent'; data: ParentSearchResult }
  | { type: 'trial'; data: TrialBookingSearchResult };

export default function ParentInfoStep({ formData, setFormData, onNext, onBack }: StepProps) {
  const [searchTerm, setSearchTerm] = useState(formData.parentPhone || formData.parentName || '');
  const [searching, setSearching] = useState(false);
  const [searchDone, setSearchDone] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedParent, setSelectedParent] = useState<Parent | null>(null);
  const [selectedStudents, setSelectedStudents] = useState<Student[]>([]);
  const [selectedTrialBooking, setSelectedTrialBooking] = useState<TrialBooking | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // If form already has an existing parent selected, restore that state
  useEffect(() => {
    if (formData.parentMode === 'existing' && formData.existingParentId && !selectedParent) {
      // Already selected, keep the form as is
    }
  }, []);

  const doSearch = useCallback(async (term: string) => {
    if (term.trim().length < 2) {
      setResults([]);
      setSearchDone(false);
      return;
    }

    setSearching(true);
    setSearchDone(false);
    try {
      const combined: SearchResult[] = [];

      if (formData.source === 'trial') {
        // From trial: only search trial bookings
        const trialResults = await searchTrialBookings(term);
        for (const t of trialResults) {
          combined.push({ type: 'trial', data: t });
        }
      } else {
        // New/existing: search both
        const [parentResults, trialResults] = await Promise.all([
          searchParentsUnified(term),
          searchTrialBookings(term),
        ]);

        // Existing parents first
        for (const p of parentResults) {
          combined.push({ type: 'parent', data: p });
        }

        // Trial bookings (skip if parent already found with same phone)
        const parentPhones = new Set(parentResults.map(p => p.parent.phone));
        for (const t of trialResults) {
          if (!parentPhones.has(t.booking.parentPhone)) {
            combined.push({ type: 'trial', data: t });
          }
        }
      }

      setResults(combined);
      setSearchDone(true);
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setSearching(false);
    }
  }, []);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setSelectedParent(null);
    setSelectedTrialBooking(null);
    setManualMode(false);

    // Debounce search
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(value), 400);
  };

  const handleSelectParent = async (result: ParentSearchResult) => {
    setSelectedParent(result.parent);
    setSelectedTrialBooking(null);
    setSelectedStudents(result.students);
    setManualMode(false);

    setFormData(prev => ({
      ...prev,
      parentMode: 'existing',
      existingParentId: result.parent.id,
      parentName: result.parent.displayName,
      parentPhone: result.parent.phone,
      parentEmail: result.parent.email || '',
    }));
  };

  const handleSelectTrialBooking = (result: TrialBookingSearchResult) => {
    setSelectedTrialBooking(result.booking);
    setSelectedParent(null);
    setSelectedStudents([]);
    setManualMode(false);

    setFormData(prev => ({
      ...prev,
      parentMode: 'new',
      existingParentId: undefined,
      parentName: result.booking.parentName,
      parentPhone: result.booking.parentPhone,
      parentEmail: result.booking.parentEmail || '',
    }));
  };

  const handleNewParent = () => {
    setSelectedParent(null);
    setSelectedTrialBooking(null);
    setSelectedStudents([]);
    setManualMode(true);

    // Keep whatever is in the search term as phone if it looks like a phone
    const cleanTerm = searchTerm.replace(/[-\s]/g, '');
    const isPhone = /^0[0-9]{7,9}$/.test(cleanTerm);

    setFormData(prev => ({
      ...prev,
      parentMode: 'new',
      existingParentId: undefined,
      parentPhone: isPhone ? cleanTerm : prev.parentPhone,
      parentName: !isPhone ? searchTerm : prev.parentName,
    }));
  };

  const handleClearSelection = () => {
    setSelectedParent(null);
    setSelectedTrialBooking(null);
    setSelectedStudents([]);
    setManualMode(false);
    setFormData(prev => ({
      ...prev,
      parentMode: 'new',
      existingParentId: undefined,
      parentName: '',
      parentEmail: '',
      emergencyPhone: '',
    }));
  };

  const validate = (): boolean => {
    if (formData.parentMode === 'existing' && formData.existingParentId) {
      return true;
    }

    if (!formData.parentName.trim()) {
      toast.error('กรุณากรอกชื่อผู้ปกครอง');
      return false;
    }

    const phone = formData.parentPhone.replace(/[-\s]/g, '');
    if (!/^0[0-9]{8,9}$/.test(phone)) {
      toast.error('เบอร์โทรไม่ถูกต้อง (ต้องขึ้นต้นด้วย 0 และมี 9-10 หลัก)');
      return false;
    }

    return true;
  };

  const handleNext = () => {
    if (validate()) {
      onNext();
    }
  };

  const matchLabel = (matchedVia: string) => {
    switch (matchedVia) {
      case 'parent_name': return 'ชื่อผู้ปกครอง';
      case 'parent_phone': return 'เบอร์โทร';
      case 'student_name': return 'ชื่อนักเรียน';
      default: return '';
    }
  };

  const hasSelection = selectedParent || selectedTrialBooking || manualMode;

  const newParentRow = (
    <button
      type="button"
      onClick={handleNewParent}
      className="press-flat flex w-full items-center gap-2 rounded-lg border border-dashed p-3 text-left transition-colors hover:border-yellow-300 hover:bg-yellow-50"
    >
      <UserPlus className="h-5 w-5 shrink-0 text-yellow-600" />
      <span className="font-medium text-yellow-700">สร้างผู้ปกครองใหม่</span>
    </button>
  );

  const clearButton = (
    <Tooltip label="ล้างการเลือกผู้ปกครอง">
      <Button variant="ghost" size="icon" aria-label="ล้างการเลือกผู้ปกครอง" onClick={handleClearSelection}>
        <X className="h-4 w-4" />
      </Button>
    </Tooltip>
  );

  const parentFields = (
    <FieldGrid>
      <Field label="ชื่อ-นามสกุล" required>
        <Input
          value={formData.parentName}
          onChange={e => setFormData(prev => ({ ...prev, parentName: e.target.value }))}
          placeholder="ชื่อผู้ปกครอง"
        />
      </Field>
      <Field label="เบอร์โทร" required>
        <Input
          value={formData.parentPhone}
          onChange={e => setFormData(prev => ({ ...prev, parentPhone: e.target.value }))}
          placeholder="0812345678"
        />
      </Field>
      <Field label="อีเมล">
        <Input
          value={formData.parentEmail}
          onChange={e => setFormData(prev => ({ ...prev, parentEmail: e.target.value }))}
          placeholder="email@example.com"
          type="email"
        />
      </Field>
      <Field label="เบอร์โทรฉุกเฉิน">
        <Input
          value={formData.emergencyPhone}
          onChange={e => setFormData(prev => ({ ...prev, emergencyPhone: e.target.value }))}
          placeholder="0812345678"
        />
      </Field>
    </FieldGrid>
  );

  return (
    <div className="space-y-4">
      <FormSheet>
        {/* Search */}
        <FormSection title="ค้นหาผู้ปกครอง" icon={Search} description="พิมพ์อย่างน้อย 2 ตัวอักษรเพื่อค้นหา">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                type="search"
                autoComplete="off"
                value={searchTerm}
                onChange={e => handleSearchChange(e.target.value)}
                placeholder="ค้นหาด้วย ผู้ปกครอง, เบอร์โทร หรือเด็ก"
                className="pl-10"
              />
            </div>
            {searching && <Loader2 className="h-5 w-5 animate-spin text-gray-400 self-center" />}
          </div>

          {/* Search Results */}
          {searchDone && results.length > 0 && !hasSelection && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-600">ผลการค้นหา ({results.length} รายการ)</p>
              <DetailRows>
                {results.map((result) => (
                  result.type === 'parent' ? (
                    <button
                      key={`p-${result.data.parent.id}`}
                      type="button"
                      onClick={() => handleSelectParent(result.data)}
                      className="press-flat block w-full space-y-1.5 rounded-lg px-2 py-3 text-left transition-colors hover:bg-green-50"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <ParentInfo name={result.data.parent.displayName} show={[]} />
                        <Pill tone="green" size="sm">ผู้ปกครองเดิม</Pill>
                        <Pill tone="gray" size="sm">ค้นจาก: {matchLabel(result.data.matchedVia)}</Pill>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-sm text-gray-500">
                        <span className="num">{result.data.parent.phone}</span>
                        {result.data.students.map(s => (
                          <Pill key={s.id} tone="gray" size="sm">{s.nickname} ({s.name})</Pill>
                        ))}
                      </div>
                    </button>
                  ) : (
                    <button
                      key={`t-${result.data.booking.id}`}
                      type="button"
                      onClick={() => handleSelectTrialBooking(result.data)}
                      className="press-flat block w-full space-y-1.5 rounded-lg px-2 py-3 text-left transition-colors hover:bg-blue-50"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <ParentInfo name={result.data.booking.parentName} show={[]} />
                        <Pill tone="blue" size="sm">จากทดลองเรียน</Pill>
                        <Pill tone="gray" size="sm">ค้นจาก: {matchLabel(result.data.matchedVia)}</Pill>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-sm text-gray-500">
                        <span className="num">{result.data.booking.parentPhone}</span>
                        {result.data.booking.students.map((s, i) => (
                          <Pill key={i} tone="gray" size="sm">{s.name}</Pill>
                        ))}
                      </div>
                    </button>
                  )
                ))}
              </DetailRows>
              {newParentRow}
            </div>
          )}

          {/* No results */}
          {searchDone && results.length === 0 && !hasSelection && (
            <div className="space-y-2">
              <p className="text-yellow-700">ไม่พบข้อมูลในระบบ</p>
              {newParentRow}
            </div>
          )}
        </FormSection>

        {/* Selected existing parent */}
        {selectedParent && (
          <FormSection
            title={<span className="flex items-center gap-2">ผู้ปกครอง<Pill tone="green" size="sm">เดิม</Pill></span>}
            icon={UserCheck}
            action={clearButton}
          >
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
              <ParentInfo name={selectedParent.displayName} phone={selectedParent.phone} size="lg" />
              {selectedParent.email && (
                <span className="flex items-center gap-1.5 text-gray-600">
                  <Mail className="h-4 w-4 text-gray-400" />
                  {selectedParent.email}
                </span>
              )}
            </div>
            {selectedStudents.length > 0 && (
              <div className="space-y-2">
                <p className="font-medium text-gray-700">นักเรียนในระบบ</p>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {selectedStudents.map(s => (
                    <StudentInfo key={s.id} student={s} show={['nickname', 'age']} />
                  ))}
                </div>
              </div>
            )}
          </FormSection>
        )}

        {/* Selected trial booking */}
        {selectedTrialBooking && (
          <FormSection
            title={<span className="flex items-center gap-2">ผู้ปกครองใหม่<Pill tone="blue" size="sm">จากทดลองเรียน</Pill></span>}
            icon={BookOpen}
            action={clearButton}
          >
            {parentFields}
          </FormSection>
        )}

        {/* Manual new parent form */}
        {manualMode && (
          <FormSection title="สร้างผู้ปกครองใหม่" icon={UserPlus} action={clearButton}>
            {parentFields}
          </FormSection>
        )}
      </FormSheet>

      {/* Navigation */}
      <FormActions className="justify-between">
        <Button variant="outline" onClick={onBack}>
          <ChevronLeft className="h-4 w-4" />
          ย้อนกลับ
        </Button>
        <Button onClick={handleNext} disabled={!hasSelection}>
          ถัดไป
          <ChevronRight className="h-4 w-4" />
        </Button>
      </FormActions>
    </div>
  );
}
