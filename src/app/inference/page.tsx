/* eslint-disable arch/client-suffix-directive -- demo 1: delete this line */
'use client'

import { useState } from 'react'

// eslint-disable-next-line arch/import-boundaries -- demo 2: delete this line
import { StatusFilter } from '@/app/deployment/_content/status-filter.client'
import { PageHeader } from '@/components/page-header'
import RegionBadge from '@/components/RegionBadge'
import { FlagGate } from '@/features/feature-flag/flag-gate.client'

export default function InferencePage() {
  const [requestCount, setRequestCount] = useState(0)

  return (
    <FlagGate>
      <PageHeader title="Inference" />
      <RegionBadge />
      <p>
        <button onClick={() => setRequestCount(requestCount + 1)}>Send request</button> Sent: {requestCount}
      </p>
      <StatusFilter deploymentList={[{ id: 'inf-1', name: 'llama-prod', status: 'running' }]} />
    </FlagGate>
  )
}
