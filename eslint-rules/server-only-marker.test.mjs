import { describe, it } from 'node:test'

import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

import rule from './server-only-marker.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

ruleTester.run('server-only-marker', rule, {
  valid: [
    { filename: '/repo/src/endpoints/deployment.server.ts', code: `import 'server-only'\nexport const a = 1` },
    { filename: '/repo/src/features/auth/session.server.tsx', code: `import { a } from './a'\nimport 'server-only'` },
    { filename: '/repo/src/endpoints/deployment.ts', code: `export const a = 1` },
    { filename: '/repo/src/components/counter.client.tsx', code: `'use client'` },
  ],
  invalid: [
    {
      filename: '/repo/src/endpoints/deployment.server.ts',
      code: `export const a = 1`,
      errors: [{ messageId: 'missingMarker', data: { basename: 'deployment.server.ts' } }],
    },
    {
      filename: '/repo/src/libs/env.server.tsx',
      code: `import { x } from 'server-only-ish'`,
      errors: [{ messageId: 'missingMarker' }],
    },
  ],
})
