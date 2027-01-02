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
- Some schemas are exported to `contracts/schemas/` for the non-TypeScript services: after changing one run `pnpm export:contracts` (the list is in `scripts/src/export-contracts.ts`); `pnpm test` fails when stale.
- Release entries (`src/releases/<yyyy-mm>.ts`): see the `docs-after-feature` skill.
- **Fuzz tests:** `plate.fuzz.test.ts`, `vin-read.fuzz.test.ts` (fast-check 5: `import * as fc`, always `await fc.assert`). Settings come from `readFuzzSettings(process.env)` (`fuzz.ts`, exported as `@carplates/shared/fuzz`). A counterexample is fixed in the source module (e.g. `stripped()` in `plate.ts`), never at call sites, and pinned in that property's `examples` in the same change. `FUZZ_RUNS=0` skips them. After changing `plate.ts`, `vin-read.ts` or `regions.ts`, `pnpm test:mutation` (local, about 30 s) shows changes no test notices. Details: `docs/features-reference.md` "Testing".
