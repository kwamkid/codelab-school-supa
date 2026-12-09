'use client'

// Parent signup form in admin test mode — loaded in the FormTestFrame iframe from /parents/test.
// Same RegisterForm as app/liff/register, prefilled with the sample family (lib/form-test-sample.ts);
// saves an is_test family with no LINE id via the guarded admin test route.

import { RoleGate } from '@/components/auth/role-gate'
import { RegisterForm } from '@/components/liff/register-form'
import { formTestCall } from '@/lib/form-test-client'
import { FORM_TEST_FAMILY } from '@/lib/form-test-sample'

const kid = FORM_TEST_FAMILY.kids[0]

export default function Page() {
  return (
    <RoleGate roles={['super_admin', 'branch_admin']}>
      <RegisterForm
        ready
        prefill={{
          parentName: FORM_TEST_FAMILY.parentName,
          parentPhone: FORM_TEST_FAMILY.phone,
          studentName: kid.name,
          studentNickname: kid.nickname,
          studentBirthdate: kid.birthdate,
          studentGender: kid.name.startsWith('ด.ญ.') ? 'F' : 'M',
          studentSchoolName: kid.schoolName,
          studentGradeLevel: kid.gradeLevel,
        }}
        submit={(payload) => formTestCall('/api/admin/parents/test', { action: 'register', ...payload })}
        onDone={() => window.location.reload()}
        doneLabel="กรอกอีกครั้ง"
      />
    </RoleGate>
  )
}
