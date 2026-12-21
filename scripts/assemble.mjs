import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { GROUP_DIRS } from './groups.mjs'

const repoRoot = path.resolve(import.meta.dirname, '..')
const [group, destArg] = process.argv.slice(2)

function fail(message) {
  process.stderr.write(`assemble: ${message}\n`)
  process.exit(1)
}

const groupDir = Object.hasOwn(GROUP_DIRS, group ?? '') ? GROUP_DIRS[group] : undefined
if (!groupDir || !destArg) fail(`usage: node scripts/assemble.mjs <${Object.keys(GROUP_DIRS).join('|')}> <destDir>`)
const usesArchRules = readFileSync(path.join(groupDir, 'eslint.config.mjs'), 'utf8').includes('./eslint-rules/')

const destDir = path.resolve(destArg)
if (existsSync(destDir) && readdirSync(destDir).length > 0) fail(`${destDir} already exists and is not empty`)

function run(command, args) {
  execFileSync(command, args, { cwd: destDir, stdio: ['ignore', process.stderr, process.stderr] })
}

try {
  mkdirSync(destDir, { recursive: true })
  cpSync(path.join(repoRoot, 'experiment', 'base'), destDir, {
    recursive: true,
    filter: (source) => !['node_modules', '.next'].includes(path.basename(source)),
  })
  cpSync(groupDir, destDir, { recursive: true })
  if (usesArchRules) cpSync(path.join(repoRoot, 'eslint-rules'), path.join(destDir, 'eslint-rules'), {
    recursive: true,
    filter: (source) => path.basename(source) !== 'fixtures',
  })

  run('pnpm', ['install', '--frozen-lockfile'])
  run('git', ['init', '--quiet'])
  run('git', ['add', '--all'])
  run('git', [
    '-c',
    'user.name=experiment',
    '-c',
    'user.email=experiment@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--quiet',
    '--no-verify',
    '--message',
    `chore: assemble ${group} group`,
  ])
} catch (error) {
  fail(error.message)
}

process.stdout.write(`${destDir}\n`)
