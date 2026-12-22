'use client'

import { useState } from 'react'

import type { Deployment } from '@/endpoints/deployment.server'

export function StatusFilter({ deploymentList }: { deploymentList: Deployment[] }) {
  const [isRunningOnly, setIsRunningOnly] = useState(false)
  const visibleList = isRunningOnly ? deploymentList.filter(({ status }) => status === 'running') : deploymentList

  return (
    <>
      <label>
        <input type="checkbox" checked={isRunningOnly} onChange={(event) => setIsRunningOnly(event.target.checked)} />{' '}
        Running only
      </label>
      <ul>
        {visibleList.map(({ id, name, status }) => (
          <li key={id}>
            {name} ({status})
          </li>
        ))}
      </ul>
    </>
  )
}
