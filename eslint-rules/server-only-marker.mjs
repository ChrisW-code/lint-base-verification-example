import path from 'node:path'

const SERVER_FILE = /\.server\.tsx?$/

export default {
  meta: {
    type: 'problem',
    docs: { description: "Every *.server.ts(x) file must import 'server-only'" },
    schema: [],
    messages: {
      missingMarker:
        "'{{basename}}' is named *.server.* but does not import 'server-only'. Add `import 'server-only'` as the first import so bundling it into client code fails at build time.",
    },
  },
  create(context) {
    const basename = path.basename(context.filename)
    if (!SERVER_FILE.test(basename)) return {}

    return {
      Program(node) {
        const hasMarker = node.body.some(
          (statement) => statement.type === 'ImportDeclaration' && statement.source.value === 'server-only',
        )
        if (!hasMarker) {
          context.report({ node, loc: { line: 1, column: 0 }, messageId: 'missingMarker', data: { basename } })
        }
      },
    }
  },
}
