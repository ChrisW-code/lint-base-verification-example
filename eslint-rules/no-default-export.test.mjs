import { describe, it } from 'node:test'

import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

import rule from './no-default-export.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

const code = 'export default function Thing() { return null }'

ruleTester.run('no-default-export', rule, {
  valid: [
    ...[
      'app/page.tsx',
      'app/layout.tsx',
      'app/loading.tsx',
      'app/error.tsx',
      'app/global-error.tsx',
      'app/not-found.tsx',
      'app/template.tsx',
      'app/@modal/default.tsx',
      'app/api/x/route.ts',
      'proxy.ts',
      'middleware.ts',
    ].map((file) => ({ filename: `/repo/src/${file}`, code })),
    { filename: '/repo/next.config.ts', code: 'export default {}' },
    { filename: '/repo/eslint.config.mjs', code: 'export default []' },
    { filename: '/repo/src/components/page-header.tsx', code: 'export function PageHeader() { return null }' },
    { filename: '/repo/src/components/page-header.tsx', code: `export { a as b } from './a'` },
  ],
  invalid: [
    { filename: '/repo/src/components/page-header.tsx', code, errors: [{ messageId: 'noDefaultExport', data: { basename: 'page-header.tsx' } }] },
    { filename: '/repo/src/app/deployment/_content/deployment-content.tsx', code, errors: [{ messageId: 'noDefaultExport' }] },
    { filename: '/repo/src/components/counter.client.tsx', code: 'const a = 1\nexport default a', errors: [{ messageId: 'noDefaultExport' }] },
    { filename: '/repo/src/libs/a.ts', code: 'const a = 1\nexport { a as default }', errors: [{ messageId: 'noDefaultExport' }] },
    { filename: '/repo/src/libs/b.ts', code: `export { default } from './a'`, errors: [{ messageId: 'noDefaultExport' }] },
    { filename: '/repo/src/components/page.client.tsx', code, errors: [{ messageId: 'noDefaultExport' }] },
  ],
})
