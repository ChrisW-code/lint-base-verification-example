import path from 'node:path'

const CLIENT_ONLY_REACT_API = new Set([
  'useState',
  'useEffect',
  'useLayoutEffect',
  'useReducer',
  'useRef',
  'useContext',
  'createContext',
  'useSyncExternalStore',
  'useTransition',
  'useOptimistic',
  'useActionState',
])

const CLIENT_FILE = /\.client\.tsx?$/
const NEXT_CLIENT_BOUNDARY_FILE = /^(error|global-error)\.tsx?$/

export default {
  meta: {
    type: 'problem',
    docs: { description: "A file has 'use client' if and only if its name ends with .client.ts(x)" },
    schema: [],
    messages: {
      missingDirective:
        "'{{basename}}' is named *.client.* but has no 'use client' directive. Add 'use client' as the first line of the file, or drop the .client infix if the file needs no client-side API.",
      missingSuffix:
        "'{{basename}}' has the 'use client' directive but is not named *.client.ts(x). Rename it to '{{suggested}}' and update its importers. page.tsx / layout.tsx can never be client files: keep them as server components and move the interactive part into a separate *.client.tsx file that they render.",
      clientApiInServerFile:
        "'{{name}}' from 'react' only works in a client file, but '{{basename}}' is not one. Move the code that uses it into a file named '{{suggested}}' that starts with 'use client', and import that file here. page.tsx / layout.tsx must stay server components.",
    },
  },
  create(context) {
    const basename = path.basename(context.filename)
    if (NEXT_CLIENT_BOUNDARY_FILE.test(basename)) return {}

    const isClientFile = CLIENT_FILE.test(basename)
    const suggested = basename.replace(/\.(tsx?)$/, '.client.$1')

    return {
      Program(node) {
        const hasDirective = node.body.some((statement) => statement.directive === 'use client')
        if (isClientFile && !hasDirective) {
          context.report({ node, loc: { line: 1, column: 0 }, messageId: 'missingDirective', data: { basename } })
        }
        if (!isClientFile && hasDirective) {
          context.report({ node, loc: { line: 1, column: 0 }, messageId: 'missingSuffix', data: { basename, suggested } })
        }
      },
      ImportDeclaration(node) {
        if (isClientFile || node.source.value !== 'react' || node.importKind === 'type') return
        for (const specifier of node.specifiers) {
          if (
            specifier.type === 'ImportSpecifier' &&
            specifier.importKind !== 'type' &&
            CLIENT_ONLY_REACT_API.has(specifier.imported.name)
          ) {
            context.report({
              node: specifier,
              messageId: 'clientApiInServerFile',
              data: { name: specifier.imported.name, basename, suggested },
            })
          }
        }
      },
    }
  },
}
