# Checklists (moved out of CLAUDE.md to keep every session's context small)

Read the matching item before the change; CLAUDE.md only points here.

## Edge cache

A new cacheable `/api/*` endpoint: `common/cache.ts` headers (`ROLLUP_CACHE`, `STATS_CACHE`, `LOSSES_CACHE`, …) + a Cloudflare Cache Rule (+ `PUBLIC_API_PATH_PREFIXES` if public). Details: `docs/features-reference.md` "Edge cache", `docs/deploy.md`. All layers (browser to Postgres) in one table: `docs/features-reference.md` "Cache layers".

## New endpoint

A new `/api/*` route: `@Throttle` for anything enumerable, a Zod pipe on every input, an `@Inject(Token)` on every dependency, and a `ROLLUP_CACHE` / `STATS_CACHE` header if cacheable (see "Edge cache"). If it is registry-derived, aggregate and non-enumerable, decide whether it joins `PUBLIC_API_PATH_PREFIXES` (`openapi/public-doc.ts`, extend `public-doc.test.ts`) **and the MCP tools** (`apps/api/src/mcp/tools.ts` `TOOL_NAMES` + `TOOL_DESCRIPTIONS` + shape, `mcp.service.ts`, a test in `mcp.service.test.ts`; no per-vehicle or scraped-source fields). Re-publish the MCP Registry entry when the tool list changes, and update the `/mcp` page (`routes/mcp/helpers.ts` `MCP_TOOLS`, `mcp.tool.*`).

## Lazy sections

Below-the-fold sections are `LazySection`s; a new shareable one must list its id in `sections` (and `lib/share-section.ts`). Shared pure helpers of lazy chunks go in `vite.config.ts` `HELPER_GROUPS`.

## Deploy

- Blue/green ⇒ backward-compatible migrations.
- Prod compose images need an exact tag, never `latest` / a floating major (`${X_TAG:?…}` + the key in the `lib.sh` seed loop; rollback = "Deploy" with `image_tag`, `docs/deploy.md` "Rollback"; deploy order and path lists: `deploy.yml`, `docs/deploy.md` "Deploy order"). Long-running services also get `stop_grace_period`.
- New stateful service (like `redis`): exact image tag, internal network only (no `ports`), password via a CI-written `env/<svc>.env` (secret in `deploy-api.yml` + `docs/deploy.md`), healthcheck, `mem_limit`, `cap_drop: [ALL]`, `stop_grace_period`, json-file logs, data under `/opt/carsua/<svc>data` (created in `lib.sh`), started in `deploy-api.sh`'s "stateful services" line, a PLAN.md "Version pins" mention. The api must keep working when it is down (fail open).
- New VPS image (a new `carsua-*` service) ⇒ call `prune_images` from its deploy script (`lib.sh`), otherwise old sha-tagged images fill the disk.
- New env var ⇒ `env.ts` + `deploy-api.yml` + `docs/deploy.md`.
- New VPS deploy step ⇒ a script in `infra/vps/` that sources `/opt/carsua/compose/lib.sh` (`set_env`, `wait_healthy`); rsync `lib.sh` first and add the script to the workflow `paths`. Shared CI bits: `.github/actions/` (`ssh-setup`, `build-image`, `cf-purge`, `setup-node-pnpm` = pnpm + Node + install, the only place those action pins live), `infra/ci/lib.sh` (`emit`, `push_env`).
- Workflow step ⇒ inline `run:` only for ~15 lines of plain glue; longer, branching or reused logic goes to `infra/ci/<name>.sh` (`bash infra/ci/<name>.sh`, inputs via `env:`, `#!/usr/bin/env bash` + `set -euo pipefail`), which `ci.yml` shellchecks. Never put `${{ }}` inside the script.
- New Docker image pulled in CI ⇒ never a bare `docker pull` or `services:` (Docker Hub 429s shared runner IPs): use `pull_image <ref> [mirror-ref]` from `infra/ci/retry.sh` (mirror `public.ecr.aws/docker/library/<name>` for official images), and pass `DOCKERHUB_*` into any new `build-image` caller (`dockerhub-username` / `dockerhub-token`). The secrets are repository-level, not environment-level. Details: `docs/deploy.md` (infra/ci).
- New ingest job ⇒ `scripts/src/jobs.ts` + `run-ingest.sh` + `infra/vps/ingest.cron` + a `/data-status` row (`datasets.ts`, `data-status.service.ts`).

## New public route

`ROUTE_TITLE_KEYS` (`useDocumentTitle.ts`), a `STATIC_PAGES` entry (ua/ru/en) in `apps/api/src/spa/spa-text.ts` (else `noindex`, no sitemap), `max-w-6xl` page width. Add `@Throttle` (`common/throttle.ts`) to any enumerable lookup.

## Docs after a feature

Write-up → `plan-done.md`, one-line ✅ → `PLAN.md`, conventions → `features-reference.md`, user-facing → the newest month file `shared/src/releases/<yyyy-mm>.ts`
(only `new` mailed; new day ⇒ rebuild shared (`LATEST_RELEASE_DATE` is read from the newest month file by `web/latest-release-date.ts`, nothing to bump; restart the dev server); **new month ⇒** a new month file, plus `RELEASE_MONTHS` in `releases/core.ts`, the barrel `releases.ts` and the loader map in `web/src/routes/releases/months.ts`); new feature/source → `AboutRoute.tsx`
(`FEATURES`/`SOURCES` + `about.brief|feature|source.*`, ua/ru/en).

**App version**: on any change to the web app (`apps/web`, user-visible `shared`/`api` changes), set `version` on that day's
release entry (month file) to `v2.<git rev-list --count stage>` (+1 if the commit isn't made yet), overwriting the earlier value for that day.
The footer version itself is computed at Vite start (restart `pnpm dev` to refresh it).
