# CLAUDE_RULES.md

Lint and Prettier already cover formatting and common React/Drizzle/TanStack rules. Below: what they do **not** catch.

## Environment

**No Python on this machine** — for bulk edits use Edit (`replace_all`) or a Node/`tsx` one-off, never `python`; don't announce it.
**VPS: no passwords anywhere** (SSH key-only, `deploy` has no sudo password): never suggest `sudo …`. For root on the host give
`docker run --rm -it --privileged --pid=host alpine nsenter -t 1 -m -u -n -i bash` (docs/deploy.md first-time setup 7) and run the commands inside it without `sudo`.
pnpm here forwards a literal `--`: run `pnpm ingest:mot --dir …`, not `pnpm ingest:mot -- --dir …`.

## Code standards

- **`apps/api` runs on `tsx watch` (esbuild): no `design:paramtypes`**, Nest silently injects `undefined`. Every constructor-injected
  dependency (controllers and services) needs an explicit `@Inject(Token)`:
  `constructor(@Inject(FooService) private readonly foo: FooService) {}`. `consistent-type-imports` is off in `apps/api` for this.
- **Rate limiting: use `AppThrottlerGuard` (`common/app-throttler.guard.ts`), never `ThrottlerGuard`.** Nest 12 is ESM-only; under `tsx` a CJS add-on gets a second `@nestjs/core`, so its `Reflector` paramtype is the wrong class, and its `ThrottlerException` is not our `HttpException` (a 500, not 429: the guard overrides `throwThrottlingException`). After any Nest bump, boot `pnpm dev` (tsx), not only the built app, and flood a throttled route (e.g. POST `/api/csp-report` x65) to see a 429.
- Statics → `feature/helpers.ts` + `feature/types.ts`; side effects / data fetching → a `use-[feature]-actions.ts` hook.
- **A literal union + its runtime list: derive one**, `as const` array + `type X = (typeof XS)[number]`. **`DEFAULT_*` stay explicit,
  never `LIST[0]`** (order is presentation, the default is semantics).
- **Workflow `run:` blocks: inline only for ~15 lines of plain glue.** Longer, branching, heredoc-heavy or reused shell goes to `infra/ci/<name>.sh`
  (`bash infra/ci/<name>.sh`, secrets/inputs via the step's `env:`, never `${{ }}` inside the script); `ci.yml` shellchecks `infra/ci` + `infra/vps`.
- URLs / env vars live in one module (`apps/web/src/lib/api.ts`, `apps/api/src/env.ts`). Remove unused code.
- Zod for **all** cross-boundary data (API responses, env, CSV rows, route params); `?.` / `??` for anything that crossed one.
  Upstream HTTP JSON in `apps/api` goes through `common/fetch-json.ts` `fetchJson` (timeout, byte cap, Zod), never a bare `fetch` + `as`.
- **DB isolation: Postgres default Read Committed everywhere, no per-transaction override** (audited 2026-12-16, no race needed more).
  Read-then-write is made atomic in SQL instead: `INSERT … ON CONFLICT`, conditional `UPDATE … WHERE … RETURNING` (one-time codes), `x = x + 1`,
  or `pg_advisory_xact_lock` for check-then-insert caps (`shares.repository.ts` `insertUnderCap`). Not Repeatable Read / Serializable: they need
  `40001` retries on every transaction. A unique-constraint race surfaces as `23505`: map it to a 409, not a 500.
- **Third-party `<iframe>`: always `sandbox={EMBED_SANDBOX}` + `referrerPolicy`** (`lib/iframe-sandbox.ts`); `target="_blank"` links need `rel` (lint-enforced, use `ExternalLink`).
- `!!value` for a positive check; props type is `Props`; `type` over `interface`.
- **SQL foreign keys in new migrations: table-level, named** — `CONSTRAINT fk_<table>_<col> FOREIGN KEY (col) REFERENCES schema.parent (id)
ON DELETE …` after the columns, not inline `col … REFERENCES`. Never edit applied migrations to convert old inline FKs.

## Performance (React Compiler)

- **Derive during render** when computable from props/state — no `useState` + `useEffect` pair.
- Effects are for external systems (localStorage, DOM, SDKs) only. **No synchronous `setState` in an effect body** and **no ref
  reads/writes during render** (both lint rules are off — enforce by hand). A `setTimeout` effect returns `clearTimeout`.
- Write values/functions plain (the compiler memoizes). Keep `useMemo`/`useCallback` only for narrower deps, imperative consumers
  or compiler-skipped components — and then with complete deps (`preserve-manual-memoization` is an error).
