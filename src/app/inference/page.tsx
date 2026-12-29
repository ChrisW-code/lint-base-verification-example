import { InferenceFlagProvider } from '@/features/feature-flag/inference-flag-provider'

import { InferencePanel } from './_content/inference-panel.client'

export default function InferencePage() {
  return (
    <InferenceFlagProvider>
      <InferencePanel />
    </InferenceFlagProvider>
  )
}
