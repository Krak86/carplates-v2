# .NET services (`services/dotnet`)

Optional .NET 10 services (plan: `docs/stack-expansion-plan.md` "Phase 11", rules: `.claude/rules/dotnet.md`). Nothing in `apps/web` or `apps/api` depends on them, and they are not deployed yet.

| Project            | What                                                               | Image              | Local                          |
| ------------------ | ------------------------------------------------------------------ | ------------------ | ------------------------------ |
| `Carsua.Shared`    | DB options + Npgsql data source, masked JSON logs, container probe | -                  | -                              |
| `Carsua.Valuation` | Minimal API; so far only `/healthz`                                | `carsua-valuation` | http://localhost:8091/healthz  |
| `Carsua.Partners`  | Blazor Web App, static SSR; one placeholder page, no database      | `carsua-partners`  | http://localhost:8092/partners |

## Run (Docker only, no SDK on the host)

```sh
pnpm dotnet:docker   # build both images and wait until healthy
pnpm dotnet:down
```

## Test

```sh
bash infra/ci/service-test.sh carsua-valuation services/dotnet services/dotnet/valuation.Dockerfile
bash infra/ci/service-test.sh carsua-partners services/dotnet services/dotnet/partners.Dockerfile
```

The script needs `trivy` on PATH. It mounts the Docker socket into the `test` image for the Testcontainers tests, so run it only on a machine where that is acceptable.

## Environment (`Carsua.Valuation`)

| Variable                                      | Default                  |
| --------------------------------------------- | ------------------------ |
| `DATABASE_URL`                                | required (`postgres://`) |
| `DB_POOL_MAX`                                 | 10                       |
| `DB_CONNECT_TIMEOUT_MS`                       | 5000                     |
| `DB_IDLE_TIMEOUT_MS`                          | 30000                    |
| `DB_STATEMENT_TIMEOUT_MS`                     | 30000                    |
| `DB_IDLE_IN_TX_TIMEOUT_MS`                    | 30000                    |
| `DB_LOCK_TIMEOUT_MS`                          | 5000                     |

A timeout of 0 disables that limit. `/healthz` answers 200 with `"db": "down"` when the database is unreachable.

## Changing packages

Versions live in `Directory.Packages.props`. Restore runs in locked mode, so regenerate the lock files after a change (Git Bash, from this folder; use the SDK image pinned in the Dockerfiles):

```sh
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/src" -w /src <sdk image> \
  dotnet restore Carsua.slnx --artifacts-path /tmp/artifacts --force-evaluate
```

A new lock file also goes into the `osv-scanner` lists (`.github/workflows/security.yml`, `infra/ci/security-check.mjs`).
