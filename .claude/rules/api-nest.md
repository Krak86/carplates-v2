---
paths:
  - 'apps/api/**'
---

# apps/api (NestJS)

- **`apps/api` runs on `tsx watch` (esbuild): no `design:paramtypes`**, Nest silently injects `undefined`. Every constructor-injected
  dependency (controllers and services) needs an explicit `@Inject(Token)`:
  `constructor(@Inject(FooService) private readonly foo: FooService) {}`. `consistent-type-imports` is off in `apps/api` for this.
- **Rate limiting: use `AppThrottlerGuard` (`common/app-throttler.guard.ts`), never `ThrottlerGuard`.** Nest 12 is ESM-only; under `tsx` a CJS add-on gets a second `@nestjs/core`, so its `Reflector` paramtype is the wrong class, and its `ThrottlerException` is not our `HttpException` (a 500, not 429: the guard overrides `throwThrottlingException`). After any Nest bump, boot `pnpm dev` (tsx), not only the built app, and flood a throttled route (e.g. POST `/api/csp-report` x65) to see a 429.
- Zod-validated inputs, no logic in controllers, never `@Res()` (except the SPA catch-all). Link previews come from the API, never Vite.
- JSON from **any** upstream goes through `common/fetch-json.ts` `fetchJson` (timeout, byte cap, Zod, SSRF guard), never a bare `fetch` + `as`.
  An env-configured internal target (ALPR sidecar, Loki) passes `allowInternal: true` (skips only the public-https check; never for a URL
  built from user input). The caller maps statuses itself: `catch (e) { if (e instanceof FetchJsonError && e.status === 429) … }`
  (`e.headers` for `Retry-After`; `acceptStatus: [400]` for an upstream that answers "no match" with a non-2xx body). Non-JSON stays a bare
  `fetch` with its own timeout/size handling: `stocks` RSS, `shares/anonymize` and `safety-video` binaries, `mail` POST,
  `shares/r2-object-store`, `auth/google-id-token` (injectable fetch).
- Env vars live in `src/env.ts` only.
- File uploads: limits come from `UPLOAD_LIMITS` (`@carplates/shared`) via `readUpload(req, range)`, no byte literals (`nestjs-new-endpoint` skill "File uploads").
- Imports carry `.js` (ESM), `@/` ones too (`@/common/cache.js`); new and edited files use `@/` for anything outside their own folder (`ts-imports.md`).
- A unique-constraint race surfaces as `23505`: map it to a 409, not a 500.
- A new `/api/*` route: use the `nestjs-new-endpoint` skill (throttle, cache headers, public API / MCP).
- **Fuzz tests** (`spa/meta.fuzz.test.ts`, `csp/csp.fuzz.test.ts`): when you change `spa/meta.ts` escaping or the `csp/` parsers, keep them green; they import `@carplates/shared/fuzz` from `dist/`, so rebuild shared first. New user-influenced HTML / parser code gets a `*.fuzz.test.ts` next to it (`docs/features-reference.md` "Testing").

## Library skills (vendored, `docs/vendored-skills.md`) - these rules win

- `nestjs`, `nestjs-feature`, `nestjs-testing`, `nestjs-production` for module/controller/service shape, status codes, tests, health, shutdown. Overrides: explicit `@Inject(Token)` (tsx); `AppThrottlerGuard`; `nestjs-zod` DTOs (`createZodDto`) instead of `@Body({ schema })`; env in `src/env.ts` (not `@nestjs/config`); Fastify adapter; Sentry (no NestJS Observe); Drizzle 0.45 used directly (no `@nestjs/drizzle`).
- `graphql-schema` / `graphql-operations` for the GraphQL module (Pothos code-first, Apollo Server 6; the `apollo-server` skill targets 4.x and is not vendored).
- `mcp-builder` when changing `apps/api/src/mcp` (TS SDK; ignore its Python material).
- Redis (ioredis, BullMQ, throttler store): no `KEYS` in request paths (`SCAN`), pipeline bulk commands, one shared client, BullMQ jobs need `attempts`/`backoff`, an idempotent handler and `removeOnComplete`/`removeOnFail` (else Redis memory grows).
