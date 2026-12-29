import 'server-only'

import { connection } from 'next/server'

export type FeatureFlags = { isNewTableEnabled: boolean }

// Stands in for the feature flag service. A real app would call its API here.
// The store lives on globalThis so that the page and the route handler share one copy.
const globalStore = globalThis as typeof globalThis & { featureFlagStore?: FeatureFlags }
const store = (globalStore.featureFlagStore ??= { isNewTableEnabled: true })

export async function getFeatureFlags(): Promise<FeatureFlags> {
  await connection()
  return { ...store }
}

export async function setNewTableEnabled(isEnabled: boolean): Promise<void> {
  store.isNewTableEnabled = isEnabled
}
