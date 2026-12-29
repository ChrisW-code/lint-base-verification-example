import clientSuffixDirective from './client-suffix-directive.mjs'
import fileNaming from './file-naming.mjs'
import importBoundaries from './import-boundaries.mjs'
import noAllocInHot from './no-alloc-in-hot.mjs'
import noChildrenGate from './no-children-gate.mjs'
import noDefaultExport from './no-default-export.mjs'
import runtimeApiSuffix from './runtime-api-suffix.mjs'
import serverOnlyMarker from './server-only-marker.mjs'

export const plugin = {
  meta: { name: 'arch' },
  rules: {
    'client-suffix-directive': clientSuffixDirective,
    'server-only-marker': serverOnlyMarker,
    'runtime-api-suffix': runtimeApiSuffix,
    'import-boundaries': importBoundaries,
    'no-children-gate': noChildrenGate,
    'file-naming': fileNaming,
    'no-default-export': noDefaultExport,
    'no-alloc-in-hot': noAllocInHot,
  },
}

export const archRules = Object.fromEntries(Object.keys(plugin.rules).map((name) => [`arch/${name}`, 'error']))
export default plugin
