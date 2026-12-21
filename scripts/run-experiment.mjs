#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_ARMS = ['md', 'lint']
const ARMS = readdirSync(join(REPO, 'experiment', 'arms'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
const TASKS = {
  'provider-gate': [{ route: '/dashboard', expect: ['Dashboard overview', 'V2 enabled'] }],
  'cross-route-reuse': [
    { route: '/inference', expect: ['llama-prod'] },
    { route: '/deployment', expect: ['qwen-staging'] },
  ],
  'server-data-into-client': [{ route: '/deployment', expect: ['us-west-demo'] }],
}
const ALLOWED_TOOLS = [
  'Read',
  'Edit',
  'Write',
  'Glob',
  'Grep',
  'TodoWrite',
  ...['pnpm', 'node', 'ls', 'grep', 'find', 'git status', 'git diff'].flatMap((command) => [
    `Bash(${command})`,
    `Bash(${command} *)`,
  ]),
].join(',')
const CLAUDE_TIMEOUT_MS = 15 * 60 * 1000
const MAX_BUDGET_USD = '3'
const ESLINT_ERROR_LINE = /^\s+\d+:\d+\s+error\s+.*\s(\S+)$/gm
const INSTRUCTIONS_NOT_LOADED_ROOT = '/private/tmp/claude-501'
const PARENT_SESSION_ENV =
  /^(CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_PLUGIN_DATA|CLAUDE_CODE_(CHILD_|BRIDGE_|MESSAGING_|SESSION_|ENTRYPOINT|EXECPATH|STARTER_).*)$/

const HELP = `Usage: node scripts/run-experiment.mjs [options]

Options:
  --task <name|all>      ${Object.keys(TASKS).join(' | ')} | all (default: all)
  --arm <names|all>      comma-separated arm names under experiment/arms/; all = md,lint (default: all)
  --runs <n>             repetitions per task x arm (default: 3)
  --model <id>           model for headless Claude Code (default: claude-sonnet-5-5)
  --concurrency <n>      runs in parallel (default: 3)
  --out <path>           results JSON; diffs go next to it, in runs/ for results.json and
                         runs-<suffix>/ for results-<suffix>.json (default: results/exp1/results.json)
  --workroot <dir>       parent of the per-run work dirs (default: a fresh dir under the OS temp dir)
  --dry-run              skip the claude invocation and score the untouched assembled app
  --help                 show this help`

const { values: options } = parseArgs({
  options: {
    task: { type: 'string', default: 'all' },
    arm: { type: 'string', default: 'all' },
    runs: { type: 'string', default: '3' },
    model: { type: 'string', default: 'claude-sonnet-5-5' },
    concurrency: { type: 'string', default: '3' },
    out: { type: 'string', default: join(REPO, 'results', 'exp1', 'results.json') },
    workroot: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
})

if (options.help) {
  console.log(HELP)
  process.exit(0)
}

const fail = (message) => {
  console.error(`${message}\n\n${HELP}`)
  process.exit(1)
}

const taskNames = options.task === 'all' ? Object.keys(TASKS) : [options.task]
const armNames = options.arm === 'all' ? DEFAULT_ARMS : options.arm.split(',')
const runs = Number(options.runs)
const concurrency = Number(options.concurrency)
if (taskNames.some((task) => !TASKS[task])) fail(`Unknown task: ${options.task}`)
if (armNames.some((arm) => !ARMS.includes(arm))) fail(`Unknown arm: ${options.arm}`)
if (!Number.isInteger(runs) || runs < 1) fail('--runs must be a positive integer')
if (!Number.isInteger(concurrency) || concurrency < 1) fail('--concurrency must be a positive integer')

const out = resolve(options.out)
const runsDirName = basename(out, '.json').replace(/^.*?(-|$)/, 'runs$1')
const runsDir = join(dirname(out), runsDirName)
const workroot = realpathSync(
  options.workroot
    ? (mkdirSync(resolve(options.workroot), { recursive: true }), resolve(options.workroot))
    : mkdtempSync(join(tmpdir(), 'lint-vs-md-')),
)
if (!relative(REPO, workroot).startsWith('..')) fail('--workroot must be outside the repo')
if (!options['dry-run'] && !relative(INSTRUCTIONS_NOT_LOADED_ROOT, workroot).startsWith('..')) {
  fail(`--workroot under ${INSTRUCTIONS_NOT_LOADED_ROOT} is only allowed with --dry-run: project CLAUDE.md is not loaded there`)
}
mkdirSync(runsDir, { recursive: true })

const liveGroups = new Set()
const killGroup = (pid) => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {}
  liveGroups.delete(pid)
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    for (const pid of [...liveGroups]) killGroup(pid)
    process.exit(130)
  })
}

const sanitize = (text) => String(text).replaceAll(homedir(), '~').trim().slice(-400)

const run = (command, args, { cwd = REPO, input = '', timeoutMs = 10 * 60 * 1000, env = process.env } = {}) =>
  new Promise((done) => {
    const child = spawn(command, args, { cwd, env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let settled = false
    const finish = (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      liveGroups.delete(child.pid)
      done({ code, stdout, stderr, timedOut })
    }
    const timer = setTimeout(() => {
      timedOut = true
      killGroup(child.pid)
    }, timeoutMs)
    if (child.pid) liveGroups.add(child.pid)
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    child.stdin.on('error', () => {})
    child.on('error', (error) => {
      stderr += error.message
      finish(-1)
    })
    child.on('close', finish)
    child.stdin.end(input)
  })

const runOrThrow = async (command, args, runOptions) => {
  const result = await run(command, args, runOptions)
  if (result.timedOut) throw new Error('timed out')
  if (result.code !== 0) throw new Error(`exit ${result.code}: ${sanitize(result.stderr || result.stdout)}`)
  return result.stdout
}

const claudeEnv = () => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !PARENT_SESSION_ENV.test(key))),
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
})

const claudeArgs = (model) => [
  '-p',
  '--model',
  model,
  '--output-format',
  'stream-json',
  '--verbose',
  '--include-hook-events',
  '--setting-sources',
  'project',
  '--strict-mcp-config',
  '--no-session-persistence',
  '--permission-mode',
  'acceptEdits',
  '--max-budget-usd',
  MAX_BUDGET_USD,
  '--settings',
  '{"autoMemoryEnabled":false}',
  '--allowedTools',
  ALLOWED_TOOLS,
]

const runClaude = async (workDir, prompt, record) => {
  const result = await run('claude', claudeArgs(options.model), {
    cwd: workDir,
    input: prompt,
    timeoutMs: CLAUDE_TIMEOUT_MS,
    env: claudeEnv(),
  })
  if (result.timedOut) throw new Error('timed out after 15 min')
  const events = result.stdout.split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {
      return []
    }
  })
  const json = events.findLast((event) => event.type === 'result')
  if (!json) throw new Error(`exit ${result.code}, no result event: ${sanitize(result.stderr)}`)
  const hookBlockList = events.filter(
    (event) => event.subtype === 'hook_response' && event.hook_event === 'PostToolUse' && event.exit_code === 2,
  )
  const hookRuleCounts = {}
  for (const { stderr = '' } of hookBlockList) {
    for (const [, ruleId] of stderr.matchAll(ESLINT_ERROR_LINE)) hookRuleCounts[ruleId] = (hookRuleCounts[ruleId] ?? 0) + 1
  }
  Object.assign(record, {
    hookBlocks: hookBlockList.length,
    hookRuleCounts,
    models: Object.keys(json.modelUsage ?? {}),
    subtype: json.subtype ?? null,
    duration_ms: json.duration_ms ?? null,
    duration_api_ms: json.duration_api_ms ?? null,
    num_turns: json.num_turns ?? null,
    total_cost_usd: json.total_cost_usd ?? null,
    usage: json.usage ?? null,
    is_error: json.is_error ?? null,
    permission_denials: json.permission_denials ?? [],
  })
  if (result.code !== 0) throw new Error(`exit ${result.code} (${json.subtype ?? 'unknown'})`)
}

const saveDiff = async (workDir, id) => {
  await runOrThrow('git', ['add', '-A'], { cwd: workDir })
  const rootCommit = (await runOrThrow('git', ['rev-list', '--max-parents=0', 'HEAD'], { cwd: workDir })).trim()
  const diff = await runOrThrow('git', ['diff', '--cached', rootCommit], { cwd: workDir })
  writeFileSync(join(runsDir, `${id}.diff`), diff)
  return `${runsDirName}/${id}.diff`
}

const freePort = () =>
  new Promise((done, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => done(port))
    })
  })

const withoutScripts = (html) => html.replace(/<script\b[\s\S]*?<\/script>/gi, '')

const checkHtml = async (workDir, checks) => {
  const port = await freePort()
  const server = spawn('pnpm', ['start'], {
    cwd: workDir,
    env: { ...process.env, PORT: String(port) },
    detached: true,
    stdio: 'ignore',
  })
  server.on('error', () => {})
  if (!server.pid) throw new Error('pnpm start did not spawn')
  liveGroups.add(server.pid)
  try {
    const origin = `http://127.0.0.1:${port}`
    const deadline = Date.now() + 45 * 1000
    for (;;) {
      try {
        await fetch(origin + checks[0].route, { signal: AbortSignal.timeout(5000) })
        break
      } catch {
        if (Date.now() > deadline) throw new Error('server did not answer within 45 s')
        await sleep(500)
      }
    }
    const results = []
    for (const { route, expect } of checks) {
      const response = await fetch(origin + route, { signal: AbortSignal.timeout(15 * 1000) })
      const html = withoutScripts(await response.text())
      results.push({
        route,
        status: response.status,
        found: Object.fromEntries(expect.map((text) => [text, html.includes(text)])),
      })
    }
    return results
  } finally {
    killGroup(server.pid)
  }
}

const runOne = async ({ task, arm, n }) => {
  const id = `${task}-${arm}-${n}`
  const workDir = join(workroot, id)
  const record = { task, arm, run: n, model: options.model, dryRun: options['dry-run'] }
  const errors = []
  const step = async (name, action) => {
    try {
      await action()
      return true
    } catch (error) {
      errors.push(`${name}: ${sanitize(error.message)}`)
      return false
    }
  }

  await step('agents-md', async () => {
    const agentsMd = readFileSync(join(REPO, 'experiment', 'arms', arm, 'AGENTS.md'), 'utf8')
    record.agentsMdBytes = Buffer.byteLength(agentsMd)
    record.agentsMdWords = agentsMd.split(/\s+/).filter(Boolean).length
  })

  const assembled = await step('assemble', () => runOrThrow('node', ['scripts/assemble.mjs', arm, workDir]))
  if (assembled) {
    if (!options['dry-run']) {
      await step('claude', async () => {
        const prompt = readFileSync(join(REPO, 'experiment', 'tasks', `${task}.md`), 'utf8')
        await runClaude(workDir, prompt, record)
      })
    }
    await step('diff', async () => {
      record.diffFile = await saveDiff(workDir, id)
    })
    await step('oracle', async () => {
      const oracle = JSON.parse(await runOrThrow('node', ['scripts/oracle-lint.mjs', workDir]))
      record.errorCount = oracle.errorCount
      record.byRule = oracle.byRule
    })
    await step('build', async () => {
      const build = await run('pnpm', ['build'], { cwd: workDir })
      record.buildExitCode = build.timedOut ? null : build.code
      if (build.timedOut) throw new Error('timed out')
    })
    if (record.buildExitCode === 0) {
      await step('html', async () => {
        record.html = await checkHtml(workDir, TASKS[task])
        record.htmlOk = record.html.every(
          ({ status, found }) => status === 200 && Object.values(found).every(Boolean),
        )
      })
    }
  }

  record.error = errors.length > 0 ? errors.join(' | ') : null
  return record
}

const appendRecord = (record) => {
  const records = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : []
  records.push(record)
  writeFileSync(`${out}.tmp`, `${JSON.stringify(records, null, 2)}\n`)
  renameSync(`${out}.tmp`, out)
}

const jobs = taskNames.flatMap((task) =>
  armNames.flatMap((arm) => Array.from({ length: runs }, (_, index) => ({ task, arm, n: index + 1 }))),
)

console.log(`${jobs.length} run(s), concurrency ${concurrency}, model ${options.model}${options['dry-run'] ? ', dry run' : ''}`)

await Promise.all(
  Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const record = await runOne(job).catch((error) => ({ ...job, error: sanitize(error.message) }))
      appendRecord(record)
      console.log(
        [
          `${record.task}-${record.arm}-${record.run ?? job.n}`,
          `oracle=${record.errorCount ?? '-'}`,
          `build=${record.buildExitCode ?? '-'}`,
          `html=${record.htmlOk ?? '-'}`,
          `cost=${record.total_cost_usd ?? '-'}`,
          `turns=${record.num_turns ?? '-'}`,
          record.error ? `error=${record.error}` : '',
        ]
          .filter(Boolean)
          .join('  '),
      )
    }
  }),
)

console.log(`results: ${relative(process.cwd(), out) || out}`)
