import { PageHeader } from '@/components/page-header'
import { getDeploymentList } from '@/endpoints/deployment.server'

import { StatusFilter } from './_content/status-filter.client'

export default async function DeploymentPage() {
  const deploymentList = await getDeploymentList()

  return (
    <>
      <PageHeader title="Deployment" />
      <StatusFilter deploymentList={deploymentList} />
    </>
  )
}
