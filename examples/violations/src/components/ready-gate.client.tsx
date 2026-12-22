import { useEffect, useState, type ReactNode } from 'react'

import { getRegion } from '@/endpoints/region.server'

export function ReadyGate({ children }: { children: ReactNode }) {
  const [region, setRegion] = useState<string>()

  useEffect(() => {
    getRegion().then(setRegion)
  }, [])

  if (!region) return null

  return <>{children}</>
}
