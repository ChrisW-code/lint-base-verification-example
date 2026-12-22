/* eslint-disable arch/file-naming -- demo 4: delete this line */
import { REGION } from '@/endpoints/region.server'

// eslint-disable-next-line arch/no-default-export -- demo 5: delete this line
export default function RegionBadge() {
  return <p>Region: {REGION}</p>
}
