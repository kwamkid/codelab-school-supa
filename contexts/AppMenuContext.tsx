'use client'

// The menu the signed-in person may use (already filtered, with live badge numbers) + sign out.
// Provided once by the admin layout; read by the phone tab bar and the /menu page.

import { createContext, useContext } from 'react'
import type { NavigationItem } from '@/components/layout/app-menu'

export interface AppMenu {
  items: NavigationItem[]
  signOut: () => void
}

const AppMenuContext = createContext<AppMenu>({ items: [], signOut: () => {} })

export const AppMenuProvider = AppMenuContext.Provider

export const useAppMenu = () => useContext(AppMenuContext)
