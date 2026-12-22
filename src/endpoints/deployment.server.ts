import 'server-only'

export type Deployment = {
  id: string
  name: string
  status: 'running' | 'stopped'
}

export async function getDeploymentList(): Promise<Deployment[]> {
  return [
    { id: 'dep-1', name: 'qwen-staging', status: 'running' },
    { id: 'dep-2', name: 'whisper-batch', status: 'stopped' },
  ]
}
