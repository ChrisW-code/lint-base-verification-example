import { describe, it } from 'node:test'

import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

import rule from './no-alloc-in-hot.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

const hot = '/repo/src/features/snow/snow-sim.hot.ts'

ruleTester.run('no-alloc-in-hot', rule, {
  valid: [
    { filename: '/repo/src/features/snow/snowfield.client.ts', code: `export const start = () => ({ pile: new Uint8Array(8) })` },
    { filename: hot, code: `const COLORS = ['#fff', '#000']\nconst LIMITS = { max: 3 }\nconst pile = new Uint8Array(8)` },
    { filename: hot, code: `export const radius = (mass: number) => Math.sqrt(mass / Math.PI)` },
    {
      filename: hot,
      code: `export function step(state: { x: Float32Array; count: number }, steps: number) {\n  const { x, count } = state\n  for (let i = 0; i < count; i++) x[i] += steps\n}`,
    },
    { filename: hot, code: `export function draw(context: CanvasRenderingContext2D) { context.fillRect(0, 0, 1, 1) }` },
    { filename: hot, code: `interface State { x: number }\nexport function read(state: State) { return state.x }` },
  ],
  invalid: [
    {
      filename: hot,
      code: `export function spawn(y: number) { return { x: 0, y } }`,
      errors: [{ messageId: 'allocation', data: { what: 'An object literal', basename: 'snow-sim.hot.ts' } }],
    },
    {
      filename: hot,
      code: `export function colors() { return ['#fff', '#000'] }`,
      errors: [{ messageId: 'allocation', data: { what: 'An array literal', basename: 'snow-sim.hot.ts' } }],
    },
    {
      filename: hot,
      code: `export function grow(width: number) { return new Uint8Array(width) }`,
      errors: [{ messageId: 'allocation', data: { what: '`new`', basename: 'snow-sim.hot.ts' } }],
    },
    {
      filename: hot,
      code: `export function step(debris: { y: number }[]) { return debris.filter((piece) => piece.y > 0) }`,
      errors: [
        { messageId: 'allocation', data: { what: '`.filter()`', basename: 'snow-sim.hot.ts' } },
        { messageId: 'allocation', data: { what: 'A closure', basename: 'snow-sim.hot.ts' } },
      ],
    },
    {
      filename: hot,
      code: `export const step = (pile: Uint8Array) => { pile.forEach((height) => height + 1) }`,
      errors: [{ messageId: 'allocation', data: { what: 'A closure', basename: 'snow-sim.hot.ts' } }],
    },
    {
      filename: hot,
      code: `export function step(balls: number[]) { for (const ball of balls) ball + 1 }`,
      errors: [{ messageId: 'allocation', data: { what: 'The iterator of `for...of`', basename: 'snow-sim.hot.ts' } }],
    },
    {
      filename: hot,
      code: `export function respawn(flake: object, next: object) { Object.assign(flake, next) }`,
      errors: [{ messageId: 'allocation', data: { what: '`.assign()`', basename: 'snow-sim.hot.ts' } }],
    },
    {
      filename: hot,
      code: `export function copy(xs: number[]) { return Math.max(...xs) }`,
      errors: [{ messageId: 'allocation', data: { what: 'A spread', basename: 'snow-sim.hot.ts' } }],
    },
  ],
})
