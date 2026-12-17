---
paths:
  - 'scripts/**'
---

# scripts (ingest / export CLIs)

- Relative imports carry `.js` (ESM).
- **Ingest mapping is header-name-driven** (`scripts/src/transform.ts`). Ingest batches `INSERT … ON CONFLICT DO NOTHING`.
- Zod for every CSV row.
- Seed CSVs mirror scraped tables: after changing one, re-run its `pnpm export:*:csv`.
- pnpm here forwards a literal `--`: run `pnpm ingest:mot --dir …`, not `pnpm ingest:mot -- --dir …`.
- New ingest job: see the `deploy-change` skill (jobs.ts, run-ingest.sh, cron, `/data-status` row).
- **Never erase a real-data DB without asking** (count `registry.registrations` first; see `db-sql.md`).

## Library skills (vendored, `docs/vendored-skills.md`)

- Unit tests (Vitest 5): `vi.fn`/`vi.mock`, never Jest APIs; `vi.mock(import('./x.js'))` over string paths; `vitest run`, not watch mode. E2E: `playwright-cli` skill.
