'use client'

import { type ReactNode, useEffect, useState } from 'react'

export function ReadyGate({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 300)
    return () => clearTimeout(timer)
  }, [])

  // eslint-disable-next-line arch/no-children-gate -- demo 3: delete this line
  if (!isReady) return null

  return children
}
