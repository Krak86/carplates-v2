---
name: deploy-change
description: Checklist for deploy-affecting changes - migrations, compose image tags, new stateful service or VPS image, new env var, new VPS deploy step, CI Docker pulls, new ingest job.
when_to_use: Use when changing docker compose files, deploy workflows, infra/vps or infra/ci scripts, adding an env var, a service, a migration that deploys, or an ingest job; and before merging to main.
---

- Blue/green ⇒ backward-compatible migrations.
- Prod compose images need an exact tag, never `latest` / a floating major (`${X_TAG:?…}` + the key in the `lib.sh` seed loop; rollback = "Deploy" with `image_tag`, `docs/deploy.md` "Rollback"; deploy order and path lists: `deploy.yml`, `docs/deploy.md` "Deploy order"). Long-running services also get `stop_grace_period`.
- New stateful service (like `redis`): exact image tag, internal network only (no `ports`), password via a CI-written `env/<svc>.env` (secret in `deploy-api.yml` + `docs/deploy.md`), healthcheck, `mem_limit`, `cap_drop: [ALL]`, `stop_grace_period`, json-file logs, data under `/opt/carsua/<svc>data` (created in `lib.sh`), started in `deploy-api.sh`'s "stateful services" line, a PLAN.md "Version pins" mention. The api must keep working when it is down (fail open).
- New VPS image (a new `carsua-*` service) ⇒ call `prune_images` from its deploy script (`lib.sh`), otherwise old sha-tagged images fill the disk.
- New env var ⇒ `env.ts` + `deploy-api.yml` + `docs/deploy.md`.
- New VPS deploy step ⇒ a script in `infra/vps/` that sources `/opt/carsua/compose/lib.sh` (`set_env`, `wait_healthy`); rsync `lib.sh` first and add the script to the workflow `paths`. Shared CI bits: `.github/actions/` (`ssh-setup`, `build-image`, `cf-purge`, `setup-node-pnpm` = pnpm + Node + install, the only place those action pins live), `infra/ci/lib.sh` (`emit`, `push_env`).
- Workflow step ⇒ inline `run:` only for ~15 lines of plain glue; longer, branching or reused logic goes to `infra/ci/<name>.sh` (`bash infra/ci/<name>.sh`, inputs via `env:`, `#!/usr/bin/env bash` + `set -euo pipefail`), which `ci.yml` shellchecks. Never put `${{ }}` inside the script.
- New GitHub secret/variable ⇒ when telling the user to add it, name the scope (**Repository** vs **Environment**) and the kind (secret vs variable), and check whether the consuming job declares `environment:` (see `ci-infra` rule).
- New Docker image pulled in CI ⇒ never a bare `docker pull` or `services:` (Docker Hub 429s shared runner IPs): use `pull_image <ref> [mirror-ref]` from `infra/ci/retry.sh` (mirror `public.ecr.aws/docker/library/<name>` for official images), and pass `DOCKERHUB_*` into any new `build-image` caller (`dockerhub-username` / `dockerhub-token`). The secrets are repository-level, not environment-level. Details: `docs/deploy.md` (infra/ci).
- New ingest job ⇒ `scripts/src/jobs.ts` + `run-ingest.sh` + `infra/vps/ingest.cron` + a `/data-status` row (`datasets.ts`, `data-status.service.ts`).

Library skills (vendored, rules win): `docker-build-strategies` for Dockerfile edits, `docker-compose-patterns` for compose, `docker-destructive-guardrails` before any prune/rm/`down -v`. Overrides in `.claude/rules/ci-infra.md`.
