import { getFeatureFlags } from '@/endpoints/feature-flags.server'

export async function GET() {
  return Response.json(await getFeatureFlags())
}
