---
paths:
  - 'services/spring/**'
  - 'apps/api-spring/**'
  - 'infra/vps/deploy-spring.sh'
  - 'infra/ci/service-test.sh'
---

# Spring Boot (`services/spring`, image `carsua-spring`)

Plan: `docs/stack-expansion-plan.md` "Phases 9-12" (read "Rules for all of Phases 9-12" and your step's box first). `apps/api-spring` is the optional Phase 12 port: `docs/alt-backends-plan.md` "Shared rules every port copies" applies there too.

## Boundaries

- Optional and safe to break: `apps/web` and `apps/api` never depend on it; every call from Nest goes through a flag with an inline fallback.
- **No plate, VIN or region logic**: Nest sends finished data. Phase 12 is the only exception, tested against `contracts/vectors/`.
- **TypeScript owns the contract**: `contracts/schemas/*.json` comes from `pnpm export:contracts`. Read it in tests, never hand-edit it.
- **Nest + `packages/db/migrations` own the schema**: no Flyway, Liquibase or `ddl-auto`, no seeding.
- One image, two Spring profiles: `render` (no database, `internal: true` network, Nest's API key only) and `console` (own Postgres role with a short GRANT list).

## Docker only

- No JDK or Gradle on the dev machine: never run `gradle`, `./gradlew` or `java` on the host. Build, test and run through the Dockerfile and compose.
- Dockerfile stages: `build`, `test`, JRE runtime. `docker build` has no Docker daemon, so tests run in two steps (CI contract below).
- Runtime: non-root, `read_only` + tmpfs, exec-form `ENTRYPOINT`, `HEALTHCHECK` on `/healthz`, `mem_limit`, `stop_grace_period`, `server.shutdown=graceful`.
- Config from env only: `@ConfigurationProperties` + `@Validated`, fail fast. DB timeouts use the same `DB_*` names as `apps/api/src/env.ts`.
- JSON logs with the redaction of `apps/api/src/common/redacting-logger.ts` (plates, VINs, emails, IPs), unit-tested.

## CI contract (decided at 9.3; `apps.yml` + `infra/ci/service-test.sh`)

- One `services/spring/Dockerfile`. The last stage is the runtime and must not depend on `test`.
- `test` stage: `RUN` runs the daemon-free tests. Its `WORKDIR` holds `integration-test.sh`, which CI runs with `docker run … sh integration-test.sh` and the Docker socket mounted (Testcontainers starts sibling containers; the stage stays root so it can open the socket).
- Restore dependencies into **image layers**, not `RUN --mount=type=cache`, or that run downloads them again.
- Tests read `contracts/` and the migrations from named build contexts: `COPY --from=contracts`, `COPY --from=migrations` (locally: compose `additional_contexts`).
- Postgres image name comes from `CARSUA_POSTGRES_IMAGE` (default `carsua-postgres:ci`, built from `infra/postgres`), never a literal.

## Pins (no `latest`)

- Exact versions, recorded in PLAN.md "Version pins"; base images by tag **and** digest.
- No `+`, ranges, `latest.release` or `-SNAPSHOT`. Versions live in `gradle/libs.versions.toml`; what the Boot BOM manages takes no version.
- Committed Gradle wrapper with `distributionSha256Sum`, dependency locking on.
- A new dependency or image ⇒ `new-technology` skill.

## Stack and naming

- Web MVC + virtual threads (no WebFlux), `JdbcClient` with plain parameterized SQL (no JPA), Thymeleaf, htmx vendored (no CDN).
- Java only, Gradle Kotlin DSL.
- Root package `app.carsua`, one package per Spring Modulith module (`app.carsua.reports`, `app.carsua.console`); no `controller` / `service` / `repository` packages at the root. Cross-module use goes through a module's public API.
- Records for DTOs, constructor injection, suffixes `*Controller`, `*Service`, `*Repository`, `*Properties`.
- UI and PDF texts in ua / ru / en from `MessageSource`, `-` not an em dash.

## Tests

- `src/test/java` mirrors the main packages; resources in `src/test/resources`.
- JUnit Jupiter (6.x, from the Boot BOM). `*Test` = no Docker, no network, run in the `test` stage's `RUN`; `*IT` = Testcontainers, run by `integration-test.sh`.
- Testcontainers 2.x artifact names: `testcontainers-junit-jupiter`, `testcontainers-postgresql`.
- Synthetic data only, never a real plate or VIN from the registry; never call production.
- An `ApplicationModules.verify()` test guards the module boundaries.

## Docs for agents

Spring ships no skills, MCP server or `llms.txt` (checked 2026-12-28): use `docs.spring.io` for the pinned version. Gradle has `https://docs.gradle.org/llms.txt`.
