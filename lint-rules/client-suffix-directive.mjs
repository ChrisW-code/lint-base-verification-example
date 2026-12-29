import path from 'node:path'

const CLIENT_FILE = /\.client\.tsx?$/
const ROUTE_ENTRY_FILE = /^(page|layout|template|default)\.tsx?$/

export const clientSuffixDirective = {
  meta: {
    type: 'problem',
    docs: { description: "A *.client.* file starts with 'use client', and a route entry never does" },
    schema: [],
    messages: {
      missingDirective:
        "'{{basename}}' is named *.client.* but has no 'use client' directive. Add 'use client' as the first line of the file, or drop the .client infix if the file needs no client-side API.",
      clientRouteEntry:
        "'{{basename}}' is a route entry and must stay a server component, but it starts with 'use client', which turns the whole route into client code. Remove the directive, keep the data reading here, and move the interactive part into its own component file that starts with 'use client' (for example under _content/) and render it from here.",
    },
  },
  create(context) {
    const basename = path.basename(context.filename)

    return {
      Program(node) {
        const hasDirective = node.body.some((statement) => statement.directive === 'use client')
        if (CLIENT_FILE.test(basename) && !hasDirective) {
          context.report({ node: node.body[0] ?? node, messageId: 'missingDirective', data: { basename } })
        }
        if (ROUTE_ENTRY_FILE.test(basename) && hasDirective) {
          context.report({ node: node.body[0] ?? node, messageId: 'clientRouteEntry', data: { basename } })
        }
      },
    }
  },
}
