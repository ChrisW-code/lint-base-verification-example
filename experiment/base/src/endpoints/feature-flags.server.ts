import 'server-only'

import { setTimeout } from 'node:timers/promises'

export async function getFeatureFlags(): Promise<{ dashboardV2: boolean }> {
  await setTimeout(50)
  return { dashboardV2: true }
}
