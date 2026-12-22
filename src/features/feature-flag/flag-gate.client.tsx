'use client'

import { type ReactNode, useSyncExternalStore } from 'react'

import { readNewTableOverride } from './cookie-sync'

const subscribe = () => () => {}

export function FlagGate({ children }: { children: ReactNode }) {
  const isNewTableEnabled = useSyncExternalStore(subscribe, readNewTableOverride, () => undefined)

  // eslint-disable-next-line arch/no-children-gate -- demo 3: delete this line
  if (isNewTableEnabled === undefined) return null

  return (
    <>
      <p>New table: {isNewTableEnabled ? 'on' : 'off'}</p>
      {children}
    </>
  )
}
