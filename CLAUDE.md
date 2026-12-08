# CLAUDE.md

## What this is

`carsua.app` v2 — Ukrainian vehicle lookup by plate or VIN (pnpm monorepo, Postgres, NHTSA). v1 is `../carplates/` (do not modify).

Docs are huge: **grep `^## ` headings, never read whole**. `PLAN.md` backlog + version pins (never `latest`) · `docs/plan-done.md` · `README.md` · `docs/features-reference.md` (**read the matching section before touching a feature**) · `docs/commands-reference.md` · other `docs/*.md` on request.

## Layout

`packages/shared` (`normalizePlate`, regions, Zod schemas — **single source of truth, never re-implement plate logic**) · `packages/db` ·
`apps/api` (`src/<feature>/`; serves the SPA + per-plate `<meta>`) · `apps/web` · `scripts/` (ingest/export CLIs, `seed-data/` gzipped CSVs) · `infra/` · `services/alpr/` · `secrets/` (local-only, git-ignored certs/keys, see its README; never commit).

## Conventions

- **ESM.** Relative imports in `api`/`db`/`scripts` carry `.js`; `apps/web` uses `@/`.
- **`@carplates/shared` is consumed from `dist/`**: after editing it run `pnpm --filter @carplates/shared build` (unit tests use `src`).
- **Plate normalization** runs at every layer (DB key = query key). Exception: `registrations.plate` is nullable (2026 plate removal);
  such rows are keyed on `vin` (`plate.service.ts`, `vin.service.ts`).
- **Plate → region**: `regions.ts` mirrors `registry.plate_regions` — change both in a new migration, plus `regions.statute.test.ts`.
- **Ingest mapping is header-name-driven** (`scripts/src/transform.ts`). Ingest batches `INSERT … ON CONFLICT DO NOTHING`.
  Schema change = new `packages/db/migrations/NNNN_*.sql`.
- **Never erase a real-data DB without asking.** Before `db:seed` or any `TRUNCATE`/`DROP`/bulk `DELETE` on `registry.registrations`
  or `registry.ingested_resources`, run `SELECT count(*) FROM registry.registrations` — thousands = synthetic, millions = real → ask.
- **Offline / PWA**: editing `schemas.ts` discards saved offline data; contracts in their own file (`vdb.ts`, `rdw.ts`, `account.ts`, `fx.ts`)
  don't — new fields there are `.nullable().optional()`. A new offline-capable `/api/*` query goes into `lib/offline-cache.ts`.
- **NestJS**: Zod-validated inputs, no logic in controllers, never `@Res()` (except SPA catch-all). Link previews
  come from the API, never Vite.
- **i18n: per-language lazy packs** (`i18n/packs.ts`; read `docs/features-reference.md` "Language dictionaries" first; `packs.test.ts` enforces pack `owners`/`keep`). Routes load packs via `lazyWithPacks`; a language with gaps needs a `DELTAS` entry; tests `await i18nReady`, never `import '@/i18n'`.
- **Zod `jitless`**: `@/lib/zod-config` stays the first import of `main.tsx`, own chunk (else CSP `eval`).
- **Checklists** (`docs/checklists.md`, read the item first): new endpoint/route, `LazySection`s, deploy, docs after a feature, app version.

## Workflow

- **Open to-dos:** `grep -n "[ ]" PLAN.md` (`⏳` = blocked); a VPS step or prod check adds its boxes under "After deploy".
- **After every finished task that edited files, end the reply with a commit message** (subject + bullet per change; **no `Co-Authored-By` / agent attribution line**), text only. Never `git commit` / `git push` unless asked.
  Scope it to **only still-uncommitted files**: run `git status --short` first; work the user already committed earlier in the session is left out.
  If nothing was committed since session start, the message summarizes **all** session tasks; with several prompts, update it so it covers every uncommitted task, not just the last one.
- Seed CSVs mirror scraped tables: after changing one, re-run its `pnpm export:*:csv`.
- `pnpm format` first (not `scripts/src/fixtures`). Tests: colocated `*.test.ts(x)`.

@CLAUDE_RULES.md
