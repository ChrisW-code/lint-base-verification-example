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
    { filename: '/repo/src/components/page-header.tsx', code: `import { Suspense, use, cache } from 'react'` },
    { filename: '/repo/src/app/layout.tsx', code: `import type { ReactNode } from 'react'` },
    { filename: '/repo/src/components/typed.tsx', code: `import { type useState } from 'react'` },
    { filename: '/repo/src/app/error.tsx', code: `'use client'\nimport { useEffect } from 'react'` },
    { filename: '/repo/src/components/other.tsx', code: `import { useState } from 'not-react'` },
  ],
  invalid: [
    {
      filename: '/repo/src/components/counter.client.tsx',
      code: `import { useState } from 'react'`,
      errors: [{ messageId: 'missingDirective' }],
    },
    {
      filename: '/repo/src/app/page.tsx',
      code: `'use client'\nexport default function Page() { return null }`,
      errors: [{ messageId: 'missingSuffix', data: { basename: 'page.tsx', suggested: 'page.client.tsx' } }],
    },
    {
      filename: '/repo/src/components/widget.tsx',
      code: `import { useState, useEffect, Suspense } from 'react'`,
      errors: [
        { messageId: 'clientApiInServerFile', data: { name: 'useState', basename: 'widget.tsx', suggested: 'widget.client.tsx' } },
        { messageId: 'clientApiInServerFile', data: { name: 'useEffect', basename: 'widget.tsx', suggested: 'widget.client.tsx' } },
      ],
    },
    {
      filename: '/repo/src/app/layout.tsx',
      code: `'use client'\nimport { createContext } from 'react'`,
      errors: [{ messageId: 'missingSuffix' }, { messageId: 'clientApiInServerFile' }],
    },
    ...[
      'useState',
      'useEffect',
      'useLayoutEffect',
      'useReducer',
      'useRef',
      'useContext',
      'createContext',
      'useSyncExternalStore',
      'useTransition',
      'useOptimistic',
      'useActionState',
    ].map((name) => ({
      filename: '/repo/src/features/auth/components/user-badge.tsx',
      code: `import { ${name} } from 'react'`,
      errors: [{ messageId: 'clientApiInServerFile' }],
    })),
  ],
})
