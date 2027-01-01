'use client'

// "เมนูทั้งหมด" — every page this person may open, as coloured tiles (phone replacement of the sidebar).
// Reads the same menu as the sidebar (components/layout/app-menu.ts): add a page there, never here.
// Look: `.menu-*` in globals.css.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { ChevronRight, FileText, Key, LogOut, Moon, Search } from 'lucide-react'
import { CountBadge } from '@kwamkid/ui/motion'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { groupMenu, isOutside } from '@/components/layout/app-menu'
import { useAppMenu } from '@/contexts/AppMenuContext'
import { useBranch } from '@/contexts/BranchContext'
import { useAuth } from '@/hooks/useAuth'
import { useBranchList } from '@/components/ui/branch-badge'
import { cn } from '@/lib/utils'

const ROLE_LABEL = { super_admin: 'Super Admin', branch_admin: 'แอดมินสาขา', teacher: 'ครู' } as const

export default function MenuPage() {
  const { user, adminUser } = useAuth()
  const { items, signOut } = useAppMenu()
  const { selectedBranchId } = useBranch()
  const branches = useBranchList()
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const [q, setQ] = useState('')

  const groups = useMemo(() => {
    const word = q.trim().toLowerCase()
    return groupMenu(items)
      .map((g) => ({
        ...g,
        tiles: g.tiles.filter((t) => !word || `${t.name} ${g.label}`.toLowerCase().includes(word)),
      }))
      .filter((g) => g.tiles.length)
  }, [items, q])

  const name = adminUser?.displayName || user?.displayName || ''
  const branchName = branches?.find((b) => b.id === selectedBranchId)?.name ?? 'ทุกสาขา'
  const isDark = mounted && theme === 'dark'

  return (
    <div className="menu-page">
      <Link href="/profile" className="menu-profile m-pressable">
        <Avatar className="size-12">
          <AvatarImage src={user?.photoURL || ''} alt="" />
          <AvatarFallback className="bg-primary text-primary-foreground">{name.charAt(0) || 'A'}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{name}</span>
          <span className="block truncate text-muted-foreground">
            {adminUser ? ROLE_LABEL[adminUser.role] : ''} · {branchName}
          </span>
        </span>
        <ChevronRight className="size-5 text-muted-foreground" />
      </Link>

      <div className="relative">
        <h1 className="sr-only">เมนูทั้งหมด</h1>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ค้นหาเมนู"
          aria-label="ค้นหาเมนู"
          className="pl-10"
        />
      </div>

      {groups.map((g) => (
        <section key={g.label}>
          <h2 className="menu-group-title">{g.label}</h2>
          <div className="menu-tiles">
            {g.tiles.map((t) => {
              const Icon = t.icon ?? FileText
              return (
                <Link key={t.href} href={t.href} target={isOutside(t.href) ? '_blank' : undefined} className="menu-tile m-pressable">
                  <span className={cn('menu-tile-icon', t.iconColor)}>
                    <Icon />
                    <CountBadge count={t.badge ?? 0} className="menu-tile-count" />
                  </span>
                  <span className="menu-tile-label">{t.name}</span>
                </Link>
              )
            })}
          </div>
        </section>
      ))}
      {q && !groups.length && <EmptyState icon={Search} title="ไม่พบเมนูนี้" description="ลองพิมพ์คำอื่น" />}

      {!q && (
        <div className="pick-list">
          <label className="pick-row cursor-pointer">
            <span className="flex items-center gap-3"><Moon className="size-5 text-indigo-500" /> โหมดมืด</span>
            <Switch checked={isDark} onCheckedChange={(on) => setTheme(on ? 'dark' : 'light')} aria-label="โหมดมืด" />
          </label>
          <Link href="/profile/change-password" className="pick-row">
            <span className="flex items-center gap-3"><Key className="size-5 text-amber-500" /> เปลี่ยนรหัสผ่าน</span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Link>
          <button type="button" className="press-flat pick-row text-red-600" onClick={signOut}>
            <span className="flex items-center gap-3"><LogOut className="size-5" /> ออกจากระบบ</span>
          </button>
        </div>
      )}
    </div>
  )
}
