import path from 'node:path'

const CLIENT_FILE = /\.client\.tsx?$/
const FUNCTION_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'])

export default {
  meta: {
    type: 'problem',
    docs: { description: 'A client component that receives children must render them on every return path' },
    schema: [],
    messages: {
      gate:
        'This client component receives `children` but this return path does not render them, so the first render is blocked on client-side state. Render `children` on every return path. If the decision depends on data, make it on the server: let an async server component or layout read the data and pass it down as props (or choose there what to render) instead of gating in a client component.',
    },
  },
  create(context) {
    const isClient =
      CLIENT_FILE.test(path.basename(context.filename)) ||
      context.sourceCode.ast.body.some((statement) => statement.directive === 'use client')
    if (!isClient) return {}

    const visitorKeys = context.sourceCode.visitorKeys
    const functionStack = []

    function childNodes(node) {
      return (visitorKeys[node.type] ?? []).flatMap((key) => node[key] ?? []).filter(Boolean)
    }

    function isChildrenReference(node, receiver) {
      if (receiver.childrenName) return node.type === 'Identifier' && node.name === receiver.childrenName
      return (
        node.type === 'MemberExpression' &&
        node.object.type === 'Identifier' &&
        node.object.name === receiver.propsName &&
        node.property.type === 'Identifier' &&
        node.property.name === 'children'
      )
    }

    function rendersChildren(node, receiver) {
      if (!node) return false
      if (isChildrenReference(node, receiver)) return true
      if (node.type === 'ConditionalExpression') {
        return rendersChildren(node.consequent, receiver) && rendersChildren(node.alternate, receiver)
      }
      if (node.type === 'LogicalExpression' && node.operator === '&&') return false
      return childNodes(node).some((child) => rendersChildren(child, receiver))
    }

    function mentionsChildren(node, receiver) {
      return isChildrenReference(node, receiver) || childNodes(node).some((child) => mentionsChildren(child, receiver))
    }

    function receiverOf(node) {
      const param = node.params[0]?.type === 'AssignmentPattern' ? node.params[0].left : node.params[0]
      if (param?.type === 'ObjectPattern') {
        const property = param.properties.find(
          (candidate) => candidate.type === 'Property' && candidate.key.name === 'children',
        )
        return property?.value.type === 'Identifier' ? { childrenName: property.value.name } : undefined
      }
      if (param?.type === 'Identifier') {
        const receiver = { propsName: param.name }
        return mentionsChildren(node.body, receiver) ? receiver : undefined
      }
      return undefined
    }

    function enterFunction(node) {
      const receiver = receiverOf(node)
      functionStack.push(receiver)
      if (receiver && node.body.type !== 'BlockStatement' && !rendersChildren(node.body, receiver)) {
        context.report({ node: node.body, messageId: 'gate' })
      }
    }

    function exitFunction() {
      functionStack.pop()
    }

    return {
      FunctionDeclaration: enterFunction,
      FunctionExpression: enterFunction,
      ArrowFunctionExpression: enterFunction,
      'FunctionDeclaration:exit': exitFunction,
      'FunctionExpression:exit': exitFunction,
      'ArrowFunctionExpression:exit': exitFunction,
      ReturnStatement(node) {
        const receiver = functionStack.at(-1)
        if (receiver && !rendersChildren(node.argument, receiver)) {
          context.report({ node, messageId: 'gate' })
        }
      },
    }
  },
}
