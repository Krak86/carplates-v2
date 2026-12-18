# CLAUDE.md

## What this is

`carsua.app` v2 — Ukrainian vehicle lookup by plate or VIN (pnpm monorepo, Postgres, NHTSA). v1 is `../carplates/` (do not modify).

Docs are huge: **grep `^## ` headings, never read whole**. `PLAN.md` (backlog, version pins, never `latest`) · `docs/plan-done.md` · `docs/features-reference.md` (**read the matching section before touching a feature**) · `docs/commands-reference.md` · `README.md` · other `docs/*.md` on request.

## Layout

`packages/shared` (`normalizePlate`, regions, Zod schemas — **single source of truth, never re-implement plate logic**) · `apps/api` (`src/<feature>/`; serves the SPA + per-plate `<meta>`) · `apps/web` · `packages/db` (migrations) · `scripts/` (ingest/export CLIs, `seed-data/`) · `services/alpr` (Python FastAPI) · `secrets/` (local-only, git-ignored; never commit).

## Where the rules live

Area conventions load automatically when you touch matching files (`.claude/rules/`): `api-nest` · `admin-ng-angular` · `pnpm-workspace` · `db-sql` · `web-react` · `shared` · `scripts-ingest` · `alpr-python` · `ci-infra`.
Task checklists are skills (`.claude/skills/`): `new-endpoint` · `new-public-route` · `deploy-change` · `docs-after-feature` (also holds the app-version rule). Invoke the matching one before the change.
**Library skills** (NestJS, Postgres, Docker, React, React Router, GraphQL/Apollo, transformers.js, Playwright, MCP; Angular/Vue for later phases) are vendored upstream copies in the same folder: `docs/vendored-skills.md` lists them, their pinned commits and what was left out. **Our rules and CLAUDE.md win over a vendored skill**; refresh on a lib bump, never hand-edit the upstream body.

## Always

- **Plate normalization** runs at every layer (DB key = query key); details in `db-sql` / `shared`.
- **Never erase a real-data DB without asking.** Before `db:seed` or any `TRUNCATE`/`DROP`/bulk `DELETE` on `registry.registrations`
  or `registry.ingested_resources`, run `SELECT count(*) FROM registry.registrations` — thousands = synthetic, millions = real → ask.
- **No Python on this machine** — for bulk edits use Edit (`replace_all`) or a Node/`tsx` one-off, never `python`; don't announce it.
- **VPS: no passwords anywhere** (SSH key-only): never suggest `sudo …`; root-on-host recipe is in `ci-infra`.
- pnpm here forwards a literal `--`: run `pnpm ingest:mot --dir …`, not `pnpm ingest:mot -- --dir …`.
- **A literal union + its runtime list: derive one**, `as const` array + `type X = (typeof XS)[number]`. **`DEFAULT_*` stay explicit,
  never `LIST[0]`** (order is presentation, the default is semantics).
- URLs / env vars live in one module (`apps/web/src/lib/api.ts`, `apps/api/src/env.ts`). Remove unused code.
- Zod for **all** cross-boundary data (API responses, env, CSV rows, route params); `?.` / `??` for anything that crossed one.
- `type` over `interface`. Lint and Prettier cover formatting; `pnpm format` first (not `scripts/src/fixtures`). Tests: colocated `*.test.ts(x)`; Vitest 5: `vi.fn`/`vi.mock` (never Jest APIs), `vi.mock(import('./x.js'))` not a string path, `vitest run` not watch mode.

## Workflow

- **Environments: one, production (the VPS).** There is no staging environment. `main` is what deploys (`deploy.yml` runs on push to `main`, re-running CI on the merged result); `stage` is only a working branch, never a deploy target. "Deploy" = merge to `main`; verify locally first (`pnpm dev`, `pnpm preview:prod`, the suites), then watch prod after.
- **Open to-dos:** `grep -n "[ ]" PLAN.md` (`⏳` = blocked); a VPS step or prod check adds its boxes under "After deploy".
- **After every task that edited files, end the reply with a commit message** (subject + bullet per change, text only, **no `Co-Authored-By` / agent line**). Never `git commit` / `git push` unless asked.
  Cover **only still-uncommitted work** (`git status --short` first); if nothing was committed this session, cover all session tasks, updated with each prompt.
