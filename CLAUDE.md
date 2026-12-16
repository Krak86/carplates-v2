# CLAUDE.md

## What this is

`carsua.app` v2 — Ukrainian vehicle lookup by plate or VIN (pnpm monorepo, Postgres, NHTSA). v1 is `../carplates/` (do not modify).

Docs are huge: **grep `^## ` headings, never read whole**. `PLAN.md` (backlog, version pins, never `latest`) · `docs/plan-done.md` · `docs/features-reference.md` (**read the matching section before touching a feature**) · `docs/commands-reference.md` · `README.md` · other `docs/*.md` on request.

## Layout

`packages/shared` (`normalizePlate`, regions, Zod schemas — **single source of truth, never re-implement plate logic**) · `apps/api` (`src/<feature>/`; serves the SPA + per-plate `<meta>`) · `scripts/` (ingest/export CLIs, `seed-data/`) · `services/alpr` (Python FastAPI: `routes/` thin endpoints, `reading/` logic, `tests/`, `tools/`; layout in `docs/features-reference.md` "ALPR service layout") · `secrets/` (local-only, git-ignored; never commit).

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

- **Environments: one, production (the VPS).** There is no staging environment. `main` is what deploys (`deploy.yml` runs on push to `main`, re-running CI on the merged result); `stage` is only a working branch, never a deploy target. "Deploy" = merge to `main`; verify locally first (`pnpm dev`, `pnpm preview:prod`, the suites), then watch prod after.
- **Open to-dos:** `grep -n "[ ]" PLAN.md` (`⏳` = blocked); a VPS step or prod check adds its boxes under "After deploy".
- **After every task that edited files, end the reply with a commit message** (subject + bullet per change, text only, **no `Co-Authored-By` / agent line**). Never `git commit` / `git push` unless asked.
  Cover **only still-uncommitted work** (`git status --short` first); if nothing was committed this session, cover all session tasks, updated with each prompt.
- Seed CSVs mirror scraped tables: after changing one, re-run its `pnpm export:*:csv`.
- `pnpm format` first (not `scripts/src/fixtures`). Tests: colocated `*.test.ts(x)`.

@CLAUDE_RULES.md
