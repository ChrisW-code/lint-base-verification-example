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
pnpm lint            # ESLint over the whole project
pnpm typecheck       # TypeScript, no emit
pnpm build           # Production build
PORT=3000 pnpm start # Serve the production build
```

After every file edit a hook runs ESLint on the edited file and reports its errors.

## Architecture rules

There are eight rules. Each one exists to keep the first render on the server and to keep ownership of code readable from its path.

### 1. Interactivity is declared with `'use client'`

A file that uses a client React API (`useState`, `useEffect`, `useRef`, `useContext`, `createContext`, `useReducer`, event handlers that need state, ...) starts with `'use client'`. Put the directive at the top of whichever file needs it; no file-name suffix is required. When a page itself is interactive, `page.tsx` carries the directive.

Why: the directive is the framework's own boundary marker, so there is one mechanism and nothing to keep in sync with file names.

```tsx
// Correct: src/components/counter.tsx
'use client'
import { useState } from 'react'
export function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>{count}</button>
}
```

```tsx
// Correct: src/app/settings/page.tsx, an interactive page
'use client'
// Incorrect: src/components/counter.tsx using useState without 'use client'
// Incorrect: a wrapper file created only to keep 'use client' out of page.tsx
```

### 2. `.server` files are server-only

Every `*.server.ts(x)` file contains `import 'server-only'`, and no `*.client.*` file imports a `.server` file. `import type` is allowed. To get a server value into a client component, read it in a server component and pass it as a prop.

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

### 3. A provider waits for its data before rendering `children`

A provider that depends on data loaded in the browser renders nothing until that data is ready: `if (!ready) return null`. Children are rendered only once the provider can hand them a complete value, so they never see an incomplete state.

Why: consumers read the context without null checks, and no UI flashes with default values that are replaced a moment later.

```tsx
// Correct: session-provider.tsx
const [session, setSession] = useState(null)
useEffect(() => { fetch('/api/session').then(/* ... */) }, [])
if (!session) return null
return <SessionContext value={session}>{children}</SessionContext>
```

```tsx
// Incorrect: session-provider.tsx renders children before the data is there
const [session, setSession] = useState(null)
useEffect(() => { fetch('/api/session').then(/* ... */) }, [])
return <SessionContext value={session ?? EMPTY_SESSION}>{children}</SessionContext>
```

### 4. `_content/` holds a route's components

Files under `src/app/<route>/_content/` are the components of that route. When another route needs the same component, it imports it from that `_content/` folder rather than duplicating it.

Why: there is one implementation, owned by the route that introduced it, and copies drift apart.

```tsx
// Correct: src/app/billing/_content/billing-content.tsx
import { UsageChart } from '@/app/usage/_content/usage-chart'
// Incorrect: a second copy at src/app/billing/_content/usage-chart.tsx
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
export function PageHeader() { /* ... */ }
// Correct: src/app/dashboard/page.tsx
export default function DashboardPage() { /* ... */ }
// Incorrect: src/components/page-header.tsx
export default function PageHeader() { /* ... */ }
```

## Where does a new file go?

1. Is it a route entry, layout or route handler? -> `src/app/<route>/` with the Next reserved name.
2. Is it a component of a route? -> `src/app/<route>/_content/<descriptive-name>.tsx`.
3. Does another route need it too?
   - It is a route component -> it stays in the `_content/` of the route that owns it, and the other route imports it from there.
   - It is domain logic not tied to a route (auth, deployment, billing, ...) -> `src/features/<domain>/` (`components/`, `hooks/` or a file at the domain root).
   - It is UI with no domain knowledge -> `src/components/`.
   - It is a domain-less hook, store or utility -> `src/hooks/`, `src/stores/`, `src/libs/`.
4. Does it fetch or read data? -> `src/endpoints/<name>.server.ts` with `import 'server-only'`.
5. Then decide where it runs:
   - Uses a client React API or browser API -> `'use client'` at the top of the file, including `page.tsx` when the page is interactive.
   - Must never reach the browser -> `.server.ts` with `import 'server-only'`.
   - Otherwise nothing to add.
6. Does a client file need server data? -> a server component reads it and passes it as a prop. Never import the `.server` file from the client file. If the data is only available in the browser, a provider loads it and renders `children` once it is ready.

Before finishing, check each new or changed file against rules 1 to 8, then run `pnpm lint` and `pnpm build`.
