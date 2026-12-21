import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const experimentDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'experiment')
const exp2Dir = path.join(experimentDir, 'exp2')

export const DEFAULT_GROUPS = ['md', 'lint']

export const GROUP_DIRS = {
  md: path.join(experimentDir, 'md'),
  lint: path.join(experimentDir, 'lint'),
  ...Object.fromEntries(readdirSync(exp2Dir).map((name) => [name, path.join(exp2Dir, name)])),
}
