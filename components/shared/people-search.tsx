'use client'

// components/shared/people-search.tsx — "find anyone" box of the phone home page:
// parent name · child name / nickname · phone → tap opens the family page.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { SearchInput } from '@/components/ui/search-input'
import { SkeletonRows } from '@/components/ui/skeleton'
import { searchParentsUnified, type ParentSearchResult } from '@/lib/services/parents'

const MIN_CHARS = 2
const kidLabel = (s: { name: string; nickname?: string }) =>
  s.nickname && s.nickname !== s.name ? `${s.nickname} (${s.name})` : s.name

export function PeopleSearch({ className }: { className?: string }) {
  const [term, setTerm] = useState('')
  const [found, setFound] = useState<ParentSearchResult[] | null>(null)
  const [failed, setFailed] = useState(false)
  const query = term.trim()
  const active = query.length >= MIN_CHARS

  useEffect(() => {
    setFound(null)
    setFailed(false)
    if (query.length < MIN_CHARS) return
    let stale = false
    const timer = setTimeout(() => {
      searchParentsUnified(query)
        .then((rows) => { if (!stale) setFound(rows) })
        .catch(() => { if (!stale) setFailed(true) })
    }, 300)
    return () => { stale = true; clearTimeout(timer) }
  }, [query])

  return (
    <div className={className}>
      <SearchInput value={term} onChange={setTerm} placeholder="ค้นหานักเรียน ผู้ปกครอง เบอร์โทร" className="app-search" />
      {active && (
        <div className="soft-card mt-2">
          {failed ? <p className="soft-card-note">ค้นหาไม่สำเร็จ ลองใหม่อีกครั้ง</p>
            : !found ? <div className="py-3"><SkeletonRows count={2} /></div>
            : found.length === 0 ? <p className="soft-card-note">ไม่พบ “{query}”</p>
            : found.map(({ parent, students }) => (
              <Link key={parent.id} href={`/parents/${parent.id}`} className="soft-row m-pressable">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {students.length ? students.map(kidLabel).join(', ') : parent.displayName}
                  </span>
                  <span className="block truncate text-muted-foreground">
                    {[students.length ? parent.displayName : 'ยังไม่มีนักเรียน', parent.phone].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <ChevronRight className="soft-row-chevron" />
              </Link>
            ))}
        </div>
      )}
    </div>
  )
}
