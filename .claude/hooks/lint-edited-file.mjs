import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const input = JSON.parse(readFileSync(0, 'utf8'))
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd
const filePath = input.tool_input?.file_path
const relativePath = filePath ? path.relative(projectDir, path.resolve(projectDir, filePath)) : ''

if (
  !/^(src\/.+\.tsx?|lint-rules\/.+\.mjs)$/.test(relativePath.split(path.sep).join('/')) ||
  !existsSync(path.join(projectDir, relativePath))
) {
  process.exit(0)
}

const oxlint = spawnSync(path.join(projectDir, 'node_modules/.bin/oxlint'), ['--quiet', relativePath], {
  cwd: projectDir,
  encoding: 'utf8',
})

if (oxlint.status === 0) process.exit(0)

process.stderr.write(
  `oxlint found errors in ${relativePath}. Fix them before continuing:\n${oxlint.stdout}${oxlint.stderr}`,
)
process.exit(2)
