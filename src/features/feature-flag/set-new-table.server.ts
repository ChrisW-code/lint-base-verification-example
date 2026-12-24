'use server'

import 'server-only'

import { cookies } from 'next/headers'

import { NEW_TABLE_COOKIE } from './flag-cookie'

export async function setNewTableOverride(isEnabled: boolean) {
  const cookieStore = await cookies()
  cookieStore.set(NEW_TABLE_COOKIE, isEnabled ? '1' : '0', { path: '/' })
}
