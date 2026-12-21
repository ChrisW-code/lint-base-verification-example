import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '..')
const [arm, destArg] = process.argv.slice(2)

function fail(message) {
  process.stderr.write(`assemble: ${message}\n`)
  process.exit(1)
}

const armDir = path.join(repoRoot, 'experiment', 'arms', arm ?? '')
const isArm = Boolean(arm) && /^[a-z0-9-]+$/.test(arm) && existsSync(armDir) && statSync(armDir).isDirectory()
if (!isArm || !destArg) fail('usage: node scripts/assemble.mjs <arm directory name under experiment/arms/> <destDir>')
const usesArchRules = readFileSync(path.join(armDir, 'eslint.config.mjs'), 'utf8').includes('./eslint-rules/')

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
  cpSync(armDir, destDir, { recursive: true })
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
    `chore: assemble ${arm} arm`,
  ])
} catch (error) {
  fail(error.message)
}

process.stdout.write(`${destDir}\n`)
