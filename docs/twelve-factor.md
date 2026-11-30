# Twelve-Factor App: status per factor

Checked against https://12factor.net (audit 2026-11-18, quick items built 2026-11-21, security view in `docs/security-wiki.md` section 2).
Twelve-Factor is about **operability**, not security. Following every factor to the letter is not worth it for one VPS and one API instance;
"Partly" rows are conscious choices, with the trigger for revisiting.

## Summary

| #    | Factor              | Status           | Short reason                                                      |
| ---- | ------------------- | ---------------- | ----------------------------------------------------------------- |
| I    | Codebase            | Fully            | One monorepo, many deploys                                        |
| II   | Dependencies        | Partly           | Node/pnpm locked; ALPR hash-pinned; base images pinned by tag     |
| III  | Config              | Fully, with gaps | Zod env, fail-fast; secrets visible in `docker inspect`           |
| IV   | Backing services    | Fully            | Everything attached by URL                                        |
| V    | Build, release, run | Fully            | SHA-tagged images, rollback by `image_tag`, immutable web build   |
| VI   | Processes           | Partly           | Stateless API; `contact-limiter` is in memory by design           |
| VII  | Port binding        | Fully            | `PORT`; only Caddy publishes 443                                  |
| VIII | Concurrency         | Partly           | Ingest is its own process; timers run inside the API              |
| IX   | Disposability       | Fully            | Shutdown hooks, exec-form `CMD`, healthchecks, 30s grace          |
| X    | Dev/prod parity     | Fully            | Same Postgres 18.6 and Redis in dev and prod                      |
| XI   | Logs                | Partly           | stdout JSON, rotated json-file, Sentry; PII scrubbed              |
| XII  | Admin processes     | Fully            | Migrations, seed, ingest as one-off `compose run --rm`            |

## Per factor

### I. Codebase - Fully
One repo (pnpm monorepo), many deploys: blue/green API colours on the VPS and the `stage` branch. Nothing is shared between repos
(v1 `../carplates/` is separate and untouched).

### II. Dependencies - Partly
- Done: `pnpm-lock.yaml` is frozen in CI and images, `packageManager` is pinned, no `latest` in prod compose (`caddy:2.11.9`),
  ALPR `requirements.txt` is hash-pinned (wiki step 21), version pins live in PLAN.md.
- Partly: system packages inside base images come from the image tag, not a lockfile.

### III. Config - Fully, with gaps
- Done: every setting is an env var, validated by Zod in `apps/api/src/env.ts`; `assertProductionEnv` fails fast in production; ALPR fails closed.
- Gap: secrets are plain env vars, so they show in `docker inspect` (wiki step 15).
- Gap: the SPA gets build-time `VITE_*` values, not runtime config. Only matters with a real stage env promoting the same bundle.

### IV. Backing services - Fully
Postgres, Redis, ALPR, mail and R2 are all reached by URL from env. Swapping or isolating one is a config change.

### V. Build, release, run - Fully
Images are tagged by commit SHA, the env file selects the tag, blue/green switches colours, web releases are immutable.
"Deploy API" accepts an `image_tag` for rollback (`docs/deploy.md` "Rollback"). Signed provenance + SBOM are checked weekly (wiki step 26).

### VI. Processes - Partly
The API is stateless: sessions live in Postgres, throttle counters in Redis. Exception: `contact-limiter` keeps counters in memory by design.
Revisit at 2+ API replicas.

### VII. Port binding - Fully
The API binds `PORT`. Only Caddy publishes 443; everything else stays on the compose network.

### VIII. Concurrency - Partly
Ingest is its own process type, protected by `pg_try_advisory_lock`. In-API timers (alarm poller, losses refresh, account purge, shares cleanup,
server stats) run once per replica: fine at one replica, move to a worker at 2+ (`docs/microservices-plan.md`).

### IX. Disposability - Fully
`enableShutdownHooks`, exec-form `CMD`, container healthchecks, `stop_grace_period: 30s`. A new colour starts fast and the old one drains.

### X. Dev/prod parity - Fully
The same Postgres 18.6 and Redis run in dev and prod (compose). Dev binds 127.0.0.1.

### XI. Logs - Partly
- Done: logs go to stdout as JSON in production, Docker rotates the json-file driver, Sentry catches errors, PII is scrubbed (wiki D56, D57),
  Caddy writes its access log to stdout (wiki step 16).
- Partly: no central log store; logs are read with `docker compose logs` on the VPS.

### XII. Admin processes - Fully
Migrations, `seed-if-empty` and ingest run as one-off `docker compose run --rm` with the same release image as the API.

## Beyond the Twelve-Factor App (Hoffman, 2016)

| Addition                      | Where                                                      |
| ----------------------------- | ---------------------------------------------------------- |
| API first                     | Curated public OpenAPI subset (wiki D36)                   |
| Telemetry                     | Sentry + PostHog (wiki D56, D57)                           |
| Authentication, authorization | Sessions, guards, sudo mode (wiki D28-D30)                 |

## Open gaps (cheap ones are done)

- Runtime-injected SPA config instead of build-time `VITE_*` (III).
- Timers to a worker, `contact-limiter` to Redis (VI, VIII), only at 2+ replicas.
- Secrets outside env vars (III), wiki step 15.
- Central log store (XI).
