'use client'

// VEX Team → ต่อ 3D: snap VEX parts together. ?id= opens a saved model · ?part= starts with that part in hand.

import { Suspense } from 'react'
import dynamic from 'next/dynamic'
import { PageLoading } from '@/components/ui/loading'
import { useAuth } from '@/hooks/useSupabaseAuth'

const Builder = dynamic(() => import('@/components/vex/builder/builder'), { ssr: false, loading: () => <PageLoading /> })

export default function VexBuilderPage() {
  const { isSuperAdmin } = useAuth()
  return (
    <div className="-m-4 -mb-12 chat-shell overflow-hidden md:-m-6 md:-mb-12">
      <Suspense fallback={<PageLoading />}><Builder game={isSuperAdmin()} />{/* owner 1 Jan 2027: the game is for the admin only at first */}</Suspense>
    </div>
  )
}
