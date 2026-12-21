import { existsSync } from 'node:fs'
import path from 'node:path'

import { ESLint } from 'eslint'
import tseslint from 'typescript-eslint'

import { archRules, plugin } from '../eslint-rules/index.mjs'

const [workDirArg] = process.argv.slice(2)
const workDir = workDirArg && path.resolve(workDirArg)

if (!workDir || !existsSync(path.join(workDir, 'src'))) {
  process.stderr.write('usage: node scripts/oracle-lint.mjs <workDir>  (workDir must contain src/)\n')
  process.exit(1)
}

const eslint = new ESLint({
  cwd: workDir,
  overrideConfigFile: true,
  allowInlineConfig: false,
  overrideConfig: [
    {
      files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
      languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
      plugins: { arch: plugin },
      rules: archRules,
    },
  ],
})

const resultList = await eslint.lintFiles(['src'])

const messages = resultList.flatMap((result) =>
  result.messages
    .filter((message) => message.severity === 2)
    .map((message) => ({
      ruleId: message.ruleId ?? 'fatal',
      file: path.relative(workDir, result.filePath),
      line: message.line,
      message: message.message,
    })),
)

const byRule = {}
for (const { ruleId } of messages) byRule[ruleId] = (byRule[ruleId] ?? 0) + 1

process.stdout.write(`${JSON.stringify({ errorCount: messages.length, byRule, messages }, null, 2)}\n`)
