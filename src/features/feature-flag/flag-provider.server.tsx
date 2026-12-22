import 'server-only'

import { cookies } from 'next/headers'
import type { ReactNode } from 'react'

import { NewTableContextProvider } from './flag-context.client'
import { NEW_TABLE_COOKIE } from './flag-cookie'

export async function FlagProvider({ children }: { children: ReactNode }) {
  const cookieStore = await cookies()
  const isNewTableEnabled = cookieStore.get(NEW_TABLE_COOKIE)?.value === '1'

  return <NewTableContextProvider isEnabled={isNewTableEnabled}>{children}</NewTableContextProvider>
}
