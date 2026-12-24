import { describe, it } from 'node:test'

import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

import rule from './runtime-api-suffix.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

ruleTester.run('runtime-api-suffix', rule, {
  valid: [
    { filename: '/repo/src/features/flag/flag-toggle.client.tsx', code: `'use client'\ndocument.cookie = 'a=1'` },
    { filename: '/repo/src/features/flag/flag-toggle.tsx', code: `'use client'\nwindow.scrollTo(0, 0)` },
    { filename: '/repo/src/features/flag/flag-override.server.ts', code: `import { cookies } from 'next/headers'` },
    { filename: '/repo/src/features/flag/set-flag.server.ts', code: `'use server'\nexport async function setFlag() {}` },
    { filename: '/repo/src/features/flag/set-flag.server.ts', code: `export async function setFlag() { 'use server' }` },
    { filename: '/repo/src/app/page.tsx', code: `import { cookies } from 'next/headers'` },
    { filename: '/repo/src/app/api/flags/route.ts', code: `import { headers } from 'next/headers'` },
    { filename: '/repo/src/libs/types.ts', code: `import type { ReadonlyHeaders } from 'next/headers'` },
    { filename: '/repo/src/libs/format.ts', code: `const document = { cookie: '' }\nexport const a = document.cookie` },
    { filename: '/repo/src/libs/format.ts', code: `export function f(window: number) { return window + 1 }` },
    { filename: '/repo/src/libs/format.ts', code: `export const a = { document: 1 }.document` },
  ],
  invalid: [
    {
      filename: '/repo/src/features/flag/cookie-sync.ts',
      code: `export const read = () => (typeof document === 'undefined' ? '' : document.cookie)`,
      errors: [
        {
          messageId: 'browserApiOutsideClient',
          data: { name: 'document', basename: 'cookie-sync.ts', clientName: 'cookie-sync.client.ts' },
        },
      ],
    },
    {
      filename: '/repo/src/features/flag/cookie-sync.ts',
      code: `window.addEventListener('storage', () => localStorage.getItem('a'))`,
      errors: [{ messageId: 'browserApiOutsideClient' }, { messageId: 'browserApiOutsideClient' }],
    },
    {
      filename: '/repo/src/features/flag/flag-override.server.ts',
      code: `import 'server-only'\nexport const a = document.cookie`,
      errors: [{ messageId: 'browserApiOutsideClient', data: { name: 'document', basename: 'flag-override.server.ts', clientName: 'flag-override.client.ts' } }],
    },
    {
      filename: '/repo/src/app/page.tsx',
      code: `export default function Page() { return navigator.userAgent }`,
      errors: [{ messageId: 'browserApiOutsideClient' }],
    },
    {
      filename: '/repo/src/features/flag/flag-override.ts',
      code: `import { cookies } from 'next/headers'`,
      errors: [
        {
          messageId: 'serverApiOutsideServer',
          data: { source: 'next/headers', basename: 'flag-override.ts', serverName: 'flag-override.server.ts' },
        },
      ],
    },
    {
      filename: '/repo/src/features/flag/set-flag.ts',
      code: `'use server'\nexport async function setFlag() {}`,
      errors: [{ messageId: 'serverActionOutsideServer', data: { basename: 'set-flag.ts', serverName: 'set-flag.server.ts' } }],
    },
    {
      filename: '/repo/src/app/page.tsx',
      code: `export default function Page() { async function save() { 'use server' } return null }`,
      errors: [{ messageId: 'serverActionOutsideServer', data: { basename: 'page.tsx', serverName: 'page.server.tsx' } }],
    },
    {
      filename: '/repo/src/features/flag/flag-toggle.client.tsx',
      code: `'use client'\nimport { cookies } from 'next/headers'`,
      errors: [{ messageId: 'serverApiOutsideServer', data: { source: 'next/headers', basename: 'flag-toggle.client.tsx', serverName: 'flag-toggle.server.tsx' } }],
    },
  ],
})
