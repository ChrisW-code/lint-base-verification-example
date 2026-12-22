'use client'

import { useRouter } from 'next/navigation'

import { useIsNewTableEnabled } from './flag-context.client'
import { NEW_TABLE_COOKIE } from './flag-cookie'

export function NewTableToggle() {
  const isEnabled = useIsNewTableEnabled()
  const router = useRouter()

  const toggle = () => {
    document.cookie = `${NEW_TABLE_COOKIE}=${isEnabled ? '0' : '1'}; path=/`
    router.refresh()
  }

  return (
    <p>
      New table: {isEnabled ? 'on' : 'off'} <button onClick={toggle}>Toggle</button>
    </p>
  )
}
