'use client'

import { createContext, type ReactNode, useContext } from 'react'

const NewTableContext = createContext(false)

export function NewTableContextProvider({ isEnabled, children }: { isEnabled: boolean; children: ReactNode }) {
  return <NewTableContext value={isEnabled}>{children}</NewTableContext>
}

export const useIsNewTableEnabled = () => useContext(NewTableContext)
