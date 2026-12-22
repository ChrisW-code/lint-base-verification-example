'use client'

import { useRouter } from 'next/navigation'

import { NEW_TABLE_COOKIE } from './flag-cookie'

export function NewTableToggle({ isEnabled }: { isEnabled: boolean }) {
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
