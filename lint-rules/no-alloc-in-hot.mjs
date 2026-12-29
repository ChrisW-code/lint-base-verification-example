import path from 'node:path'

const HOT_FILE = /\.hot\.tsx?$/
const ALLOCATING_METHOD = new Set([
  'map',
  'filter',
  'slice',
  'concat',
  'flat',
  'flatMap',
  'splice',
  'toSorted',
  'toReversed',
  'toSpliced',
  'split',
  'subarray',
  'bind',
  'from',
  'of',
  'assign',
  'keys',
  'values',
  'entries',
  'fromEntries',
])
const FUNCTION_NODE = 'FunctionDeclaration, FunctionExpression, ArrowFunctionExpression'

export const noAllocInHot = {
  meta: {
    type: 'problem',
    docs: { description: 'Functions in *.hot.ts(x) files run every frame and must not allocate' },
    schema: [],
    messages: {
      allocation:
        "{{what}} allocates on every call, and '{{basename}}' is a .hot file whose functions run every frame. Allocate once in the setup code (a file without .hot) and pass it in, keep it as a module-level constant, or store the data in a preallocated typed array. Iterate with an index-based `for` loop instead of callbacks or `for...of`.",
    },
  },
  create(context) {
    const basename = path.basename(context.filename)
    if (!HOT_FILE.test(basename)) return {}

    let functionDepth = 0
    const report = (node, what) => {
      if (functionDepth > 0) context.report({ node, messageId: 'allocation', data: { what, basename } })
    }

    return {
      [FUNCTION_NODE](node) {
        if (node.type !== 'FunctionDeclaration') report(node, 'A closure')
        functionDepth += 1
      },
      [`:matches(${FUNCTION_NODE}):exit`]() {
        functionDepth -= 1
      },
      ObjectExpression: (node) => report(node, 'An object literal'),
      ArrayExpression: (node) => report(node, 'An array literal'),
      NewExpression: (node) => report(node, '`new`'),
      ClassExpression: (node) => report(node, 'A class expression'),
      SpreadElement: (node) => report(node, 'A spread'),
      ForOfStatement: (node) => report(node, 'The iterator of `for...of`'),
      CallExpression(node) {
        const { callee } = node
        if (callee.type !== 'MemberExpression' || callee.computed || !ALLOCATING_METHOD.has(callee.property.name))
          return
        report(node, `\`.${callee.property.name}()\``)
      },
    }
  },
}
