import path from 'node:path'

const BROWSER_GLOBAL = new Set(['document', 'window', 'localStorage', 'sessionStorage', 'navigator'])
const SERVER_MODULE = new Set(['next/headers'])

const CLIENT_FILE = /\.client\.tsx?$/
const SERVER_FILE = /\.server\.tsx?$/
const NEXT_SERVER_ENTRY_FILE = /^(page|layout|template|default|route|proxy|middleware)\.tsx?$/

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Browser-only APIs live in *.client.* files and server-only APIs in *.server.* files' },
    schema: [],
    messages: {
      browserApiOutsideClient:
        "'{{name}}' only exists in the browser, but '{{basename}}' is not named *.client.*, so nothing says where this code runs. Decide it now. If the first render needs this value, read it on the server instead (for a cookie: `cookies()` from 'next/headers' in a *.server.ts file) and pass it down as props. If it is truly browser-only (an event handler, a subscription), move it into '{{clientName}}'. Do not hide the choice behind a `typeof {{name}}` check.",
      serverApiOutsideServer:
        "'{{source}}' only works on the server, but '{{basename}}' is not named *.server.*. Move the code that uses it into '{{serverName}}' (starting with `import 'server-only'`), call it from a page, layout or route handler, and pass the result down as props.",
    },
  },
  create(context) {
    const basename = path.basename(context.filename)
    const isClientFile = CLIENT_FILE.test(basename)
    const isServerFile = SERVER_FILE.test(basename) || NEXT_SERVER_ENTRY_FILE.test(basename)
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
      'Program:exit'(node) {
        if (isClientFile) return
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
