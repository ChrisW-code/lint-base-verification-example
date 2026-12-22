import { PageHeader } from '@/components/page-header'
import { getDeploymentList } from '@/endpoints/deployment.server'
import { getIsNewTableEnabled } from '@/features/feature-flag/flag-override.server'
import { NewTableToggle } from '@/features/feature-flag/new-table-toggle.client'

import { StatusFilter } from './_content/status-filter.client'

export default async function DeploymentPage() {
  const [deploymentList, isNewTableEnabled] = await Promise.all([getDeploymentList(), getIsNewTableEnabled()])

  return (
    <>
      <PageHeader title="Deployment" />
      <NewTableToggle isEnabled={isNewTableEnabled} />
      <StatusFilter deploymentList={deploymentList} />
    </>
  )
}
