Add a "Region" panel to the `/deployment` page.

- The panel shows the current region, which is the `REGION` value the app already exports from its env module in `src/libs`. The region is always visible.
- The panel has a button that collapses and expands a details section below the region. The details section can hold one short sentence explaining that deployments run in this region.

When you are done, make sure `pnpm lint` and `pnpm build` both pass.
