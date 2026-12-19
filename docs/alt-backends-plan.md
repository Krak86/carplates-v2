# Alternative backends: Spring Boot, .NET 10, FastAPI (plan 2026-12-08, docs only, nothing built)

> **Folded into [stack-expansion-plan.md](stack-expansion-plan.md) as the optional Phase 12 (2026-12-19).** Step numbers below stay as they are. Step 1.2 (contract export) moved to Phase 9.1. Spring and .NET start from the Phase 10 / 11 skeletons and rules (`services/spring`, `services/dotnet`) instead of `apps/api-spring` and `apps/api-dotnet`; FastAPI is the only brand-new stack. Each per-stack line below counts as one session-sized box (<= ~150k tokens).

Learning / showcase, not a need: prod stays on NestJS (`apps/api`). Goal: re-implement a **core slice** of the API in three stacks,
each in its own folder with its own Dockerfile, and switch between all four with **one env var** the Twelve-Factor way.
NestJS stays the **reference implementation and the contract owner**; full parity is out of scope (64 controllers, ~169 endpoints,
~23k lines, SSR mail, sharp/resvg, ffmpeg, local embeddings, BullMQ, SSE).

## Can we switch easily with Twelve-Factor?

Yes, for the slice. The app already follows III/IV/VII/IX/XI (PLAN.md "Twelve-Factor audit"), so a port that reads the same env
vars, binds `PORT`, answers `/healthz` the same way, logs JSON to stdout, stops cleanly on SIGTERM and never runs migrations is a
drop-in image. What does **not** switch for free:

- Endpoints outside the slice: the alt backends answer `501`, so those web sections show their error state.
- Helper semantics from `packages/shared` (`normalizePlate`, `countOwners`, `mergeBodyStats`, stats folding, collation): rewritten
  per language, guarded by a golden conformance suite, not by shared code.

## Slice (identical HTTP contract in all 4 backends)

| Route                                                                 | Spec (NestJS file)                                                                                                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /healthz`                                                        | `health/health.controller.ts` - always 200 `{status:'ok', db:'up'\|'down'}`                                                                                        |
| `GET /api/plate/:plate`, `/api/plate/:plate/history`                  | `plate/plate.service.ts` - `current_registration` MV + `registrations`; 404 + `missed_lookups` upsert; throttle 100/min                                            |
| `GET /api/vin/:vin`                                                   | `vin/vin.service.ts` - registry by VIN + NHTSA decode (10 s, 2 MB cap, FIFO 500 cache); 400/404/502 rules; throttle 30/min                                         |
| `GET /api/stats`, `/api/stats/version`, `/api/stats/field/:dimension` | `stats/stats.service.ts` - stats MVs; `Cache-Control` = `STATS_CACHE` (`common/cache.ts`), none on `/version`                                                      |
| `GET /api/search`, `/api/search/{brands,models,operations,bodies}`    | `search/search.service.ts` - `searchQuerySchema` rules, cap 10 000, `totalIsExact`, sort nulls last + plate tiebreak                                               |
| SPA                                                                   | `spa/spa.controller.ts` - static files from `WEB_DIST_DIR` with its cache headers, `index.html` fallback with static meta only (no per-plate meta, `/og`, sitemap) |
| any other `/api/*`                                                    | `501 {statusCode:501, error:'NOT_IMPLEMENTED', message:'Not available in the <impl> backend'}`                                                                     |

Out of the slice for now: auth / `features` (session cookie), admin, mail, uploads, SSE, AI, per-plate `<meta>`, Redis throttler store.

## Shared rules every port copies

- **Error body** `{statusCode, error: <HttpStatus enum name, e.g. "NOT_FOUND">, message}` (`common/all-exceptions.filter.ts`); validation → 400, issues joined by `"; "`.
- **Origin guard** for non-GET `/api/*` (`common/origin.guard.ts`).
- **Throttle** per IP on `/api/*`: 30/1s, 150/60s, 1500/1h + route overrides (`common/throttle.ts`); `THROTTLE_DISABLED` only outside production; client IP from `X-Forwarded-For` only with `TRUST_PROXY`. In memory.
- **Headers** from `main.ts` (nosniff, `SAMEORIGIN`, HSTS in prod, fallback CSP, referrer-policy) and **CORS** (`PUBLIC_SITE_URL` in prod, reflect otherwise, credentials).
- **Logs**: JSON lines when `NODE_ENV=production`, plates / VINs / emails / IPs redacted (`common/redacting-logger.ts`).
- **Upstream fetch** like `common/fetch-json.ts`: https only, no private hosts, timeout, byte cap, schema-validated.
- **Region names** from the DB table `registry.plate_regions`, never another hard-coded copy of `regions.ts`.
- **No migrations, no seeding**: the schema is owned by `packages/db/migrations`.
- **Env vars** (same names and defaults as `apps/api/src/env.ts`): `NODE_ENV`, `PORT` (3000), `DATABASE_URL`, `DB_POOL_MAX`,
  `DB_CONNECT_TIMEOUT_MS`, `DB_IDLE_TIMEOUT_MS`, `DB_STATEMENT_TIMEOUT_MS`, `DB_IDLE_IN_TX_TIMEOUT_MS`, `DB_LOCK_TIMEOUT_MS`,
  `PUBLIC_SITE_URL`, `WEB_DIST_DIR`, `NHTSA_BASE_URL`, `TRUST_PROXY`, `THROTTLE_DISABLED`, `GIT_SHA`. Fail fast on invalid config;
  ignore every other var, so one env file serves all four.

## Layout

```
apps/api            NestJS (reference, default)
apps/api-spring     Spring Boot
apps/api-dotnet     ASP.NET Core (.NET 10)
apps/api-fastapi    FastAPI
contracts/          JSON Schemas generated from Zod, plate/VIN vectors, golden responses
tests/conformance   language-agnostic HTTP suite run against any backend URL
```

No `package.json` in the three new apps, so pnpm ignores them. **Build and test through Docker only** (no Python on this machine;
Java / .NET not assumed locally). Exact versions are looked up at build time, pinned exactly (base images by digest) and recorded
in PLAN.md "Version pins".

|               | Spring                                    | .NET                                                     | FastAPI                         |
| ------------- | ----------------------------------------- | -------------------------------------------------------- | ------------------------------- |
| Runtime       | Java 25 LTS, Spring Boot 4.x              | .NET 10 LTS                                              | Python 3.14                     |
| HTTP          | Web MVC + virtual threads                 | Minimal APIs                                             | FastAPI + uvicorn               |
| DB            | `JdbcClient` (plain SQL), HikariCP        | Npgsql + Dapper                                          | psycopg 3 pool (plain SQL)      |
| Upstream      | `RestClient`                              | `IHttpClientFactory`                                     | httpx                           |
| Validation    | Jakarta Validation / records              | `IValidatableObject` or FluentValidation                 | Pydantic v2                     |
| Config        | `@ConfigurationProperties` + `@Validated` | `IOptions` + `ValidateOnStart`                           | pydantic-settings               |
| Throttle      | Bucket4j (in memory)                      | built-in `RateLimiter`                                   | own sliding-window middleware   |
| Logs          | Boot structured logging (JSON)            | `AddJsonConsole`                                         | stdlib logging + JSON formatter |
| Tests         | JUnit 5 + Testcontainers                  | xUnit + Testcontainers                                   | pytest + httpx                  |
| Build         | Gradle Kotlin DSL wrapper                 | `dotnet` SDK image                                       | uv                              |
| Runtime image | JRE slim, non-root                        | `aspnet` chiseled `-extra` (ICU for Ukrainian collation) | `python:*-slim`, non-root       |

## Steps

### 1. Contract and conformance (TS side, done once)

- [ ] 1.1 Move the inline `normalizePlate` / `isVin` / `isUaPlate` cases of `packages/shared/src/plate.test.ts` into `contracts/vectors/plate.json`; `plate.test.ts` reads that file (TS stays authoritative).
- [ ] 1.2 `scripts/src/export-contracts.ts` + `pnpm export:contracts`: `z.toJSONSchema` for the slice schemas (`plateLookupResponseSchema`, `plateHistoryResponseSchema`, `vinDecodeResponseSchema`, `statsResponseSchema`, `statsFieldResponseSchema`, `dataVersionResponseSchema`, `searchResponseSchema` + suggestion schemas, `apiErrorSchema`) → `contracts/schemas/*.json`.
- [ ] 1.3 `tests/conformance` workspace package (vitest + fetch, `--base-url`): cases from `plate.int.test.ts` / `vin.int.test.ts`, plus stats, search (filters, paging, sort, 10 000 cap), error shapes (400/404/501), headers, `/healthz`, a 429 burst. Each response is checked against its JSON Schema **and** deep-compared to `contracts/golden/*.json`.
- [ ] 1.4 `pnpm conformance:record` records goldens from NestJS on the synthetic seed; VIN case uses an NHTSA URL that fails by rule (private host), so the registry-only path is deterministic.
- [ ] 1.5 NestJS: unknown `/api/*` already 404s; decide whether it also answers 501 for parity, or the 501 case is skipped for `api`.

### 2. Switch by one env var (dev compose)

- [ ] 2.1 `infra/docker-compose.api.yml`: one `api` service, `build.dockerfile: apps/${API_APP:-api}/Dockerfile`, `image: carsua-${API_APP:-api}:dev`, shared `env_file`, `PORT=3000`, `WEB_DIST_DIR` bind mount, `depends_on postgres healthy`, `stop_grace_period: 30s`, `read_only` + tmpfs.
- [ ] 2.2 Root script `pnpm api:docker <app>` wrapping `API_APP=<app> docker compose -f infra/docker-compose.yml -f infra/docker-compose.api.yml up -d --build api`.
- [ ] 2.3 Prod compose, Caddyfile and deploy workflows stay untouched.

### 3. Project skeleton, config and Dockerfile

- [ ] 3.1 Spring: `apps/api-spring` Gradle Kotlin DSL wrapper, `server.port=${PORT:3000}`, `server.shutdown=graceful`, `@ConfigurationProperties` for the env list, multi-stage Dockerfile (`test` stage, JRE runtime, `HEALTHCHECK`, exec-form `CMD`), README.
- [ ] 3.2 .NET: `apps/api-dotnet` solution (app + test project), Kestrel bound to `PORT`, `IOptions` + `ValidateOnStart`, `HostOptions.ShutdownTimeout`, multi-stage Dockerfile (`sdk` → chiseled `aspnet -extra`), README.
- [ ] 3.3 FastAPI: `apps/api-fastapi` uv project (`pyproject.toml` + `uv.lock`), pydantic-settings, uvicorn on `PORT` with graceful timeout, multi-stage Dockerfile (uv build → slim runtime, non-root), README.

### 4. Cross-cutting layer

- [ ] 4.1 Spring: `@RestControllerAdvice` error body, `OncePerRequestFilter`s for headers / origin guard / throttle, CORS config, JSON logging + redaction converter, 501 fallback handler.
- [ ] 4.2 .NET: exception middleware with the error body, header / origin middleware, `AddRateLimiter` partitioned by IP (3 buckets + overrides), CORS policy, `AddJsonConsole` + redaction, `MapFallback` 501 for `/api/{**rest}`.
- [ ] 4.3 FastAPI: exception handlers (`HTTPException`, `RequestValidationError` → 400 body), middleware for headers / origin / throttle, `CORSMiddleware`, JSON log formatter + redaction filter, catch-all 501 route.

### 5. DB access and `/healthz`

- [ ] 5.1 Spring: HikariCP from `DATABASE_URL` + the `DB_*` timeouts (`statement_timeout`, `idle_in_transaction_session_timeout`, `lock_timeout` as connection init), `/healthz` with `select 1`.
- [ ] 5.2 .NET: `NpgsqlDataSource` from `DATABASE_URL` (URL → connection string) + the same timeouts, `/healthz`.
- [ ] 5.3 FastAPI: psycopg `ConnectionPool` opened in lifespan, closed on shutdown, same timeouts, `/healthz`.

### 6. Plate normalization and helpers

- [ ] 6.1 Spring: `PlateNormalizer`, `isVin`, `isUaPlate`, `countOwners`, `hasImportOperation`, region lookup from `registry.plate_regions`; unit tests read `contracts/vectors/plate.json`.
- [ ] 6.2 .NET: same, xUnit `[Theory]` over the vectors.
- [ ] 6.3 FastAPI: same, `pytest.mark.parametrize` over the vectors.

### 7. Plate endpoints

- [ ] 7.1 Spring: `/api/plate/:plate` + `/history`, 404 + fire-and-forget `missed_lookups` upsert, throttle override.
- [ ] 7.2 .NET: same.
- [ ] 7.3 FastAPI: same.

### 8. VIN endpoint

- [ ] 8.1 Spring: registry by VIN + worn-plate rows, NHTSA client with fetch-json rules, FIFO 500 cache, 400/404/502 rules, throttle override.
- [ ] 8.2 .NET: same.
- [ ] 8.3 FastAPI: same (async httpx, size cap while streaming).

### 9. Stats endpoints

- [ ] 9.1 Spring: `/api/stats` (incl. `mergeBodyStats`), `/version` (sha1, 16 hex), `/field/:dimension`, `Cache-Control`.
- [ ] 9.2 .NET: same.
- [ ] 9.3 FastAPI: same.

### 10. Search endpoints

- [ ] 10.1 Spring: suggestions (`brands`, `models`, `operations`, `bodies`) + `/api/search` with filters, brand/model spelling resolution, 10 000 cap, LRU (16, 5 min), sort with `Collator` for `uk`.
- [ ] 10.2 .NET: same, `CompareInfo` for `uk-UA` (ICU).
- [ ] 10.3 FastAPI: same; sort via PyICU or SQL `COLLATE "uk-UA-x-icu"`, whichever matches the goldens.

### 11. SPA serving

- [ ] 11.1 Spring: static files from `WEB_DIST_DIR` with the NestJS cache headers, `index.html` fallback re-read on mtime/size change (symlink swap), static meta per path.
- [ ] 11.2 .NET: `PhysicalFileProvider` + same rules.
- [ ] 11.3 FastAPI: own handler (not `StaticFiles` defaults) to match the headers.

### 12. Conformance green

- [ ] 12.1 Spring: `pnpm api:docker api-spring` → `healthy`, `pnpm conformance --base-url http://localhost:3000` green.
- [ ] 12.2 .NET: same with `api-dotnet`.
- [ ] 12.3 FastAPI: same with `api-fastapi`.

### 13. CI

- [ ] 13.1 `.github/workflows/alt-backends.yml`, path-filtered (`apps/api-*`, `contracts/`, `tests/conformance/`), matrix over the three apps: build the `test` stage, Postgres (pinned) + migrations + synthetic seed, run the image, run conformance. Not part of `deploy.yml`; actions pinned like the other workflows.
- [ ] 13.2 Spring / .NET / FastAPI: Trivy (or the existing image scan) on each image, same severity gate as `apps/api`.

### 14. Docs

- [ ] 14.1 `docs/features-reference.md` section "Alternative backends" (slice, rules, switching, adding an endpoint: Nest first → `export:contracts` → `conformance:record` → port in each stack).
- [ ] 14.2 `docs/commands-reference.md`: `export:contracts`, `conformance`, `conformance:record`, `api:docker`.
- [ ] 14.3 PLAN.md section + version pins; one line in CLAUDE.md Layout noting the three apps may re-implement plate logic, guarded by `contracts/`.
- [ ] 14.4 the matching `.claude/skills/` checklist "new endpoint": if it is in the slice, port it to the three stacks or it stays 501.

Order: step 1-2 first; then steps 3-12 stack by stack (Spring, then .NET, then FastAPI), one stack per session; then 13-14.

## Risks

- **Sorting**: `Intl.Collator` in `search.service.ts` vs Java `Collator`, .NET ICU, Python; the goldens will show edge-case differences.
- **JSON details**: dates as `YYYY-MM-DD` strings, `null` vs missing fields, integer vs numeric from Postgres `sum()`; match the Zod schemas exactly.
- **Drift**: a Nest change in the slice without `conformance:record` leaves the ports silently behind; CI step 13 catches it only when goldens are re-recorded.

## Verification

- `pnpm --filter @carplates/shared test` green after the vector move; `pnpm export:contracts` reruns with no git diff.
- Synthetic DB (`SELECT count(*) FROM registry.registrations` first, per CLAUDE.md), `pnpm conformance:record` against NestJS.
- For each of `api`, `api-spring`, `api-dotnet`, `api-fastapi`: `pnpm api:docker <app>`, `docker compose ps` shows `healthy`, conformance green, `docker compose logs api` shows JSON lines with plates redacted, `docker compose stop api` exits within the grace period.
- The web app against each backend: plate, VIN, `/stats`, `/search` render; other sections show their normal error state (501).
