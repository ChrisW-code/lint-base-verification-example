import 'server-only'

import { cookies } from 'next/headers'

import { NEW_TABLE_COOKIE } from './flag-cookie'

export async function getIsNewTableEnabled(): Promise<boolean> {
  const cookieStore = await cookies()
  return cookieStore.get(NEW_TABLE_COOKIE)?.value === '1'
}
