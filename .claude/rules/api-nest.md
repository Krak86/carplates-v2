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
- Upstream HTTP JSON goes through `common/fetch-json.ts` `fetchJson` (timeout, byte cap, Zod), never a bare `fetch` + `as`.
- Env vars live in `src/env.ts` only.
- Relative imports carry `.js` (ESM).
- A unique-constraint race surfaces as `23505`: map it to a 409, not a 500.
- A new `/api/*` route: use the `new-endpoint` skill (throttle, cache headers, public API / MCP).
