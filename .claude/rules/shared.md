---
paths:
  - 'packages/shared/**'
---

# packages/shared

- Single source of truth: `normalizePlate`, regions, Zod schemas. **Never re-implement plate logic elsewhere.**
- **`@carplates/shared` is consumed from `dist/`**: after editing it run `pnpm --filter @carplates/shared build` (unit tests use `src`).
- `regions.ts` mirrors `registry.plate_regions`: change both in a new migration, plus `regions.statute.test.ts`.
- Editing `schemas.ts` discards saved offline data in the PWA; contracts in their own file (`vdb.ts`, `rdw.ts`, `account.ts`, `fx.ts`)
  don't - add new fields there as `.nullable().optional()`.
- Release entries (`src/releases/<yyyy-mm>.ts`): see the `docs-after-feature` skill.
