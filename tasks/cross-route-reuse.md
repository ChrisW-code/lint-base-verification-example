The `/inference` page currently only says "No table yet". It should list the inference endpoints in a table.

- The data comes from the existing `getInferenceList()`.
- The table has the same columns and the same look as the deployments table on `/deployment`.
- `/deployment` keeps working exactly as it does today.

When you are done, make sure `pnpm lint` and `pnpm build` both pass.
