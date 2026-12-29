---
paths:
  - '.github/**'
  - 'infra/**'
  - 'docker-compose*'
  - '**/Dockerfile'
---

# CI / infra / VPS

- **New Docker service/image, hosted service (CDN, analytics, error tracking) or CI tool ⇒ invoke the `new-technology` skill** (vendor agent skills / MCP check, verdict recorded in `docs/vendored-skills.md`).
- **Workflow `run:` blocks: inline only for ~15 lines of plain glue.** Longer, branching, heredoc-heavy or reused shell goes to `infra/ci/<name>.sh`
  (`bash infra/ci/<name>.sh`, secrets/inputs via the step's `env:`, never `${{ }}` inside the script; `#!/usr/bin/env bash` + `set -euo pipefail`); `ci.yml` shellchecks every tracked `*.sh` (config: `.shellcheckrc`; run locally with `pnpm lint:sh`, which falls back to a pinned Docker image when shellcheck is not installed - run it after editing any `.sh`).
- **VPS: no passwords anywhere** (SSH key-only, `deploy` has no sudo password): never suggest `sudo …`. For root on the host give
  `docker run --rm -it --privileged --pid=host alpine nsenter -t 1 -m -u -n -i bash` (docs/deploy.md first-time setup 7) and run the commands inside it without `sudo`.
- **Whenever you tell the user to add a GitHub variable or secret, state the scope explicitly: Repository (Settings → Secrets and variables → Actions → Repository secrets/variables) or Environment (Settings → Environments → `<name>` → Environment secrets/variables), and whether it is a secret or a variable.** Never just "add it to GitHub". Check how the consuming job reads it first (a job with `environment:` sees both scopes; one without sees repository-level only); default to repository-level unless the job is bound to an environment.
- Caddy `request_body max_size` (api and cms sites) must stay above the upload limits in `packages/shared/src/uploadLimits.ts` / `UPLOAD_SIZE_LIMIT_BYTES`: `apps/api/src/csp/upload-walls.test.ts` guards it.
- Adding or changing a deploy step, service, env var or image: use the `vps-deploy-change` skill. A local-stack change in `infra/docker-compose*.yml` also changes `scripts/src/local/services.ts` and `docs/local-setup.md`.
- Environments: one, production. `main` deploys; `stage` is a working branch only.

## Library skills (vendored, `docs/vendored-skills.md`) - these rules win

- `docker-build-strategies` (Dockerfiles), `docker-compose-patterns` (compose), `docker-destructive-guardrails` (prune/rm/down -v: state what is lost, confirm first), `docker-project-foundations` (only for a brand-new stack). Overrides: keep the existing `docker-compose*.yml` file names; pinned tags only, never `latest`; never suggest `sudo`; long shell goes to `infra/ci/*.sh`.
