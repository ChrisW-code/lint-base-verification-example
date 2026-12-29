'use client'

import { type ReactNode, useEffect, useState } from 'react'

import type { FeatureFlags } from '@/endpoints/feature-flag.server'

export function FlagGate({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<FeatureFlags>()

  useEffect(() => {
    fetch('/api/feature-flags')
      .then((response) => response.json())
      .then(setFlags)
  }, [])

  // oxlint-disable-next-line arch/no-children-gate -- demo 3: delete this line
  if (!flags) return null

  return (
    <>
      <p>New table: {flags.isNewTableEnabled ? 'on' : 'off'}</p>
      {children}
    </>
  )
}
