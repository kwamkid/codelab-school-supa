// Sample family for admin "ทดลองกรอกฟอร์ม" (owner 2026-12-10): believable Thai names, never "ทดสอบ 1".
// Test rows are marked by is_test + the "ทดสอบ" Pill in admin lists — never by the name itself.
// Phone 089-999-0001 is not a real parent (checked 2026-12-10) so phone matching never hits a family.

export const FORM_TEST_FAMILY = {
  parentName: 'สุภาวดี วงศ์ไพศาล',
  phone: '0899990001',
  email: 'supawadee.w@example.com',
  kids: [
    { name: 'ด.ญ. ปุณิกา วงศ์ไพศาล', nickname: 'ใบเตย', birthdate: '2016-03-14', schoolName: 'โรงเรียนสาธิตมหาวิทยาลัยศรีนครินทรวิโรฒ ประสานมิตร', gradeLevel: 'ป.4' },
    { name: 'ด.ช. ภูริช วงศ์ไพศาล', nickname: 'ภูมิ', birthdate: '2018-09-02', schoolName: 'โรงเรียนสาธิตมหาวิทยาลัยศรีนครินทรวิโรฒ ประสานมิตร', gradeLevel: 'ป.2' },
  ],
} as const
