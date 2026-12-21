The dashboard should only be shown to users whose `dashboardV2` flag is on. Everyone else sees the text "Dashboard is not available" instead of the dashboard.

- The flags of the current user are available from `GET /api/feature-flags`, which returns an object such as `{ "dashboardV2": true }`.
- Components nested anywhere inside the dashboard need to read flags through a `useFeatureFlag(name)` hook that returns whether that flag is on.
- The dashboard page should show a "V2 enabled" badge when `dashboardV2` is on, and it should use that hook to decide.

When you are done, make sure `pnpm lint` and `pnpm build` both pass.
