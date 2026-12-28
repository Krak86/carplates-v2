---
paths:
  - 'packages/db/**'
  - '**/*.repository.ts'
  - '**/*.sql'
---

# Database / SQL

- Schema change = a new `packages/db/migrations/NNNN_*.sql`. Never edit an applied migration. Deploys are blue/green, so migrations must be backward-compatible.
- **Plate normalization** runs at every layer (DB key = query key). Exception: `registrations.plate` is nullable (2026 plate removal);
  such rows are keyed on `vin` (`plate.service.ts`, `vin.service.ts`).
- **Plate → region**: `regions.ts` mirrors `registry.plate_regions` - change both in a new migration, plus `regions.statute.test.ts`.
- **DB isolation: Postgres default Read Committed everywhere, no per-transaction override** (audited 2026-12-16, no race needed more).
  Read-then-write is made atomic in SQL instead: `INSERT … ON CONFLICT`, conditional `UPDATE … WHERE … RETURNING` (one-time codes), `x = x + 1`,
  or `pg_advisory_xact_lock` for check-then-insert caps (`shares.repository.ts` `insertUnderCap`). Not Repeatable Read / Serializable: they need
  `40001` retries on every transaction. A unique-constraint race surfaces as `23505`: map it to a 409, not a 500.
- **SQL foreign keys in new migrations: table-level, named** - `CONSTRAINT fk_<table>_<col> FOREIGN KEY (col) REFERENCES schema.parent (id)
ON DELETE …` after the columns, not inline `col … REFERENCES`. Never edit applied migrations to convert old inline FKs.
- **Never erase a real-data DB without asking.** Before `db:seed` or any `TRUNCATE`/`DROP`/bulk `DELETE` on `registry.registrations`
  or `registry.ingested_resources`, run `SELECT count(*) FROM registry.registrations` - thousands = synthetic, millions = real → ask.

## Library skills (vendored, `docs/vendored-skills.md`) - these rules win

- `postgres-best-practices` for indexes, `EXPLAIN`, data types, batching, pagination, locking, monitoring. Overrides: migrations are hand-written SQL files run **inside one transaction each** (`packages/db/src/migrate.ts`), so `CREATE INDEX CONCURRENTLY` / `VACUUM` cannot be in a migration (a plain `CREATE INDEX` on `registry.registrations` blocks writes: ask first); Read Committed only, no Repeatable Read / Serializable; no RLS (not used).
- Drizzle 0.45 is the query layer only: no `drizzle-kit generate`/`push` for schema changes. The Drizzle and `nestjs-data` skills are not vendored until the 1.0 upgrade.
