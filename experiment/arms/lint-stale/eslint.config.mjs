import js from '@eslint/js'
import nextPlugin from '@next/eslint-plugin-next'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

import { archRules, plugin as arch } from './eslint-rules/index.mjs'

export default defineConfig([
  globalIgnores(['.next/**', 'node_modules/**', 'next-env.d.ts']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      nextPlugin.configs['core-web-vitals'],
      reactHooks.configs.flat.recommended,
    ],
    plugins: { arch },
    rules: archRules,
  },
])
