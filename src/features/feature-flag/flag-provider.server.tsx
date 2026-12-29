import 'server-only'

import type { ReactNode } from 'react'

import { getFeatureFlags } from '@/endpoints/feature-flag.server'

import { NewTableContextProvider } from './flag-context.client'

export async function FlagProvider({ children }: { children: ReactNode }) {
  const { isNewTableEnabled } = await getFeatureFlags()

  return <NewTableContextProvider isEnabled={isNewTableEnabled}>{children}</NewTableContextProvider>
}
