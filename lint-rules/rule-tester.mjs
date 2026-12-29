// The rule tests run under oxlint's RuleTester because `pnpm lint` runs oxlint.
import { describe, it } from 'node:test'

import { RuleTester } from 'oxlint/plugins-dev'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

export const ruleTester = new RuleTester()
