import path from 'node:path'

const NEXT_RESERVED_FILE =
  /^(page|layout|loading|error|global-error|not-found|template|default|route|proxy|middleware)\.[jt]sx?$/
const CONFIG_FILE = /\.config\.[cm]?[jt]s$/

export const noDefaultExport = {
  meta: {
    type: 'problem',
    docs: { description: 'Use named exports except in Next reserved files and config files' },
    schema: [],
    messages: {
      noDefaultExport:
        "Default export is not allowed in '{{basename}}'. Use a named export (`export function Name() {}` / `export const name = ...`) and import it as `import { Name } from '...'`. Only Next reserved files (page, layout, loading, error, global-error, not-found, template, default, route, proxy/middleware) and *.config.* files may default-export.",
    },
  },
  create(context) {
    const basename = path.basename(context.filename)
    if (NEXT_RESERVED_FILE.test(basename) || CONFIG_FILE.test(basename)) return {}

    return {
      ExportDefaultDeclaration(node) {
        context.report({ node, messageId: 'noDefaultExport', data: { basename } })
      },
      ExportSpecifier(node) {
        if ((node.exported.name ?? node.exported.value) === 'default') {
          context.report({ node, messageId: 'noDefaultExport', data: { basename } })
        }
      },
    }
  },
}
