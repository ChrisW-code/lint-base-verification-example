import path from 'node:path'

import { ESLint } from 'eslint'
import tseslint from 'typescript-eslint'

import { archRules, plugin } from '../eslint-rules/index.mjs'

const eslint = new ESLint({
  cwd: path.resolve(import.meta.dirname, '..'),
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.{ts,tsx}'],
      languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
      plugins: { arch: plugin },
      rules: archRules,
    },
  ],
})

const resultList = await eslint.lintFiles(['examples/violations'])
const formatter = await eslint.loadFormatter('stylish')
process.stdout.write(await formatter.format(resultList))

const firedRuleIds = new Set(resultList.flatMap((result) => result.messages.map((message) => message.ruleId)))
const silentRuleIds = Object.keys(archRules).filter((ruleId) => !firedRuleIds.has(ruleId))

if (silentRuleIds.length > 0) {
  process.stderr.write(`These rules reported nothing on examples/violations: ${silentRuleIds.join(', ')}\n`)
  process.exit(1)
}
