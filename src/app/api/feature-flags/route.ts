import { getFeatureFlags } from '@/endpoints/feature-flag.server'

export async function GET() {
  return Response.json(await getFeatureFlags())
}
