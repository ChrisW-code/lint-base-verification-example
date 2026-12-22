import { describe, it } from 'node:test'

import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

import rule from './file-naming.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

const code = 'export const a = 1'

ruleTester.run('file-naming', rule, {
  valid: [
    'snow-sim.hot.ts',
    'page.tsx',
    'not-found.tsx',
    'global-error.tsx',
    'route.ts',
    'app/deployment/_content/deployment-content.tsx',
    'app/deployment/_content/status-filter.client.tsx',
    'endpoints/feature-flags.server.ts',
    'libs/format-price.test.ts',
    'components/counter.client.test.tsx',
    'components/tabs-v2.tsx',
    'features/auth/index.ts',
    'app/deployment/_content/table/index.tsx',
  ].map((file) => ({ filename: `/repo/src/${file}`, code })),
  invalid: [
    {
      filename: '/repo/src/components/PageHeader.tsx',
      code,
      errors: [{ messageId: 'notKebab', data: { basename: 'PageHeader.tsx', suggested: 'page-header.tsx' } }],
    },
    { filename: '/repo/src/hooks/useToggle.client.ts', code, errors: [{ messageId: 'notKebab' }] },
    { filename: '/repo/src/libs/format_price.ts', code, errors: [{ messageId: 'notKebab' }] },
    { filename: '/repo/src/components/counter.Client.tsx', code, errors: [{ messageId: 'notKebab' }] },
    { filename: '/repo/src/components/counter.view.tsx', code, errors: [{ messageId: 'notKebab' }] },
    {
      filename: '/repo/src/app/deployment/_content/index.tsx',
      code,
      errors: [{ messageId: 'contentIndex', data: { basename: 'index.tsx' } }],
    },
    { filename: '/repo/src/app/deployment/_content/index.ts', code, errors: [{ messageId: 'contentIndex' }] },
  ],
})
