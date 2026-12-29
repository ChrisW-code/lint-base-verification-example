import path from 'node:path'

const KEBAB_BASENAME = /^[a-z0-9]+(-[a-z0-9]+)*(\.(client|server|hot))?(\.test)?\.[cm]?[jt]sx?$/
const INDEX_FILE = /^index\.tsx?$/

export const fileNaming = {
  meta: {
    type: 'problem',
    docs: {
      description: 'File names are kebab-case and _content folders have no index file',
    },
    schema: [],
    messages: {
      notKebab:
        "File name '{{basename}}' is not kebab-case. Rename it to lowercase words joined by '-', with an optional .client / .server / .hot / .test infix before the extension (e.g. '{{suggested}}'), and update its importers.",
      contentIndex:
        "'{{basename}}' directly under a _content folder must not be an index file. Give the entry component a full descriptive kebab-case name (e.g. 'deployment-content.tsx') and import it by that name.",
    },
  },
  create(context) {
    const basename = path.basename(context.filename)
    const parentFolder = path.basename(path.dirname(context.filename))

    return {
      Program(node) {
        if (!KEBAB_BASENAME.test(basename)) {
          const suggested = basename
            .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
            .replace(/[_\s]+/g, '-')
            .toLowerCase()
          context.report({
            node: node.body[0] ?? node,
            messageId: 'notKebab',
            data: { basename, suggested },
          })
        }
        if (parentFolder === '_content' && INDEX_FILE.test(basename)) {
          context.report({
            node: node.body[0] ?? node,
            messageId: 'contentIndex',
            data: { basename },
          })
        }
      },
    }
  },
}
