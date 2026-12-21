import { formatRegion } from '@/features/billing/components/region-label'

export async function getRegion() {
  return formatRegion('us-west-demo')
}
