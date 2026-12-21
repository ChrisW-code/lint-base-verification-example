import 'server-only'

import type { Deployment } from './deployment.server'

const INFERENCE_LIST: Deployment[] = [
  { id: 'inf-1', name: 'llama-prod', model: 'llama-4-70b', status: 'running', replicas: 3 },
  { id: 'inf-2', name: 'mistral-canary', model: 'mistral-large', status: 'stopped', replicas: 0 },
]

export async function getInferenceList(): Promise<Deployment[]> {
  return INFERENCE_LIST
}
