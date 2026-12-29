import path from 'node:path'

const BROWSER_GLOBAL = new Set(['document', 'window', 'localStorage', 'sessionStorage', 'navigator'])
const SERVER_MODULE = new Set(['next/headers'])

const CLIENT_FILE = /\.client\.tsx?$/
const SERVER_FILE = /\.server\.tsx?$/
const NEXT_SERVER_ENTRY_FILE = /^(page|layout|template|default|route|proxy|middleware)\.tsx?$/

export const runtimeApiSuffix = {
  meta: {
    type: 'problem',
    docs: {
      description:
        "Browser-only APIs need a 'use client' file; server-only APIs and Server Actions need a *.server.* file",
    },
    schema: [],
    messages: {
      browserApiOutsideClient:
        "'{{name}}' only exists in the browser, but '{{basename}}' has no 'use client' directive, so nothing says where this code runs. Decide it now. If the first render needs this value, read it on the server instead (for a cookie: `cookies()` from 'next/headers' in a *.server.ts file) and pass it down as props. If it is truly browser-only (an event handler, a subscription), say so: add 'use client' as the first line (naming the file '{{clientName}}' as well is optional). Do not hide the choice behind a `typeof {{name}}` check.",
      serverApiOutsideServer:
        "'{{source}}' only works on the server, but '{{basename}}' is not named *.server.*. Move the code that uses it into '{{serverName}}' (starting with `import 'server-only'`), call it from a page, layout or route handler, and pass the result down as props.",
      serverActionOutsideServer:
        "'use server' marks a Server Action, but '{{basename}}' is not named *.server.*. Server Actions live in their own file: move this one to '{{serverName}}' with 'use server' as its first line, and import it where it is called.",
    },
  },
  create(context) {
    const basename = path.basename(context.filename)
    const isNamedServer = SERVER_FILE.test(basename)
    const isServerFile = isNamedServer || NEXT_SERVER_ENTRY_FILE.test(basename)
    const withInfix = (infix) => basename.replace(/(\.(client|server))?\.(tsx?)$/, `.${infix}.$3`)

    return {
      ImportDeclaration(node) {
        if (isServerFile || node.importKind === 'type' || !SERVER_MODULE.has(node.source.value)) return
        context.report({
          node: node.source,
          messageId: 'serverApiOutsideServer',
          data: { source: node.source.value, basename, serverName: withInfix('server') },
        })
      },
      'ExpressionStatement[directive="use server"]'(node) {
        if (isNamedServer) return
        context.report({
          node,
          messageId: 'serverActionOutsideServer',
          data: { basename, serverName: withInfix('server') },
        })
      },
      'Program:exit'(node) {
        if (CLIENT_FILE.test(basename) || node.body.some((statement) => statement.directive === 'use client')) return
        const reported = new Set()
        for (const { identifier } of context.sourceCode.getScope(node).through) {
          if (!BROWSER_GLOBAL.has(identifier.name) || reported.has(identifier.name)) continue
          reported.add(identifier.name)
          context.report({
            node: identifier,
            messageId: 'browserApiOutsideClient',
            data: { name: identifier.name, basename, clientName: withInfix('client') },
          })
        }
      },
    }
  },
}
