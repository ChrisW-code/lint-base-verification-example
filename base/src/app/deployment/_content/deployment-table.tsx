import type { Deployment } from '@/endpoints/deployment.server'

export function DeploymentTable({ deploymentList }: { deploymentList: Deployment[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Model</th>
          <th>Status</th>
          <th>Replicas</th>
        </tr>
      </thead>
      <tbody>
        {deploymentList.map((deployment) => (
          <tr key={deployment.id}>
            <td>{deployment.name}</td>
            <td>{deployment.model}</td>
            <td>{deployment.status}</td>
            <td>{deployment.replicas}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
