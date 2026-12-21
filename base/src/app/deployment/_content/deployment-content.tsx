import { PageHeader } from '@/components/page-header'
import { getDeploymentList } from '@/endpoints/deployment.server'

import { DeploymentTable } from './deployment-table'
import { StatusFilter } from './status-filter.client'

export async function DeploymentContent() {
  const deploymentList = await getDeploymentList()

  return (
    <>
      <PageHeader title="Deployment" />
      <StatusFilter />
      <DeploymentTable deploymentList={deploymentList} />
    </>
  )
}
