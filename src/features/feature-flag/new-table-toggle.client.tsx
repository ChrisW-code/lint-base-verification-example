'use client'

import { useIsNewTableEnabled } from './flag-context.client'
import { setNewTable } from './set-new-table.server'

export function NewTableToggle() {
  const isEnabled = useIsNewTableEnabled()

  return (
    <p>
      New table: {isEnabled ? 'on' : 'off'} <button onClick={() => setNewTable(!isEnabled)}>Toggle</button>
    </p>
  )
}
