'use server'

import 'server-only'

import { refresh } from 'next/cache'

import { setNewTableEnabled } from '@/endpoints/feature-flag.server'

export async function setNewTable(isEnabled: boolean) {
  await setNewTableEnabled(isEnabled)
  refresh()
}
