import { describe, it } from 'node:test'

import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

import rule from './import-boundaries.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

ruleTester.run('import-boundaries', rule, {
  valid: [
    {
      filename: '/repo/src/app/deployment/_content/status-filter.client.tsx',
      code: `import type { Deployment } from '@/endpoints/deployment.server'`,
    },
    {
      filename: '/repo/src/app/deployment/_content/status-filter.client.tsx',
      code: `import { type Deployment } from '@/endpoints/deployment.server'`,
    },
    {
      filename: '/repo/src/app/deployment/_content/deployment-content.tsx',
      code: `import { getDeploymentList } from '@/endpoints/deployment.server'\nimport { DeploymentTable } from './deployment-table'`,
    },
    { filename: '/repo/src/app/deployment/page.tsx', code: `import { A } from './_content/deployment-content'` },
    {
      filename: `${process.cwd()}/src/features/feature-flag/new-table-toggle.client.tsx`,
      code: `'use client'\nimport { setNewTableOverride } from './set-new-table.server'`,
    },
    {
      filename: `${process.cwd()}/src/app/toggle.tsx`,
      code: `'use client'\nimport { setNewTableOverride } from '@/features/feature-flag/set-new-table.server'`,
    },
    {
      filename: '/repo/src/app/deployment/[id]/page.tsx',
      code: `import { A } from '@/app/deployment/_content/deployment-table'\nimport { B } from '../_content/deployment-table'`,
    },
    { filename: '/repo/src/app/new-route/page.tsx', code: `import { A } from './_content/new-route-content'` },
    { filename: '/repo/src/app/page.tsx', code: `import { A } from '@/features/auth/components/user-badge'` },
    { filename: '/repo/src/features/auth/components/user-badge.tsx', code: `import { A } from '@/components/page-header'` },
    { filename: '/repo/src/features/billing/plan.ts', code: `import { A } from '@/features/auth/session.server'` },
    { filename: '/repo/src/components/a.tsx', code: `import { A } from '@/libs/format'\nimport { B } from '@/hooks/use-b'` },
    { filename: '/repo/src/endpoints/inference.server.ts', code: `import type { A } from './deployment.server'\nimport { b } from '@/libs/env.server'` },
    { filename: '/repo/src/components/a.tsx', code: `import { A } from '../libs/format'\nimport React from 'react'` },
    { filename: '/repo/tools/script.ts', code: `import { A } from '../../anything'` },
  ],
  invalid: [
    {
      filename: '/repo/src/components/counter.client.tsx',
      code: `import { getDeploymentList } from '@/endpoints/deployment.server'`,
      errors: [{ messageId: 'clientImportsServer' }],
    },
    {
      filename: '/repo/src/features/auth/components/login.client.tsx',
      code: `import { getSession } from '../session.server'`,
      errors: [{ messageId: 'clientImportsServer' }],
    },
    {
      filename: '/repo/src/components/counter.tsx',
      code: `'use client'\nimport { getDeploymentList } from '@/endpoints/deployment.server'`,
      errors: [{ messageId: 'clientImportsServer' }],
    },
    {
      filename: `${process.cwd()}/src/app/toggle.tsx`,
      code: `'use client'\nimport { FlagProvider } from '@/features/feature-flag/flag-provider.server'`,
      errors: [{ messageId: 'clientImportsServer' }],
    },
    {
      filename: '/repo/src/components/lazy.client.tsx',
      code: `const load = () => import('@/libs/env.server')`,
      errors: [{ messageId: 'clientImportsServer' }],
    },
    {
      filename: '/repo/src/app/inference/_content/inference-content.tsx',
      code: `import { DeploymentTable } from '@/app/deployment/_content/deployment-table'`,
      errors: [{ messageId: 'contentPrivate', data: { specifier: '@/app/deployment/_content/deployment-table', owner: 'src/app/deployment' } }],
    },
    {
      filename: '/repo/src/app/inference/page.tsx',
      code: `import { DeploymentTable } from '../deployment/_content/deployment-table'`,
      errors: [{ messageId: 'contentPrivate' }],
    },
    {
      filename: '/repo/src/app/page.tsx',
      code: `export { DeploymentTable } from './deployment/_content/deployment-table'`,
      errors: [{ messageId: 'contentPrivate' }],
    },
    {
      filename: '/repo/src/features/auth/components/user-badge.tsx',
      code: `import { DeploymentTable } from '@/app/deployment/_content/deployment-table'`,
      errors: [{ messageId: 'contentPrivate' }, { messageId: 'layerDirection', data: { specifier: '@/app/deployment/_content/deployment-table', from: 'features', to: 'app' } }],
    },
    ...[
      ['components', 'features'],
      ['components', 'app'],
      ['hooks', 'features'],
      ['hooks', 'app'],
      ['stores', 'features'],
      ['stores', 'app'],
      ['libs', 'features'],
      ['libs', 'app'],
      ['endpoints', 'app'],
      ['endpoints', 'features'],
      ['endpoints', 'components'],
      ['features', 'app'],
    ].map(([from, to]) => ({
      filename: `/repo/src/${from}/thing.ts`,
      code: `import { x } from '@/${to}/other'`,
      errors: [{ messageId: 'layerDirection', data: { specifier: `@/${to}/other`, from, to } }],
    })),
    {
      filename: '/repo/src/components/a.tsx',
      code: `import { x } from '../features/auth/session'`,
      errors: [{ messageId: 'layerDirection' }],
    },
    {
      filename: '/repo/src/app/deployment/_content/deployment-content.tsx',
      code: `import { PageHeader } from '../../../components/page-header'`,
      errors: [{ messageId: 'deepRelative', data: { specifier: '../../../components/page-header', alias: '@/components/page-header' } }],
    },
    {
      filename: '/repo/src/features/auth/components/user-badge.tsx',
      code: `export * from '../../billing/plan'`,
      errors: [{ messageId: 'deepRelative' }],
    },
  ],
})
