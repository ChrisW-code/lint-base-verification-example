// Wall-clock comparison of the ESLint and oxlint CLIs on this repo: `pnpm bench:linters`.
// Writes docs/bench-linters.json.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const ROUNDS = 5
const RUNS = 15
const SINGLE_FILE = 'src/features/feature-flag/flag-provider.server.tsx'

const repoRoot = path.resolve(import.meta.dirname, '..')
const outPath = path.join(repoRoot, 'docs/bench-linters.json')
const bin = (name) => path.join(repoRoot, 'node_modules/.bin', name)

const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'bench-linters-'))
const builtinOnlyConfig = path.join(tmpDir, 'oxlintrc.json')
const config = JSON.parse(readFileSync(path.join(repoRoot, '.oxlintrc.json'), 'utf8'))
delete config.$schema
delete config.jsPlugins
config.rules = Object.fromEntries(Object.entries(config.rules).filter(([ruleId]) => !ruleId.startsWith('arch/')))
writeFileSync(builtinOnlyConfig, JSON.stringify(config))

const caseList = [
  ['whole project', 'eslint', bin('eslint'), ['src']],
  ['whole project', 'oxlint', bin('oxlint'), ['src']],
  ['whole project', 'oxlint, built-in rules only', bin('oxlint'), ['-c', builtinOnlyConfig, 'src']],
  ['one file', 'eslint', bin('eslint'), [SINGLE_FILE]],
  ['one file', 'oxlint', bin('oxlint'), [SINGLE_FILE]],
]

function time(command, args) {
  const start = performance.now()
  const result = spawnSync(command, args, { cwd: repoRoot, encoding: 'utf8' })
  const elapsed = performance.now() - start
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} exited ${result.status}\n${result.stdout}${result.stderr}`)
  return elapsed
}

const round = (ms) => Math.round(ms * 10) / 10
const roundRunList = caseList.map(() => [])
try {
  for (const [, , command, args] of caseList) time(command, args)
  // Rounds are interleaved across the cases so that drift in machine load hits every case alike.
  for (let roundIndex = 0; roundIndex < ROUNDS; roundIndex += 1) {
    caseList.forEach(([, , command, args], caseIndex) => {
      roundRunList[caseIndex].push(Array.from({ length: RUNS }, () => time(command, args)).toSorted((a, b) => a - b))
    })
  }
} finally {
  rmSync(tmpDir, { recursive: true, force: true })
}

const rows = caseList.map(([scope, linter, command, args], caseIndex) => {
  const roundMedianMs = roundRunList[caseIndex].map((runs) => round(runs[Math.floor(RUNS / 2)]))
  const allRuns = roundRunList[caseIndex].flat()
  return {
    scope,
    linter,
    command: [path.basename(command), ...args.map((arg) => (arg === builtinOnlyConfig ? '<config without arch rules>' : arg))].join(' '),
    meanMs: Math.round(roundMedianMs.reduce((sum, ms) => sum + ms, 0) / ROUNDS),
    roundMedianMs,
    minMs: Math.round(Math.min(...allRuns)),
    maxMs: Math.round(Math.max(...allRuns)),
    roundRunsMs: roundRunList[caseIndex].map((runs) => runs.map(round)),
  }
})

const version = (name) => JSON.parse(readFileSync(path.join(repoRoot, 'node_modules', name, 'package.json'), 'utf8')).version
const bench = {
  machine: {
    cpu: os.cpus()[0].model,
    cores: os.cpus().length,
    node: process.version,
    eslint: version('eslint'),
    oxlint: version('oxlint'),
    date: new Date().toISOString().slice(0, 10),
  },
  files: readdirSync(path.join(repoRoot, 'src'), { recursive: true }).filter((name) => /\.tsx?$/.test(name)).length,
  warmupRuns: 1,
  rounds: ROUNDS,
  runsPerRound: RUNS,
  meanMs: 'mean of the per-round medians',
  results: rows,
}

writeFileSync(outPath, `${JSON.stringify(bench, null, 2)}\n`)
console.table(rows.map(({ scope, linter, meanMs, roundMedianMs, minMs, maxMs }) => ({ scope, linter, meanMs, roundMedianMs: roundMedianMs.join(' / '), minMs, maxMs })))
