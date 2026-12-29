// oxlint has no --no-inline-config, so this lints a copy of src/ with the
// `eslint-disable ... -- demo N` comments blanked out. Line numbers stay the same.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DEMO_COMMENT = /\/\*\s*eslint-disable[^\n]*?-- demo \d+[^\n]*?\*\/|\/\/\s*eslint-disable[^\n]*-- demo \d+[^\n]*/g

const repoRoot = path.resolve(import.meta.dirname, '..')
const copyRoot = mkdtempSync(path.join(os.tmpdir(), 'lint-demo-'))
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

  const oxlint = spawnSync(
    path.join(repoRoot, 'node_modules/.bin/oxlint'),
    ['-c', path.join(repoRoot, '.oxlintrc.json'), ...process.argv.slice(2), 'src'],
    { cwd: copyRoot, stdio: 'inherit' },
  )
  status = oxlint.status ?? 1
} finally {
  rmSync(copyRoot, { recursive: true, force: true })
}

process.exit(status)
