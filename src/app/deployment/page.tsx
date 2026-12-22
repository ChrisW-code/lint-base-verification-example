import { PageHeader } from '@/components/page-header'
import { getDeploymentList } from '@/endpoints/deployment.server'
import { FlagProvider } from '@/features/feature-flag/flag-provider.server'
import { NewTableToggle } from '@/features/feature-flag/new-table-toggle.client'

import { StatusFilter } from './_content/status-filter.client'

export default async function DeploymentPage() {
  const deploymentList = await getDeploymentList()

  return (
    <FlagProvider>
      <PageHeader title="Deployment" />
      <NewTableToggle />
      <StatusFilter deploymentList={deploymentList} />
    </FlagProvider>
  )
}
