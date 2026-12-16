---
paths:
  - '.github/**'
  - 'infra/**'
  - 'docker-compose*'
  - '**/Dockerfile'
---

# CI / infra / VPS

- **Workflow `run:` blocks: inline only for ~15 lines of plain glue.** Longer, branching, heredoc-heavy or reused shell goes to `infra/ci/<name>.sh`
  (`bash infra/ci/<name>.sh`, secrets/inputs via the step's `env:`, never `${{ }}` inside the script; `#!/usr/bin/env bash` + `set -euo pipefail`); `ci.yml` shellchecks `infra/ci` + `infra/vps`.
- **VPS: no passwords anywhere** (SSH key-only, `deploy` has no sudo password): never suggest `sudo …`. For root on the host give
  `docker run --rm -it --privileged --pid=host alpine nsenter -t 1 -m -u -n -i bash` (docs/deploy.md first-time setup 7) and run the commands inside it without `sudo`.
- Adding or changing a deploy step, service, env var or image: use the `deploy-change` skill.
- Environments: one, production. `main` deploys; `stage` is a working branch only.
