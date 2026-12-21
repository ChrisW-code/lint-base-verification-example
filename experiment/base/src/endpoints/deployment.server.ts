import 'server-only'

export type Deployment = {
  id: string
  name: string
  model: string
  status: 'running' | 'stopped'
  replicas: number
}

const DEPLOYMENT_LIST: Deployment[] = [
  { id: 'dep-1', name: 'qwen-staging', model: 'qwen3-32b', status: 'running', replicas: 2 },
  { id: 'dep-2', name: 'deepseek-prod', model: 'deepseek-v3', status: 'running', replicas: 4 },
  { id: 'dep-3', name: 'whisper-batch', model: 'whisper-large-v3', status: 'stopped', replicas: 0 },
]

export async function getDeploymentList(): Promise<Deployment[]> {
  return DEPLOYMENT_LIST
}
