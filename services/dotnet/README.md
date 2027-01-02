# .NET service (`services/dotnet`)

Optional .NET 10 service (plan: `docs/stack-expansion-plan.md` "Phase 11", rules: `.claude/rules/dotnet.md`). Nothing in `apps/web` or `apps/api` depends on it. In production it is https://carsua.app/partners (`docs/deploy.md` "Partner portal").

| Project           | What                                                                 | Image             | Local                          |
| ----------------- | -------------------------------------------------------------------- | ----------------- | ------------------------------ |
| `Carsua.Partners` | Blazor Web App, static SSR; overview, keys, usage, docs; no database | `carsua-partners` | http://localhost:8092/partners |

## Run (Docker only, no SDK on the host)

```sh
pnpm dotnet:docker   # build the image and wait until healthy
pnpm dotnet:down
docker compose -f infra/docker-compose.yml --profile dotnet logs -f partners
```

There is no hot reload: after a code change run `pnpm dotnet:docker` again. If the editor underlines code that the Docker build accepts (seen after moving files), run **Developer: Reload Window** in VS Code.

## Try it in the browser

1. `pnpm dotnet:docker`, and `pnpm dev` for the API and the web.
2. Sign in at http://localhost:5173/login by email with a fresh `@example.com` address; the code is in Mailpit at http://localhost:8025 (no mail: see "Signed in, against a local API" below).
3. Open http://localhost:8092/partners: it shows you as signed in.
4. On **Keys**, create a key and copy it (shown once).
5. Call the API with it, expect `200` (PowerShell: `curl.exe`):
   ```sh
   curl -i -H "x-api-key: <your key>" http://localhost:3000/api/stats
   ```
6. Open **Usage**: the call is counted; hover the chart or move its slider.
7. Revoke the key and repeat the call: expect `401`.
8. Check the **Docs** page, the ua / ru / en switch and sign-out.

## Test

```sh
bash infra/ci/service-test.sh carsua-partners services/dotnet services/dotnet/partners.Dockerfile
```

The script needs `trivy` on PATH. The portal has no Testcontainers tests, so nothing mounts the Docker socket.

The tests alone, without `trivy` (from the repo root):

```sh
docker build --target test -f services/dotnet/partners.Dockerfile --build-context contracts=contracts \
  --build-context fixtures=packages/shared/src/__fixtures__ services/dotnet
```

A successful build means the tests passed. To see the counts, or to rerun when nothing changed, add `--progress=plain --no-cache-filter test`.

### Signed in, against a local API

The sign-in code has to reach Mailpit. If the API on :3000 cannot send it (it answered 500 to `POST /api/auth/email/start` on 2026-12-29, cause not checked), run a second one and point the container at it:

```sh
PORT=3010 MAIL_TRANSPORT=smtp pnpm --filter @carplates/api dev
PARTNERS_API_URL=http://host.docker.internal:3010 docker compose -f infra/docker-compose.yml --profile dotnet up -d --wait partners
```

Sign in with a fresh `@example.com` address (a repeat for the same one may send no mail) and read the code at http://localhost:8025. Afterwards run the `docker compose` line again without the variable. Stopping the `pnpm` task can leave its `node` process listening on :3010: stop that one too.

## Environment

| Variable               | What                                                                   | Local default (compose)            |
| ---------------------- | ---------------------------------------------------------------------- | ---------------------------------- |
| `PARTNERS_API_URL`     | API base URL, server to server. Required                               | `http://host.docker.internal:3000` |
| `PARTNERS_SIGN_IN_URL` | Sign-in page as the browser sees it. Required                          | `http://localhost:5173/login`      |
| `TRUST_PROXY`          | Client IP from `X-Forwarded-For`; only behind a proxy that sets it     | off                                |
| `PARTNERS_OPENAPI_URL` | OpenAPI JSON linked from the docs; default `/.well-known/openapi.json` | `http://localhost:3000/...`        |
| `PARTNERS_KEYS_DIR`    | Where form-token keys are kept; unset = memory                         | `/keys` (volume `partners_keys`)   |

The pages need the API and, for signing in, the web on the host (`pnpm dev`): the `carsua_sid` cookie set on `localhost` is shared across ports.

`Carsua.Partners` has no database: all data comes from the API.

## Changing packages

Versions live in `Directory.Packages.props`. Restore runs in locked mode, so regenerate the lock files after a change (Git Bash, from this folder; use the SDK image pinned in the Dockerfile):

```sh
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/src" -w /src <sdk image> \
  dotnet restore Carsua.slnx --artifacts-path /tmp/artifacts --force-evaluate
```

A new lock file also goes into the `osv-scanner` lists (`.github/workflows/security.yml`, `infra/ci/security-check.mjs`).
