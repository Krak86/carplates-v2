# TESTING_PLAN.md - UI, integration and e2e tests

Researched 2026-11-04. **Steps 1-6 are built (2026-11-29 .. 2026-12-01), step 7 optional extras are open.** Each step below is one session: start it with
_"do TESTING_PLAN.md step N"_ and tick its box when done.

## Context

Snapshot of 2026-11-04 (before steps 1-6); the current state is in each step's "Done" note and in `docs/features-reference.md` "Testing".

- ~300 Vitest files then: web 117 (jsdom + Testing Library), api 70, shared 60, scripts 53, db 0.
- Two api tests boot a real Nest/Fastify app (`apps/api/src/spa/spa.controller.test.ts`, `shares/shares.controller.test.ts`) but stub the DB.
- **No browser tests and no tests against a real Postgres.**
- `.github/workflows/ci.yml` (type-check, lint, test, audit) gates every deploy: `deploy.yml` calls it once through `workflow_call`, before any image is built.
- `infra/vps/deploy-api.sh` only waits for the Docker `healthz` before the blue/green switch.
- GitHub runners cannot reach prod (Cloudflare Bot Fight Mode returns 403), so no post-deploy e2e against prod.
- The last browser check was manual (`docs/deploy.md`, "Browser smoke test", 2026-10-28).

**Gaps these tests close** (jsdom cannot see them): CSP + Zod `jitless` (`@/lib/zod-config`, `vendor-zod` chunks), lazy i18n chunks,
`LazySection`, the service worker and offline cache, SPA `<meta>` injection. On the DB side: plate keys, `ON CONFLICT` ingest,
migrations, nullable-plate rows keyed on VIN.

## 2026 practice (summary)

- Testing trophy: most value from integration tests on real boundaries, a thin e2e layer for critical journeys, unit tests for pure logic.
- Playwright is the e2e default (retries + single worker in CI, traces, `toHaveScreenshot`, `@axe-core/playwright`).
- Vitest Browser Mode (stable since Vitest 4, Playwright provider) for components that jsdom fakes badly. Keep jsdom for the bulk.
- Real Postgres (Testcontainers or a CI `services: postgres`) beats mocks. Image is cached after the first pull.
- Later: a few visual snapshots, synthetic prod monitoring, AI-assisted authoring via Playwright MCP / codegen.

**Why Playwright, not Cypress (decided 2026-11-30; do not run both).** Our specs need first-class offline/service-worker control (PWA spec 8),
console/CSP event listeners (spec 1), a mobile device project, plain HTTP assertions for server-rendered meta (spec 4, `request` fixture),
and free parallelism in CI. Playwright also carries the rest of the plan with one dependency: `@axe-core/playwright`, `toHaveScreenshot`,
traces, and the Vitest Browser Mode provider. Cypress would add a second runner, config, CI install and component-test path for no coverage gain.
Revisit only if a concrete Cypress-only need appears.

**Is integration worth it?** Yes, for the DB layer (cheap, no browser, catches what mocks hide). E2E: main features only, about 10 specs.

Sources: [Vitest Browser Mode vs Playwright](https://epicweb.dev/vitest-browser-mode-vs-playwright), [Vitest vs Playwright](https://www.browserstack.com/guide/vitest-vs-playwright), [Vitest Browser Mode guide](https://www.frugaltesting.com/blog/vitest-browser-mode-testing-real-browsers), [Testcontainers + Postgres + Node](https://qaskills.sh/blog/testcontainers-postgresql-node-complete-guide), [Node.js Testcontainers](https://flaviocopes.com/nodejs-testcontainers/)

## Rules for every step

- **Never touch a real-data DB.** Use a dedicated DB `carplates_test`. Setup aborts unless the DB name is `carplates_test` or
  `SELECT count(*) FROM registry.registrations` is below 100k (CLAUDE.md "Never erase a real-data DB").
- Synthetic seed only (`scripts` `seed`). Plate inputs go through `normalizePlate` from `@carplates/shared`, never re-implemented.
- Pin exact tool versions (PLAN.md "Version pins"), no `latest`. Run `pnpm format` first.
- No Python on this machine; pnpm forwards a literal `--`.
- Leave external integrations unconfigured (empty env = "not configured" in `env.ts`); stub the rest with `page.route()`.

## Steps

- [x] **1. Test DB plumbing**
  - Goal: a Vitest project that runs against real Postgres, kept out of the default `pnpm test` so local runs need no Docker.
  - New: `apps/api/vitest.int.config.ts` (include `src/**/*.int.test.ts`), `apps/api/src/test/int-setup.ts` (connect `DATABASE_URL`,
    run `packages/db` migrate, load the synthetic seed, real-data guard from the Rules above).
  - Edit: root `vitest.config.ts` (exclude `*.int.test.ts`), root + `apps/api` `package.json` (`test:int`).
  - Local DB: `pnpm db:up` (`infra/docker-compose.yml`), create `carplates_test`.
  - Done when: `pnpm db:up && pnpm test:int` runs an empty/placeholder suite green, `pnpm test` is unchanged, the guard aborts on a big DB.

- [x] **2. DB integration specs**
  - Goal: real-SQL coverage of the core lookups.
  - Pattern: `Test.createTestingModule` + Fastify `inject`, as in `spa.controller.test.ts`, but with the real DB module and explicit `@Inject(...)` tokens.
  - Cases: plate search (normalized key, Cyrillic/Latin input), VIN search, nullable-plate rows keyed on `vin`
    (`plate.service.ts`, `vin.service.ts`), one ingest `ON CONFLICT DO NOTHING` round trip, migrations apply idempotently, one stats rollup.
  - Done when: `pnpm test:int` green; breaking a migration or the plate key makes it fail.
  - Done (13 tests, ~9 s): helper `apps/api/src/test/int-app.ts` (`createIntApp([modules])`, `openTestDb()`, `assertTestDatabaseEnv()`),
    specs `plate/plate.int.test.ts`, `vin/vin.int.test.ts`, `test/registry.int.test.ts` (migrations idempotent, ON CONFLICT round trip,
    plateless rows keyed on vin, `stats_summary` rollup). Specs use unique source id `int-test` / VIN `ZZZVN000000000042` and clean up.
    Gotchas: editing an already-applied migration does not fail the suite (applied by name), only a new broken file does; VINs in specs must
    be valid (no I/O/Q); NHTSA is stubbed via `vi.stubGlobal('fetch')`.

- [x] **3. CI `integration` job** (done 2026-11-29; first real run, deploy #15 of PR #298: `ci / integration` green in 1m 2s, and every `build-*` job waited for it)
  - Goal: DB integration blocks deploy.
  - Edit `.github/workflows/ci.yml`: new job `integration` (needs `check`), `services: postgres` with the same major as
    `infra/docker-compose.prod.yml`, env `DATABASE_URL` for `carplates_test`, run `pnpm test:int`. `deploy-*.yml` already reuse `ci.yml`.
  - Done when: a PR shows the job green, adds under about 2 min, and deploy workflows still wait for it.

- [x] **4. Playwright scaffold** (done 2026-12-01)
  - Goal: a runnable e2e project with zero specs beyond one trivial load.
  - New workspace package `e2e/` (`package.json`, `playwright.config.ts`, `tests/`, `fixtures/`), add to `pnpm-workspace.yaml`.
  - Config: `@playwright/test` pinned, Chromium + one mobile project (Pixel), `retries: 2` in CI, `trace: 'on-first-retry'`, HTML report.
    `webServer` = the prod build served by the api (`pnpm preview:prod`) on the test DB with the synthetic seed.
  - Root script `pnpm e2e`. Check `docs/commands-reference.md` for `preview:prod` env needs.
  - Done when: `pnpm build && pnpm e2e` passes one "home returns 200 and renders" spec locally.
  - Done: workspace `e2e/` (`@playwright/test` 1.65.2, projects `chromium` + `mobile` Pixel 7), `e2e/scripts/start-server.ts` (webServer: test-DB guard + migrate + seed via `int-setup.ts`, then the built api on 127.0.0.1:3217), spec `tests/home.spec.ts`. Gotchas: port 3100 is Loki; use `127.0.0.1` (api listens IPv4 only); the Node 24 type-stripping start script needs `.ts` import extensions; run `pnpm --filter @carplates/e2e install:browsers` once.

- [x] **5. Smoke specs 1-5** (done 2026-12-01)
  1. Home loads with no console errors and **no CSP violations** (guards jitless/zod chunks).
  2. Plate search renders the result card; lazy sections load.
  3. VIN search renders a result.
  4. Deep link `/<plate>`: server-rendered `<title>` and `og:` meta present (SPA catch-all).
  5. Language switch ua -> en -> ru loads the i18n chunks and changes visible text.
  - Done when: all green locally; removing `@/lib/zod-config` from the top of `main.tsx` makes spec 1 fail (revert after).
  - Done: specs in `e2e/tests/{home,search,deep-link,language}.spec.ts` (12 runs, chromium + mobile, ~13 s), shared `e2e/fixtures/{test,seed}.ts`. CSP: Caddy sets it, so the `problems` fixture rebuilds the enforced header from the Caddyfile `csp_site_*` rows (minus upgrade-insecure and report-uri) and injects it into document responses via `page.route`, and collects `securitypolicyviolation` events, console errors and page errors. Dropping the zod-config import fails spec 1 (`script-src blocked eval ... vendor-zod`). Gotchas: Playwright defaults to en-US, so the language spec pins `locale: uk-UA`; URLs show the Latin plate (`denormalizePlate`) while the title shows the normalized Cyrillic one; one `wanted` LazySection placeholder never mounts on a result page, so the lazy check asserts concrete section headers (`Show history`, `Show size`) instead of a zero placeholder count; the recalls section calls NHTSA from the api (not stubbed).

- [x] **6. Smoke specs 6-10 + e2e in CI** (done 2026-12-01) 6. Dark theme toggle persists after reload. 7. One static page per type (`/about`, `/stats`, `/showroom`) renders and is not `noindex`. 8. PWA: service worker registers; after one lookup, offline still shows the cached result (`lib/offline-cache.ts`). 9. `@axe-core/playwright` on home and the result page: no serious/critical issues. 10. 404 route.
  - CI: extend the `integration` job with `pnpm build`, `playwright install --with-deps chromium` (cached by version), `pnpm e2e`,
    upload the report/trace as an artifact on failure, skip e2e on docs-only changes (paths filter or `git diff`).
  - Starting point (after step 5): `ci.yml` `integration` job already has the postgres service and `TEST_DATABASE_URL`, and runs `pnpm install`, a `shared`+`db` build, then `pnpm test:int`. e2e also needs the full `pnpm build` (api + web dist). `playwright.config.ts` already switches on `CI` (retries 2, 1 worker, github + html reporters, no server reuse). Specs import `test` from `e2e/fixtures/test.ts` (Caddyfile CSP + `problems`). Consider stubbing or disabling the api NHTSA recalls call to avoid flakiness. `infra/ci/detect-changes.sh` may already cover the docs-only skip.
  - Skip: login, contact/Turnstile, ALPR upload, admin (third-party dependent, low return).
  - Done when: PR CI is green in about 4-6 min total and a deliberately failing spec uploads its trace.
  - Done: specs `e2e/tests/{theme,static-pages,offline,a11y,not-found}.spec.ts` (28 runs over chromium + mobile, ~26 s, green twice in a row). `@axe-core/playwright` 4.14.1 pinned; axe gates serious/critical on WCAG 2.0-2.2 A/AA minus `BASELINE_GAPS` (`target-size`, `label-content-name-mismatch`, existing gaps owned by `docs/accessibility-plan.md` step 9; drop an id when fixed). It found real contrast on the `WikiHeroImage` photo badges (`bg-black/60` + `text-white/80`, 4.42:1), fixed to `bg-black/70` + `text-white/90`. Offline spec: waits for the worker to control the page, looks up the seed plate, `unrouteAll` (the CSP fixture would fetch from the dead network), `setOffline`, reload, still shows CAMRY. Unknown routes are a 200 SPA shell with `noindex` (there is no hard 404 for pages). `start-server.ts` points `NHTSA_BASE_URL` / `NHTSA_SAFETY_RATINGS_BASE_URL` at `127.0.0.1:1`: this fixed the VIN spec timing out under parallel load. CI: `integration` job (timeout 15 min) gained `infra/ci/e2e-needed.sh` (skips only docs-only PRs; deploy runs always e2e), `pnpm build`, Playwright browser cache keyed by version (`actions/cache` v6.1.0), `playwright install --with-deps chromium`, `pnpm e2e`, and a `playwright-report` artifact on every run (report + traces, 7 days; always() so green runs keep the report). Observed on the real runner (deploy run #25, 2026-12-01): `check` 4m54 and `integration` 3m02 in parallel (first run 3m33 with the Chromium download; the second run logged `Cache hit for: playwright-Linux-1.65.1`, 293 MB restored), Playwright 28 passed in ~40 s, `playwright-report` artifact 210 KB uploaded. Still unobserved (tracked as an open box under the e2e item in `PLAN.md`): `e2e: false (docs-only change)` on a docs-only PR, and a failing spec's trace inside the artifact (by reasoning: `trace: 'on-first-retry'` + `retries: 2` writes it into `test-results/`, which the artifact path includes).

- [ ] **7. Optional extras + docs** (smoke + docs done 2026-12-01; the rest is optional)
  - [x] Pre-switch smoke in `infra/vps/deploy-api.sh`: one plate API and one SPA meta URL on the new colour before stopping the old one. Done: node heredoc via `docker compose exec` (no curl in the image, script is piped so no sibling file), data-independent (`AA0000AA`: API 200/404, SPA 200 + `og:title`). Unobserved until the next deploy.
  - [x] Property-based fuzz tests (2026-12-21): `fast-check` in `packages/shared` and `apps/api` (`*.fuzz.test.ts`: plate / VIN normalisation, SPA meta escaping, CSP report sink), pinned seed in CI, `FUZZ_RUNS=0` skips them. See `docs/features-reference.md` "Testing" and plan-done "Property-based fuzz tests". Optional next: a weekly random-seed run in `security.yml`; the same style for `apps/web` helpers and other Zod boundaries. The weekly run, an architecture check and mutation testing were added 2027-01-02, see `docs/testing-extras-plan.md`.
  - Vitest Browser Mode for a few components jsdom fakes badly (Timeline, share dialog, charts).
  - [ ] Streaming UI pattern (added 2026-12-09, built with AI chat B2): test the event reducer as a pure function, the SSE parser with frames split across chunk boundaries, and the drawer in Playwright with `page.route` fulfilling a chunked `text/event-stream` body (stream, tool row, stop, 429, disabled). No Gemini key in CI; the real-model check is the by-hand `pnpm ai:chat-eval` (`docs/ai-chat-plan.md` section 6b).
  - 2-3 visual snapshots of stable pages.
  - Synthetic prod monitoring (UptimeRobot keyword check or Checkly), since runner-side checks are blocked by Cloudflare.
  - [x] Docs (CLAUDE.md rules): "Testing" section in `docs/features-reference.md`, `docs/commands-reference.md`, write-up in `docs/plan-done.md`,
        one-line ✅ in `PLAN.md`.
