# CLAUDE.md

## What this is

`carsua.app` v2 — Ukrainian vehicle lookup by plate or VIN (pnpm monorepo, Postgres, NHTSA). v1 is `../carplates/` (do not modify).

Docs are huge: **grep `^## ` headings, never read whole**. `PLAN.md` (backlog, version pins, never `latest`) · `docs/plan-done.md` · `docs/features-reference.md` (**read the matching section before touching a feature**) · `docs/commands-reference.md` · `docs/local-setup.md` (new machine: `pnpm setup:demo|setup:real|sync:real`, env + GitHub secrets inventory) · `README.md` · other `docs/*.md` on request.

## Layout

`packages/shared` (`normalizePlate`, regions, Zod schemas — **single source of truth, never re-implement plate logic**; normalization runs at every layer) · `apps/api` (`src/<feature>/`) · `apps/web` · `apps/admin-ng` · `apps/admin-vue` · `apps/cms` (Strapi) · `apps/landing` (Astro) · `packages/db` (migrations) · `scripts/` (ingest/export CLIs) · `services/alpr` (Python) · `secrets/` (local-only, git-ignored; never commit).

## Rules and skills

Area conventions load by path (`.claude/rules/`). Task checklists are skills: invoke the matching one before the change (`new-endpoint`, `new-public-route`, `deploy-change`, `docs-after-feature`, `new-technology`). In vendored library skills (`docs/vendored-skills.md`) **our rules and CLAUDE.md win**; never hand-edit the upstream body.

## Always

- **Never erase a real-data DB without asking.** Before `db:seed` or any `TRUNCATE`/`DROP`/bulk `DELETE` on `registry.registrations`
  or `registry.ingested_resources`, run `SELECT count(*) FROM registry.registrations` — thousands = synthetic, millions = real → ask.
- **No Python on this machine** — for bulk edits use Edit (`replace_all`) or a Node/`tsx` one-off, never `python`; don't announce it.
- **VPS: no passwords anywhere** (SSH key-only): never suggest `sudo …`; root-on-host recipe is in `ci-infra`.
- **A literal union + its runtime list: derive one** (`as const` array + `(typeof XS)[number]`). **`DEFAULT_*` stay explicit, never `LIST[0]`.**
- URLs / env vars live in one module (`apps/web/src/lib/api.ts`, `apps/api/src/env.ts`). Remove unused code.
- Zod for **all** cross-boundary data (API responses, env, CSV rows, route params); `?.` / `??` for anything that crossed one.
- `pnpm format` first (not `scripts/src/fixtures`). Tests: colocated `*.test.ts(x)`; Vitest 5 (`vi.*`, never Jest APIs; `vitest run`, not watch).

## Workflow

- **One environment: production (the VPS); no staging.** Push to `main` deploys; `stage` is only a working branch. Verify locally first, then watch prod.
- **Open to-dos:** `grep -n "[ ]" PLAN.md` (`⏳` = blocked); a VPS step or prod check adds its boxes under "After deploy".
- **After every task that edited files, end the reply with a commit message** (subject + bullet per change, text only, **no `Co-Authored-By` / agent line**). Never `git commit` / `git push` unless asked.
  Cover **only still-uncommitted work** (`git status --short` first); if nothing was committed this session, cover all session tasks, updated with each prompt.
