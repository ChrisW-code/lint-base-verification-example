'use client'

import { useState } from 'react'

// oxlint-disable-next-line arch/import-boundaries -- demo 2: delete this line
import { StatusFilter } from '@/app/deployment/_content/status-filter.client'
import BetaBadge from '@/components/BetaBadge'
import { PageHeader } from '@/components/page-header'
import { FlagGate } from '@/features/feature-flag/flag-gate.client'

export function InferencePanel() {
  const [requestCount, setRequestCount] = useState(0)

  return (
    <FlagGate>
      <PageHeader title="Inference" />
      <BetaBadge />
      <p>
        <button onClick={() => setRequestCount(requestCount + 1)}>Send request</button> Sent: {requestCount}
      </p>
      <StatusFilter deploymentList={[{ id: 'inf-1', name: 'llama-prod', status: 'running' }]} />
    </FlagGate>
  )
}
