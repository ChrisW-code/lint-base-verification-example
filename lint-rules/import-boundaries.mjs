import fs from 'node:fs'
import path from 'node:path'

const CLIENT_FILE = /\.client\.tsx?$/
const SERVER_MODULE = /\.server(\.tsx?)?$/
const SERVER_FILE = /\.server\.tsx?$/
const NEXT_SERVER_ENTRY_FILE = /^(page|layout|template|default|route|proxy|middleware)\.tsx?$/
const CONTENT_OWNER = /^(src\/app(?:\/.*)?)\/_content(?:\/|$)/
const DEEP_RELATIVE = /^(?:\.\/)*\.\.\/\.\.(?:\/|$)/

const FORBIDDEN_LAYERS = {
  features: ['app'],
  components: ['features', 'app'],
  hooks: ['features', 'app'],
  stores: ['features', 'app'],
  libs: ['features', 'app'],
  endpoints: ['app', 'features', 'components'],
}

function toSrcPath(filename) {
  const normalized = filename.split(path.sep).join('/')
  const srcIndex = normalized.lastIndexOf('/src/')
  if (srcIndex !== -1) return normalized.slice(srcIndex + 1)
  return normalized.startsWith('src/') ? normalized : undefined
}

function resolveSpecifier(specifier, importerPath) {
  if (specifier.startsWith('@/')) return `src/${specifier.slice(2)}`
  if (specifier.startsWith('.')) return path.posix.join(path.posix.dirname(importerPath), specifier)
  return undefined
}

const LEADING_COMMENTS = /^(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*/

function isServerActionFile(root, target) {
  for (const candidate of [target, `${target}.ts`, `${target}.tsx`]) {
    let source
    try {
      source = fs.readFileSync(path.join(root, candidate), 'utf8')
    } catch {
      continue
    }
    return /^['"]use server['"]/.test(source.replace(LEADING_COMMENTS, ''))
  }
  return false
}

function layerOf(srcPath) {
  return srcPath.split('/')[1]
}

function isTypeOnly(node) {
  if (node.importKind === 'type' || node.exportKind === 'type') return true
  const specifiers = node.specifiers ?? []
  return specifiers.length > 0 && specifiers.every((specifier) => specifier.importKind === 'type')
}

export const importBoundaries = {
  meta: {
    type: 'problem',
    docs: { description: 'Enforce client/server, _content, layer direction and relative-depth import boundaries' },
    schema: [],
    messages: {
      clientImportsServer:
        "Client file must not import server module '{{specifier}}'. Call it from a server component (a page, a layout or a *.server.tsx component) and pass the result down as props; `import type` is allowed if you only need its types. The one server module a client file may import is a Server Action file: a *.server.ts whose first line is 'use server'.",
      unmarkedImportsServer:
        "'{{specifier}}' is a server module, but '{{basename}}' is not named *.server.*, so nothing keeps this file on the server. Rename it to '{{serverName}}' and start it with `import 'server-only'`. Only *.server.* files and Next server entry files (page, layout, route, ...) may import a server module; `import type` is always allowed.",
      contentPrivate:
        "'{{specifier}}' is private to the route '{{owner}}': files in a _content folder may only be imported from inside that route's directory. Move the shared code to src/features/<domain>/ or src/components/ and import it from there in both places.",
      layerDirection:
        "src/{{from}} must not import from src/{{to}} ('{{specifier}}'). Allowed direction is app -> features -> components/hooks/stores/libs, and endpoints import none of app/features/components. Move the imported code down into src/{{from}} (or a lower layer), or move this file up into src/{{to}}.",
      deepRelative:
        "Relative import '{{specifier}}' climbs two or more levels. Use the '@/' alias instead, e.g. '{{alias}}'.",
    },
  },
  create(context) {
    const importerPath = toSrcPath(context.filename)
    if (!importerPath) return {}

    const importerIsClient =
      CLIENT_FILE.test(importerPath) ||
      context.sourceCode.ast.body.some((statement) => statement.directive === 'use client')
    const basename = path.basename(context.filename)
    const importerIsServer = SERVER_FILE.test(basename) || NEXT_SERVER_ENTRY_FILE.test(basename)
    const root = context.filename.split(path.sep).join('/').slice(0, -importerPath.length)
    const importerLayer = layerOf(importerPath)

    function check(node) {
      const source = node.source
      if (!source || typeof source.value !== 'string') return
      const specifier = source.value
      const target = resolveSpecifier(specifier, importerPath)
      if (!target) return

      if (DEEP_RELATIVE.test(specifier)) {
        context.report({
          node: source,
          messageId: 'deepRelative',
          data: { specifier, alias: target.startsWith('src/') ? `@/${target.slice(4)}` : '@/...' },
        })
      }

      if (SERVER_MODULE.test(target) && !isTypeOnly(node) && !isServerActionFile(root, target)) {
        if (importerIsClient) {
          context.report({ node: source, messageId: 'clientImportsServer', data: { specifier } })
        } else if (!importerIsServer) {
          context.report({
            node: source,
            messageId: 'unmarkedImportsServer',
            data: { specifier, basename, serverName: basename.replace(/\.(tsx?)$/, '.server.$1') },
          })
        }
      }

      const owner = target.match(CONTENT_OWNER)?.[1]
      if (owner && !importerPath.startsWith(`${owner}/`)) {
        context.report({ node: source, messageId: 'contentPrivate', data: { specifier, owner } })
      }

      const targetLayer = target.startsWith('src/') ? layerOf(target) : undefined
      if (FORBIDDEN_LAYERS[importerLayer]?.includes(targetLayer)) {
        context.report({
          node: source,
          messageId: 'layerDirection',
          data: { specifier, from: importerLayer, to: targetLayer },
        })
      }
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    }
  },
}
