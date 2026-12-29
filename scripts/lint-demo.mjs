// oxlint has no flag to ignore inline disable comments, so this lints a copy of src/ with the
// `oxlint-disable ... -- demo N` comments blanked out. Line numbers stay the same.
//
//   pnpm lint:demo              print the errors, exit 1 when there are any
//   pnpm lint:demo --expect=7   exit 0 only when there are exactly 7 errors (used by CI)
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

const DEMO_COMMENT = /\/\*\s*oxlint-disable[^\n]*?-- demo \d+[^\n]*?\*\/|\/\/\s*oxlint-disable[^\n]*-- demo \d+[^\n]*/g

const {
  values: { expect },
} = parseArgs({ options: { expect: { type: 'string' } } })

const repoRoot = path.resolve(import.meta.dirname, '..')
const copyRoot = mkdtempSync(path.join(os.tmpdir(), 'lint-demo-'))

function oxlint(extraArgs, stdio) {
  return spawnSync(
    path.join(repoRoot, 'node_modules/.bin/oxlint'),
    ['-c', path.join(repoRoot, '.oxlintrc.json'), ...extraArgs, 'src'],
    { cwd: copyRoot, encoding: 'utf8', stdio },
  )
}

let status = 1

try {
  cpSync(path.join(repoRoot, 'src'), path.join(copyRoot, 'src'), { recursive: true })

  for (const entry of readdirSync(path.join(copyRoot, 'src'), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name)) continue
    const filePath = path.join(entry.parentPath, entry.name)
    const source = readFileSync(filePath, 'utf8')
    const stripped = source.replace(DEMO_COMMENT, '')
    if (stripped !== source) writeFileSync(filePath, stripped)
  }

  if (expect === undefined) {
    status = oxlint([], 'inherit').status ?? 1
  } else {
    const errorCount = JSON.parse(oxlint(['-f', 'json'], 'pipe').stdout).diagnostics.filter(
      (diagnostic) => diagnostic.severity === 'error',
    ).length
    console.log(`demo violations: ${errorCount} errors, expected ${expect}`)
    status = errorCount === Number(expect) ? 0 : 1
  }
} finally {
  rmSync(copyRoot, { recursive: true, force: true })
}

process.exit(status)
