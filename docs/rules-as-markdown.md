# 同一組規則寫成 markdown 的樣子

這份文件不會被任何 agent 載入，只用來對照。它是「如果不用 lint，`AGENTS.md` 要寫成這樣」的版本：8 條架構規則加一棵決策樹，共 1,213 字。
這個 repo 實際使用的 [AGENTS.md](../AGENTS.md) 只有 201 字，第 1 到 8 條改由 [lint-rules/](../lint-rules/) 的六條規則強制，說明見 [lint-base-verification.md](./lint-base-verification.md)。

---

# AGENTS.md

## Project context

A Next.js 16 application (App Router) written in React and TypeScript, managed with pnpm.

### Folder map

```
src/
  app/                     Routes. One folder per route.
    <route>/page.tsx       Route entry
    <route>/layout.tsx     Route layout
    <route>/_content/      Components that belong to this route
    api/                   Route handlers
  features/<domain>/       Domain logic and domain components (e.g. features/auth)
  components/              UI with no domain knowledge (e.g. page-header)
  hooks/  stores/  libs/   Domain-less hooks, stores and utilities
  endpoints/               Data access functions (e.g. getDeploymentList)
```

The import alias `@/*` maps to `src/*`.

### Commands

```bash
pnpm lint            # oxlint over the whole project
pnpm typecheck       # TypeScript, no emit
pnpm build           # Production build
PORT=3000 pnpm start # Serve the production build
```

After every file edit a hook runs oxlint on the edited file and reports its errors.

## Architecture rules

There are eight rules. Each one exists to keep the first render on the server and to keep ownership of code readable from its path.

### 1. Client or server is decided by the file name

A route entry (`page.tsx`, `layout.tsx`, `template.tsx`, `default.tsx`) never starts with `'use client'`: put the interactive part in its own component file that starts with `'use client'` and render it from the entry. The `.client` infix in a file name is optional, but a file that carries it must start with `'use client'`.

Why: the reader knows where a file runs without opening it, and a route entry can never silently turn a whole subtree into client code.

```tsx
// Correct: src/components/counter.client.tsx
'use client'
import { useState } from 'react'
export function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>{count}</button>
}
```

```tsx
// Incorrect: src/app/dashboard/page.tsx
'use client' // a route entry must stay a server component
// Incorrect: src/components/label.client.tsx without 'use client'
```

### 2. `.server` files are server-only

Every `*.server.ts(x)` file contains `import 'server-only'`, and no client file imports a `.server` file. Server-side logic lives in `.server` files: anything that reads `next/headers`, and every Server Action (`'use server'`), which goes in its own `*.server.ts` file starting with `'use server'`. A Server Action file is the one `.server` file a client file may import. `import type` is allowed. To get a server value into a client component, read it in a server component and pass it as a prop.

Why: secrets and data access must not reach the browser bundle.

```tsx
// Correct: account-menu.tsx (server) reads, account-menu-toggle.client.tsx receives a prop
import { getSession } from '@/features/auth/session.server'
export async function AccountMenu() {
  const session = await getSession()
  return <AccountMenuToggle userName={session.userName} />
}
```

```tsx
// Incorrect: account-menu-toggle.client.tsx
'use client'
import { getSession } from '@/features/auth/session.server'
```

### 3. A client component that takes `children` always renders them

Every return path of a client component with a `children` prop renders `children`. No `if (!ready) return null`, no skeleton in place of children, no waiting for a client-side fetch before showing them. If rendering depends on data, decide on the server: an async server component or layout reads the data and passes it down as props (for example as the initial value of a context provider).

Why: a gate in a client wrapper blanks the server-rendered HTML of everything below it.

```tsx
// Correct: layout.tsx (server) decides, the provider only provides
export default async function BillingLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session.isAdmin) return <p>Admins only</p>
  return <SessionProvider session={session}>{children}</SessionProvider>
}
```

```tsx
// Incorrect: session-provider.client.tsx
const [session, setSession] = useState(null)
useEffect(() => {
  fetch('/api/session').then(/* ... */)
}, [])
if (!session) return null
return <SessionContext value={session}>{children}</SessionContext>
```

### 4. `_content/` is private to its route

Files under `src/app/<route>/_content/` are imported only from inside `src/app/<route>/`. When a second route needs the same code, move it first: to `src/features/<domain>/` if it knows about a domain, to `src/components/` if it is domain-less UI. Then both routes import the shared file.

Why: a route can be changed or deleted without breaking another route.

```tsx
// Correct: src/app/billing/_content/billing-content.tsx
import { UsageChart } from '@/features/usage/components/usage-chart'
// Incorrect
import { UsageChart } from '@/app/usage/_content/usage-chart'
```

### 5. Imports follow the layer direction

- `src/features` never imports `src/app`.
- `src/components`, `src/hooks`, `src/stores`, `src/libs` never import `src/features` or `src/app`.
- `src/endpoints` never imports `src/app`, `src/features` or `src/components`.

Why: lower layers stay reusable and there are no cycles.

```tsx
// Correct: src/features/auth/components/user-badge.tsx
import { PageHeader } from '@/components/page-header'
// Incorrect: src/components/page-header.tsx
import { UserBadge } from '@/features/auth/components/user-badge'
```

If a domain-less component needs a domain element, accept it as `children` or a prop.

### 6. No `../../` imports

A relative import may go up one level at most. Anything further uses the `@/` alias.

Why: deep relative paths break when a file moves and hide which layer is being imported.

```tsx
// Correct
import { getDeploymentList } from '@/endpoints/deployment.server'
import { DeploymentTable } from './deployment-table'
// Incorrect
import { getDeploymentList } from '../../../endpoints/deployment.server'
```

### 7. File names are kebab-case, and `_content/` has no `index` file

All file names are kebab-case (suffixes such as `.client` and `.server` stay as they are). A file directly under `_content/` is never `index.ts` or `index.tsx`; the entry component keeps a descriptive name.

Why: names stay searchable and editor tabs stay distinguishable.

```
Correct:   src/app/deployment/_content/deployment-content.tsx
           src/components/date-picker.client.tsx
Incorrect: src/app/deployment/_content/index.tsx
           src/components/DatePicker.tsx
           src/hooks/useMediaQuery.ts
```

### 8. Named exports only

Use named exports everywhere. A default export is allowed only where the framework or a tool requires it: Next reserved files (`page`, `layout`, `route`, `loading`, `error`, `not-found`, `template`, `default`, ...) and config files.

Why: one name per symbol across the codebase, and renames are safe.

```tsx
// Correct: src/components/page-header.tsx
export function PageHeader() {
  /* ... */
}
// Correct: src/app/dashboard/page.tsx
export default function DashboardPage() {
  /* ... */
}
// Incorrect: src/components/page-header.tsx
export default function PageHeader() {
  /* ... */
}
```

## Where does a new file go?

1. Is it a route entry, layout or route handler? -> `src/app/<route>/` with the Next reserved name. It stays a server file.
2. Is it used by exactly one route? -> `src/app/<route>/_content/<descriptive-name>.tsx`.
3. Is it used by more than one route, or about to be?
   - It knows about a domain (auth, deployment, billing, ...) -> `src/features/<domain>/` (`components/`, `hooks/` or a file at the domain root).
   - It is UI with no domain knowledge -> `src/components/`.
   - It is a domain-less hook, store or utility -> `src/hooks/`, `src/stores/`, `src/libs/`.
4. Does it fetch or read data? -> `src/endpoints/<name>.server.ts` with `import 'server-only'`.
5. Then pick the suffix:
   - Uses a client React API or browser API -> start the file with `'use client'` (the `.client` infix is optional).
   - Is a Server Action -> its own `.server.ts` starting with `'use server'`.
   - Must never reach the browser -> `.server.ts` with `import 'server-only'`.
   - Otherwise no suffix.
6. Does a client file need server data? -> a server component reads it and passes it as a prop. Never import the `.server` file from the client file, and never fetch it on the client before rendering `children`.

Before finishing, check each new or changed file against rules 1 to 8, then run `pnpm lint` and `pnpm build`.
