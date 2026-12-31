// lib/vex/builder-api.ts — the 3D builder runs in two places: staff (/vexteam/builder) and students (/3d).
// Same screens; only the address of the data and a few staff-only buttons differ.

export const STUDENT_BUILDER_PATH = '/3d'

export const isStudentBuilder = () =>
  typeof window !== 'undefined' && (window.location.pathname === STUDENT_BUILDER_PATH || window.location.pathname.startsWith(`${STUDENT_BUILDER_PATH}/`))

/** '/parts' → '/api/admin/vex/parts' for staff, '/api/student/vex/parts' for a student (cookie sign-in) */
export const vexApi = (path: string) => `${isStudentBuilder() ? '/api/student/vex' : '/api/admin/vex'}${path}`
