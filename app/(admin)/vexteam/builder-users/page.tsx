'use client'

// VEX Team → VEX Builder (super_admin): everybody who signed in to VEX Builder, and who is admin or coach there.
// Students come in by PIN and stay students. Our teachers become coach by themselves (/api/vex-builder/staff); a right picked here beats that.

import { useMemo, useState } from 'react'
import { Blocks, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { RoleGate } from '@/components/auth/role-gate'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { CopyButton } from '@/components/ui/copy-button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { FormSelect } from '@/components/ui/form-select'
import { PageHeader } from '@/components/ui/page-header'
import { Pill } from '@/components/ui/pill'
import { SearchInput } from '@/components/ui/search-input'
import { useAdminJson } from '@/hooks/useAdminJson'
import { authFetch } from '@/lib/auth-fetch'
import { thaiDateTimeLabel } from '@/lib/format'
import { VEX_BUILDER_STAFF_URL } from '@/lib/vex/builder-link'

type Role = 'admin' | 'coach' | 'player'
interface Person {
  id: string
  name: string
  email: string | null
  role: Role
  student: boolean
  /** owner of the system: always admin, no choice shown */
  fixed: boolean
  joined: string
  seen: string | null
}

const ROLES: { value: Role; label: string; can: string }[] = [
  { value: 'admin', label: 'ซูเปอร์แอดมิน', can: 'ทำได้ทุกอย่างใน VEX Builder รวมถึงแก้โมเดลของทีมงานและอนุมัติแม่แบบ' },
  { value: 'coach', label: 'ครู', can: 'ต่อหุ่น ลงสนามแข่ง ส่งแม่แบบเข้าส่วนกลาง และอนุมัติแม่แบบของเด็ก' },
  { value: 'player', label: 'คนทั่วไป', can: 'ตอนนี้ยังไม่เปิดให้คนทั่วไป จะเข้าใช้ไม่ได้จนกว่าจะให้สิทธิ์อีกครั้ง โมเดลที่บันทึกไว้ไม่ถูกลบ' },
]
const roleOf = (role: Role) => ROLES.find((r) => r.value === role)!

const GROUPS = [
  { key: 'all', label: 'ทั้งหมด', has: () => true },
  { key: 'staff', label: 'ทีมงาน', has: (p: Person) => p.role !== 'player' },
  { key: 'public', label: 'คนทั่วไป', has: (p: Person) => p.role === 'player' && !p.student },
  { key: 'students', label: 'นักเรียน', has: (p: Person) => p.student },
] as const

export default function BuilderUsersPage() {
  return <RoleGate roles={['super_admin']}><BuilderUsers /></RoleGate>
}

function BuilderUsers() {
  const { data, loading, reload } = useAdminJson<{ people: Person[] }>('/api/admin/vex/builder-users', 'โหลดรายชื่อไม่สำเร็จ')
  const confirm = useConfirm()
  const [q, setQ] = useState(''), [group, setGroup] = useState<(typeof GROUPS)[number]['key']>('all'), [saving, setSaving] = useState<string | null>(null)
  const people = useMemo(() => data?.people ?? [], [data])
  const shown = useMemo(() => {
    const text = q.trim().toLowerCase(), { has } = GROUPS.find((g) => g.key === group)!
    return people.filter((p) => has(p) && (!text || `${p.name} ${p.email ?? ''}`.toLowerCase().includes(text)))
  }, [people, q, group])

  const give = async (p: Person, role: Role) => {
    if (role === p.role || saving) return
    const to = roleOf(role)
    if (!(await confirm({ title: role === 'player' ? `เอาสิทธิ์ของ ${p.name} ออก?` : `ให้ ${p.name} เป็น${to.label}?`, description: to.can, confirmText: role === 'player' ? 'เอาออก' : 'ให้สิทธิ์', destructive: role === 'player' }))) return
    setSaving(p.id)
    try {
      const res = await authFetch('/api/admin/vex/builder-users', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, role }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ')
      toast.success(role === 'player' ? `เอาสิทธิ์ของ ${p.name} ออกแล้ว` : `${p.name} เป็น${to.label}แล้ว`)
      await reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(null)
    }
  }

  const columns: DataTableColumn<Person>[] = [
    { key: 'name', label: 'ชื่อ', alwaysVisible: true, defaultWidth: 200, render: (p) => <span className="font-medium">{p.name}</span> },
    { key: 'email', label: 'อีเมล', defaultWidth: 240, grow: true, render: (p) => p.email ?? <span className="text-muted-foreground">เข้าด้วยรหัสนักเรียน</span> },
    {
      key: 'role', label: 'สิทธิ์', alwaysVisible: true, defaultWidth: 200, stopPropagation: true,
      sortValue: (p) => (p.student ? 'นักเรียน' : roleOf(p.role).label),
      render: (p) => (p.student ? <Pill tone="blue">นักเรียน</Pill>
        : p.fixed ? <Pill tone="violet">ซูเปอร์แอดมิน</Pill>
          : <FormSelect value={p.role} onValueChange={(v) => give(p, v as Role)} options={ROLES} disabled={!!saving} />),
    },
    { key: 'joined', label: 'เข้าครั้งแรก', defaultWidth: 150, render: (p) => thaiDateTimeLabel(p.joined) },
    { key: 'seen', label: 'ล็อกอินล่าสุด', defaultWidth: 150, render: (p) => thaiDateTimeLabel(p.seen) },
  ]

  return (
    <div className="space-y-4 text-base">
      <PageHeader
        title="VEX Builder"
        icon={Blocks}
        iconColor="text-red-500"
        description="คุณครูที่ล็อกอินด้วยอีเมลเดียวกับระบบโรงเรียนได้สิทธิ์ครูอัตโนมัติ คนอื่นต้องเข้าด้วย Google ก่อน 1 ครั้ง ชื่อจึงขึ้นที่นี่ แล้วเลือกสิทธิ์ให้"
        action={<><CopyButton label="คัดลอกลิงก์ทีมงาน" text={VEX_BUILDER_STAFF_URL} size="default" variant="outline" /><Button asChild><a href={VEX_BUILDER_STAFF_URL} target="_blank" rel="noreferrer"><ExternalLink /> เปิด VEX Builder</a></Button></>}
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="ค้นหาชื่อหรืออีเมล" className="w-full sm:w-72" />
        {GROUPS.map((g) => <Chip key={g.key} on={group === g.key} onClick={() => setGroup(g.key)}>{g.label} {people.filter(g.has).length}</Chip>)}
      </div>
      <DataTable storageKey="vex-builder-users" columns={columns} data={shown} getRowId={(p) => p.id} loading={loading && !data} refreshing={loading && !!data} pageSize={50} emptyMessage="ไม่พบรายชื่อ" />
    </div>
  )
}
