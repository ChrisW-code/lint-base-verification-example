import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { ESLint } from 'eslint'
import tseslint from 'typescript-eslint'

import { archRules, plugin } from '../eslint-rules/index.mjs'

const RUNS = 5
const REAL_LABEL = 'production Next.js app (private)'
const HOOK_PATH = '.claude/hooks/lint-edited-file.mjs'
const TOY_CLEAN_FILE = 'src/components/page-header.tsx'

const repoRoot = path.resolve(import.meta.dirname, '..')
const scriptPath = path.join(repoRoot, 'scripts/bench-lint.mjs')
const ruleIdList = Object.keys(archRules)

const files = ['**/*.{ts,tsx}']
const parseOnlyConfig = [
  { files, languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } },
]
const archConfig = [...parseOnlyConfig, { files, plugins: { arch: plugin }, rules: archRules }]
const archPlusRecommendedConfig = [...parseOnlyConfig, ...tseslint.configs.recommended, archConfig[1]]

function lint(cwd, overrideConfig, patternList, stats = false) {
  return new ESLint({
    cwd,
    overrideConfigFile: true,
    overrideConfig,
    allowInlineConfig: false,
    cache: false,
    fix: false,
    stats,
  }).lintFiles(patternList)
}

const {
  values: { out: outPath = path.join(repoRoot, 'results/bench.json'), single: singleFile },
  positionals: [realDirArg],
} = parseArgs({ options: { out: { type: 'string' }, single: { type: 'string' } }, allowPositionals: true })
const realDir = realDirArg && path.resolve(realDirArg)

if (singleFile) {
  await lint(realDir, archConfig, [singleFile])
  process.exit(0)
}

function median(valueList) {
  const sorted = valueList.toSorted((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function round(ms) {
  return Math.round(ms * 10) / 10
}

async function measure(label, run) {
  await run()
  const runs = []
  for (let index = 0; index < RUNS; index += 1) {
    const start = performance.now()
    await run()
    runs.push(round(performance.now() - start))
  }
  const timing = { medianMs: median(runs), minMs: Math.min(...runs), maxMs: Math.max(...runs), runs }
  process.stderr.write(`${label}: median ${timing.medianMs}ms (min ${timing.minMs}, max ${timing.maxMs})\n`)
  return timing
}

function exec(command, args, options) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options })
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} exited ${result.status}\n${result.stdout}${result.stderr}`)
}

function assemble(scratchDir, group) {
  const groupDir = path.join(scratchDir, group)
  exec(process.execPath, [path.join(repoRoot, 'scripts/assemble.mjs'), group, groupDir])
  return groupDir
}

function runHook(groupDir) {
  exec(process.execPath, [path.join(groupDir, HOOK_PATH)], {
    cwd: groupDir,
    env: { ...process.env, CLAUDE_PROJECT_DIR: groupDir },
    input: JSON.stringify({ cwd: groupDir, tool_input: { file_path: path.join(groupDir, TOY_CLEAN_FILE) } }),
  })
}

async function measureReal() {
  const parseOnly = await measure('real parse only', () => lint(realDir, parseOnlyConfig, ['src']))
  const archRulesTiming = await measure('real arch rules', () => lint(realDir, archConfig, ['src']))
  const archPlusRecommended = await measure('real arch + recommended', () =>
    lint(realDir, archPlusRecommendedConfig, ['src']),
  )

  const statsRunList = []
  for (let index = 0; index < RUNS; index += 1) statsRunList.push(await lint(realDir, archConfig, ['src'], true))
  const resultList = statsRunList[0]

  const perRuleMs = Object.fromEntries(
    ruleIdList.map((ruleId) => [
      ruleId,
      round(
        median(
          statsRunList.map((runResultList) =>
            runResultList
              .flatMap((result) => result.stats?.times.passes ?? [])
              .reduce((sum, pass) => sum + (pass.rules?.[ruleId]?.total ?? 0), 0),
          ),
        ),
      ),
    ]),
  )

  const violationsByRule = Object.fromEntries(ruleIdList.map((ruleId) => [ruleId, 0]))
  for (const { ruleId } of resultList.flatMap((result) => result.messages)) {
    if (ruleId in violationsByRule) violationsByRule[ruleId] += 1
  }

  const bySize = resultList.map((result) => result.filePath).toSorted((a, b) => statSync(a).size - statSync(b).size)
  const midSizedFile = bySize[Math.floor(bySize.length / 2)]
  const singleFileArch = await measure('real single file (arch, new process)', () =>
    exec(process.execPath, [scriptPath, realDir, '--single', midSizedFile]),
  )

  return {
    label: REAL_LABEL,
    files: resultList.length,
    fatalParseErrors: resultList.filter((result) => result.messages.some((message) => message.fatal)).length,
    parseOnly,
    archRules: archRulesTiming,
    archPlusRecommended,
    perRuleMs,
    violationsByRule,
    singleFileArch,
  }
}

const scratchDir = mkdtempSync(path.join(os.tmpdir(), 'bench-lint-'))

try {
  const mdDir = assemble(scratchDir, 'md')
  const archDir = assemble(scratchDir, 'lint')

  const toy = {
    lintMd: await measure('toy pnpm lint (md)', () => exec('pnpm', ['lint'], { cwd: mdDir })),
    lintArch: await measure('toy pnpm lint (arch)', () => exec('pnpm', ['lint'], { cwd: archDir })),
    hookMd: await measure('toy hook (md)', () => runHook(mdDir)),
    hookArch: await measure('toy hook (arch)', () => runHook(archDir)),
  }

  const bench = {
    machine: {
      cpu: os.cpus()[0].model,
      cores: os.cpus().length,
      node: process.version,
      eslint: ESLint.version,
      date: new Date().toISOString().slice(0, 10),
    },
    toy,
    real: realDir ? await measureReal() : null,
  }

  mkdirSync(path.dirname(outPath), { recursive: true })
  writeFileSync(outPath, `${JSON.stringify(bench, null, 2)}\n`)
} finally {
  rmSync(scratchDir, { recursive: true, force: true })
}
