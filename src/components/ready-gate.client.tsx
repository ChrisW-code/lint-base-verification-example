'use client'

import { type ReactNode, useEffect, useState } from 'react'

// eslint-disable-next-line arch/import-boundaries -- demo 7: delete this line
import { REGION } from '@/endpoints/region.server'

export function ReadyGate({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 300)
    return () => clearTimeout(timer)
  }, [])

  // eslint-disable-next-line arch/no-children-gate -- demo 3: delete this line
  if (!isReady) return null

  return <div data-region={REGION}>{children}</div>
}
