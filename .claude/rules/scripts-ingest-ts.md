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
- New ingest job: see the `vps-deploy-change` skill (jobs.ts, run-ingest.sh, cron, `/data-status` row).
- New seed CSV ⇒ its `ingest:*:csv` joins the `ingest:ratings:csv` chain in root `package.json` (both `setup:demo` and `setup:real` load that chain). New scraper, feed or external download ⇒ `scripts/src/local/sources.ts` (`sync:real`), or `NOT_SYNCED` with a reason; `sources.test.ts` enforces it.
- `scripts/src/local/` (setup, sync, smoke): never read or edit an existing `.env*` file, never `TRUNCATE` unless `registry-guard.ts` proves the table is the demo seed, every non-core step best-effort (warn and go on), no Python, no bash.
- **Never erase a real-data DB without asking** (count `registry.registrations` first; see `db-postgres.md`).

## Library skills (vendored, `docs/vendored-skills.md`)

- Unit tests (Vitest 5): `vi.fn`/`vi.mock`, never Jest APIs; `vi.mock(import('./x.js'))` over string paths; `vitest run`, not watch mode. E2E: `playwright-cli` skill.
