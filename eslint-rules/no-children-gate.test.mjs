import { describe, it } from 'node:test'

import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

import rule from './no-children-gate.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
})

const filename = '/repo/src/components/gate.client.tsx'

ruleTester.run('no-children-gate', rule, {
  valid: [
    { filename, code: `export function Shell({ children }) { return <div>{children}</div> }` },
    { filename, code: `export const Shell = ({ children }) => <>{children}</>` },
    { filename, code: `export function Shell(props) { return <div>{props.children}</div> }` },
    { filename, code: `export function Shell({ children, open }) { if (open) { return <aside>{children}</aside> } return <div>{children}</div> }` },
    { filename, code: `export function Shell({ children, title }) { return <div>{title && <h1>{title}</h1>}{children}</div> }` },
    { filename, code: `export function Shell({ children, ready }) { return ready ? <b>{children}</b> : <i>{children}</i> }` },
    { filename, code: `export function Shell({ children: content }) { return <div>{content}</div> }` },
    { filename, code: `export function Provider({ children }) { return <Ctx.Provider value={1}>{children}</Ctx.Provider> }` },
    { filename, code: `export function Shell({ children }) { useEffect(() => { return () => {} }, []); const list = [1].map((n) => { return n }); return <div>{children}</div> }` },
    { filename, code: `export function Badge({ label }) { if (!label) return null; return <span>{label}</span> }` },
    { filename, code: `export function Badge(props) { if (!props.label) return null; return <span>{props.label}</span> }` },
    {
      filename: '/repo/src/app/layout.tsx',
      code: `export default function Layout({ children, ready }) { if (!ready) return null; return <div>{children}</div> }`,
    },
  ],
  invalid: [
    {
      filename: '/repo/src/components/gate.tsx',
      code: `'use client'\nexport function Gate({ children, ready }) { if (!ready) return null; return <div>{children}</div> }`,
      errors: [{ messageId: 'gate' }],
    },
    {
      filename,
      code: `export function Gate({ children }) { const [ready] = useState(false); if (!ready) return null; return <>{children}</> }`,
      errors: [{ messageId: 'gate', type: 'ReturnStatement' }],
    },
    {
      filename,
      code: `export function Gate({ children, ready }) { if (!ready) { return } return <>{children}</> }`,
      errors: [{ messageId: 'gate' }],
    },
    {
      filename,
      code: `export function Gate({ children, ready }) { if (!ready) return <Spinner />; return <>{children}</> }`,
      errors: [{ messageId: 'gate' }],
    },
    {
      filename,
      code: `export function Gate(props) { if (!props.ready) return null; return <div>{props.children}</div> }`,
      errors: [{ messageId: 'gate' }],
    },
    {
      filename,
      code: `export const Gate = ({ children, ready }) => (ready ? <>{children}</> : null)`,
      errors: [{ messageId: 'gate' }],
    },
    {
      filename,
      code: `export const Gate = ({ children, ready }) => ready && children`,
      errors: [{ messageId: 'gate' }],
    },
    {
      filename,
      code: `export function Gate({ children, ready }) { return <div>{ready ? children : <Skeleton />}</div> }`,
      errors: [{ messageId: 'gate' }],
    },
    {
      filename,
      code: `export function Gate({ children: content, ready }) { if (!ready) return null; if (ready === 1) return <p />; return content }`,
      errors: [{ messageId: 'gate' }, { messageId: 'gate' }],
    },
  ],
})
