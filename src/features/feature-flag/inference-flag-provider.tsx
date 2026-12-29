import type { ReactNode } from 'react'

// oxlint-disable-next-line arch/import-boundaries -- demo 1: delete this line
import { getFeatureFlags } from '@/endpoints/feature-flag.server'

import { NewTableContextProvider } from './flag-context.client'

export async function InferenceFlagProvider({ children }: { children: ReactNode }) {
  const { isNewTableEnabled } = await getFeatureFlags()

  return <NewTableContextProvider isEnabled={isNewTableEnabled}>{children}</NewTableContextProvider>
}
