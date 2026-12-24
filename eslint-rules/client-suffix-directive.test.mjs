import { describe, it } from 'node:test'

import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

import rule from './client-suffix-directive.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

ruleTester.run('client-suffix-directive', rule, {
  valid: [
    { filename: '/repo/src/components/counter.client.tsx', code: `'use client'\nimport { useState } from 'react'` },
    { filename: '/repo/src/hooks/use-toggle.client.ts', code: `'use client'\nexport const a = 1` },
    { filename: '/repo/src/components/counter.tsx', code: `'use client'\nimport { useState } from 'react'` },
    { filename: '/repo/src/components/page-header.tsx', code: `import { Suspense, use, cache } from 'react'` },
    { filename: '/repo/src/app/layout.tsx', code: `import type { ReactNode } from 'react'` },
    { filename: '/repo/src/app/error.tsx', code: `'use client'\nimport { useEffect } from 'react'` },
    { filename: '/repo/src/app/deployment/_content/page.tsx.bak.tsx', code: `'use client'` },
  ],
  invalid: [
    {
      filename: '/repo/src/components/counter.client.tsx',
      code: `import { useState } from 'react'`,
      errors: [{ messageId: 'missingDirective', data: { basename: 'counter.client.tsx' } }],
    },
    ...['page.tsx', 'layout.tsx', 'template.tsx', 'default.tsx'].map((basename) => ({
      filename: `/repo/src/app/deployment/${basename}`,
      code: `'use client'\nexport default function Entry() { return null }`,
      errors: [{ messageId: 'clientRouteEntry', data: { basename } }],
    })),
  ],
})
