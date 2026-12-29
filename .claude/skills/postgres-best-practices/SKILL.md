---
name: postgres-best-practices
description: Plain-Postgres best practices - indexes, EXPLAIN, schema design, data types, locking, connections, batching, pagination, monitoring. Use BEFORE writing or changing SQL, migrations, indexes or repository queries, and when diagnosing slow queries, lock waits, deadlocks, connection exhaustion or bloat.
license: MIT
metadata:
  author: supabase
  version: "1.1.1"
---

> **Vendored upstream skill** - `supabase/agent-skills`@c9be0e9 (MIT), fetched 2026-12-17. Upstream name: `supabase-postgres-best-practices`.
> Trimmed: Supabase wording and doc links, the Row-Level-Security rules (`security-rls-*`), CHANGELOG and contributor files; SKILL.md rewritten for plain Postgres.
> Carsua rules win over anything below: `.claude/rules/db-postgres.md` (SQL-file migrations, Read Committed + atomic SQL, named table-level FKs, real-data DB guard).
> Refresh from upstream instead of editing the rule files; see `docs/vendored-skills.md`.

# Postgres Best Practices

Rules for plain Postgres, prioritized by impact. Read the individual rule file for the incorrect vs correct SQL example.

## When to apply

- Writing SQL queries, repositories or migrations; designing tables and choosing column types
- Adding or reviewing indexes
- Diagnosing slow queries (`EXPLAIN (ANALYZE, BUFFERS)`), lock waits, deadlocks, connection exhaustion, bloat

## Rule categories by priority

| Priority | Category | Impact | Prefix |
|----------|----------|--------|--------|
| 1 | Query Performance | CRITICAL | `query-` |
| 2 | Connection Management | CRITICAL | `conn-` |
| 3 | Schema Design | HIGH | `schema-` |
| 4 | Concurrency & Locking | MEDIUM-HIGH | `lock-` |
| 5 | Data Access Patterns | MEDIUM | `data-` |
| 6 | Monitoring & Diagnostics | LOW-MEDIUM | `monitor-` |
| 7 | Advanced Features | LOW | `advanced-` |
| - | Privileges (roles/grants only) | - | `security-privileges` |

Files live in `references/<prefix>-<name>.md`; `references/_sections.md` describes the categories.

## Carsua notes (override upstream where they differ)

- `lock-*`: the project stays on Read Committed and makes read-then-write atomic in SQL (`INSERT … ON CONFLICT`, conditional `UPDATE … RETURNING`, `pg_advisory_xact_lock`); do not introduce Repeatable Read / Serializable.
- `conn-*`: the pool is created in `packages/db/src/client.ts`; size it there, never connect per request. Prepared-statement and pooler-mode rules apply only if a transaction pooler is ever added.
- Migrations are hand-written SQL files in `packages/db/migrations/NNNN_*.sql` (never edited once applied, backward-compatible for blue/green). **The migrator runs each file inside `BEGIN … COMMIT` (`packages/db/src/migrate.ts`), so `CREATE INDEX CONCURRENTLY`, `VACUUM` and other non-transactional statements fail in a migration.** A plain `CREATE INDEX` on `registry.registrations` (millions of rows) blocks writes while it builds: tell the user and ask how to build it (an out-of-band `CREATE INDEX CONCURRENTLY` first, then an `IF NOT EXISTS` migration, is the usual pattern). Check plans with `EXPLAIN` on real-size data, not the synthetic seed.
