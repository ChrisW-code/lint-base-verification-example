'use client'

import { useIsNewTableEnabled } from './flag-context.client'
import { setNewTableOverride } from './set-new-table.server'

export function NewTableToggle() {
  const isEnabled = useIsNewTableEnabled()

  return (
    <p>
      New table: {isEnabled ? 'on' : 'off'} <button onClick={() => setNewTableOverride(!isEnabled)}>Toggle</button>
    </p>
  )
}
