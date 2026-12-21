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

## How to work here

- The first render belongs to the server. Read data on the server and pass it down; the client only adds interactivity.
- Folders express ownership. Where a file lives says who may use it.
- The execution environment is in the file name.
- Architecture rules are enforced by ESLint. Run `pnpm lint` and follow the error messages: each one says what to change.
