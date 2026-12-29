---
paths:
  - 'services/dotnet/**'
  - 'apps/api-dotnet/**'
  - 'infra/vps/deploy-dotnet.sh'
  - 'infra/ci/service-test.sh'
---

# .NET 10 (`services/dotnet`, image `carsua-partners`)

Plan: `docs/stack-expansion-plan.md` "Phases 9-12" (read "Rules for all of Phases 9-12" and your step's box first). `apps/api-dotnet` is the optional Phase 12 port: `docs/alt-backends-plan.md` "Shared rules every port copies" applies there too.

Skills: `dotnet-webapi`, `blazor-author-component`, `blazor-collect-user-input`, `blazor-fetch-and-send-data`; Microsoft docs through the `microsoft-learn` MCP. **These rules win over the vendored skills.**

## Boundaries

- Optional and safe to break: `apps/web` and `apps/api` never depend on it; every call from Nest goes through a flag with an inline fallback.
- **No plate, VIN or region logic**: Nest sends finished data. Phase 12 is the only exception, tested against `contracts/vectors/`.
- **TypeScript owns the contract**: `contracts/schemas/*.json` comes from `pnpm export:contracts`. Read it in tests, never hand-edit it.
- **Nest + `packages/db/migrations` own the schema**: no EF Core, no EF migrations, no seeding. A Phase 12 port uses plain SQL through Npgsql + Dapper.
- **The valuation was dropped (2026-12-29, plan 11.2):** the skeleton was removed at 11.2a.
- `Carsua.Partners`: **no database access at all**, it calls Nest. The database code and `Carsua.Shared` were removed (2026-12-29, plan 11.11a).

## Docker only

- No .NET SDK on the dev machine: never run `dotnet` on the host, and do not install one (`setup-local-sdk` and the NuGet MCP are not used). Build, test and run through the Dockerfiles and compose.
- Dockerfile stages: `build` (SDK), `test`, chiseled `aspnet` runtime (`-chiseled-extra`: ua / ru / en need ICU). `docker build` has no Docker daemon, so tests run in two steps (CI contract below).
- Runtime: non-root, `read_only` + tmpfs, exec-form `ENTRYPOINT`, `HEALTHCHECK` (chiseled has no shell or curl: the app probes itself), `mem_limit`, `stop_grace_period`, `HostOptions.ShutdownTimeout`.
- Config from env only: options + `ValidateOnStart`, fail fast. A port with a database uses the same `DB_*` timeout names as `apps/api/src/env.ts`.
- JSON console logs with the redaction of `apps/api/src/common/redacting-logger.ts` (plates, VINs, emails, IPs), unit-tested.

## CI contract (decided at 9.3; `apps.yml` + `infra/ci/service-test.sh`)

- One file per image, `services/dotnet/partners.Dockerfile` (context = `services/dotnet`). The last stage is the runtime and must not depend on `test`.
- `test` stage: `RUN` runs the daemon-free tests (`dotnet test --filter-not-trait Category=Integration` once an integration test exists). The portal has none, so no `integration-test.sh`: `service-test.sh` skips that step. Testcontainers tests would bring the script back into the stage’s `WORKDIR` (CI runs it with the Docker socket mounted; the stage stays root for that).
- Restore dependencies into **image layers**, not `RUN --mount=type=cache`, or that run downloads them again.
- Tests read `contracts/` and the shared fixtures from named build contexts: `COPY --from=contracts`, `COPY --from=fixtures` (`packages/shared/src/__fixtures__`; locally: compose `additional_contexts`). `LogRedactor` is checked against `log-lines.txt`, so a change to `log-redact.ts` changes it too.
- Testcontainers tests take the Postgres image name from `CARSUA_POSTGRES_IMAGE` (default `carsua-postgres:ci`, built from `infra/postgres`), never a literal.

## Pins (no `latest`)

- Exact versions, recorded in PLAN.md "Version pins"; base images by tag **and** digest.
- SDK in `global.json`; packages in `Directory.Packages.props` (central management), no floating or range versions; `packages.lock.json` committed, restore with `--locked-mode`.
- A new package or image ⇒ `new-technology` skill.

## Layout and naming

- One solution in `services/dotnet`: `src/Carsua.Partners` + `tests/Carsua.Partners.Tests`. No shared library until a second service needs one.
- File-scoped namespaces matching folders, one public type per file, nullable reference types on, warnings as errors.
- `PascalCase` types and members, `_camelCase` private fields, `I*` interfaces, `Async` suffix on async methods, `CancellationToken` passed through.
- UI strings in ua / ru / en from resources, `-` not an em dash; web color tokens.

## Tests

- `tests/<Project>.Tests`, one per source project, mirroring its folders.
- xUnit v3 on Microsoft.Testing.Platform (`global.json` `test.runner`), bUnit for components. Testcontainers tests carry `[Trait("Category", "Integration")]`: the `test` stage’s `RUN` filters them out, `integration-test.sh` runs only them (`--filter-trait`).
- For Testcontainers use `Testcontainers.PostgreSql` with `IAsyncLifetime`; not `Testcontainers.XunitV3` (built against xUnit 3.2, we are on 4.x).
- Synthetic data only, never a real plate or VIN from the registry; never call production.

## Overrides of the vendored skills

- No project `AGENTS.md` for the interactivity mode: the portal is **static SSR**, interactive server only on the component that needs it.
- No `DbContext` or database service in `Carsua.Partners`: typed `HttpClient` to Nest, forwarding the session cookie.
- `dotnet-webapi`: Minimal APIs only, the service layer needs an interface only where a test swaps it, and a Phase 12 port returns the Nest error body (`contracts/schemas/api-error.json`), not Problem Details. Its `dotnet build` step means the Docker build.
- `blazor-author-component`: ignore "no accessibility features not requested"; labels, keyboard use and ARIA follow the same bar as `apps/web`.
- Skills the upstream text points to and we did not vendor (`support-prerendering`, `use-js-interop`, `create-blazor-project`, EF Core): use Microsoft Learn instead.
