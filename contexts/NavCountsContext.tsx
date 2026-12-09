'use client'

// Work-waiting counts the admin layout already loads for the sidebar badges
// (new trial bookings, pending makeup, unread chats, customers not called yet).
// The layout provides them once; pages (dashboard "งานวันนี้") read the same numbers
// instead of fetching again — one source, so badge and card never disagree.

import { createContext, useContext } from 'react'

export interface NavCounts {
  trial: number
  makeup: number
  chat: number
  followups: number
}

const NavCountsContext = createContext<NavCounts | null>(null)

export const NavCountsProvider = NavCountsContext.Provider

/** null = outside the admin layout (or counts not loaded for this role) */
export function useNavCounts(): NavCounts | null {
  return useContext(NavCountsContext)
}
