# .NET service (`services/dotnet`)

Optional .NET 10 service (plan: `docs/stack-expansion-plan.md` "Phase 11", rules: `.claude/rules/dotnet.md`). Nothing in `apps/web` or `apps/api` depends on it, and it is not deployed yet.

| Project           | What                                                               | Image             | Local                          |
| ----------------- | ------------------------------------------------------------------ | ----------------- | ------------------------------ |
| `Carsua.Shared`   | DB options + Npgsql data source, masked JSON logs, container probe | -                 | -                              |
| `Carsua.Partners` | Blazor Web App, static SSR; overview + sign-in, no database        | `carsua-partners` | http://localhost:8092/partners |

## Run (Docker only, no SDK on the host)

```sh
pnpm dotnet:docker   # build the image and wait until healthy
pnpm dotnet:down
```

## Test

```sh
bash infra/ci/service-test.sh carsua-partners services/dotnet services/dotnet/partners.Dockerfile
```

The script needs `trivy` on PATH. It mounts the Docker socket into the `test` image for the Testcontainers tests, so run it only on a machine where that is acceptable.

## Environment

| Variable               | What                                                               | Local default (compose)            |
| ---------------------- | ------------------------------------------------------------------ | ---------------------------------- |
| `PARTNERS_API_URL`     | API base URL, server to server. Required                           | `http://host.docker.internal:3000` |
| `PARTNERS_SIGN_IN_URL` | Sign-in page as the browser sees it. Required                      | `http://localhost:5173/login`      |
| `TRUST_PROXY`          | Client IP from `X-Forwarded-For`; only behind a proxy that sets it | off                                |

The pages need the API and, for signing in, the web on the host (`pnpm dev`): the `carsua_sid` cookie set on `localhost` is shared across ports.

`Carsua.Partners` has no database. The `DB_*` options of `Carsua.Shared` (`Data/DatabaseOptions.cs`) have no running consumer; only the Testcontainers tests in `Carsua.Partners.Tests` use them.

## Changing packages

Versions live in `Directory.Packages.props`. Restore runs in locked mode, so regenerate the lock files after a change (Git Bash, from this folder; use the SDK image pinned in the Dockerfiles):

```sh
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/src" -w /src <sdk image> \
  dotnet restore Carsua.slnx --artifacts-path /tmp/artifacts --force-evaluate
```

A new lock file also goes into the `osv-scanner` lists (`.github/workflows/security.yml`, `infra/ci/security-check.mjs`).
