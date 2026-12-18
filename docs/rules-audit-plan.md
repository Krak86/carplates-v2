# Rules / skills compliance audit (2026-12-18)

Audit of the code against `.claude/rules/*.md`, the vendored library skills (`docs/vendored-skills.md`) and CLAUDE.md, done after they
were added on 2026-12-17/18. Only gaps are listed. Work top to bottom; each item ends by tightening the rule or adding a lint guard so the
gap cannot reopen. Tick boxes as you go (`grep -n "\[ \]" docs/rules-audit-plan.md`).

**Critical (security / data loss / prod down): none found.**

**Status (2026-12-18): P1, P2 and P3 are all done (items 1-11). P1/P2 are committed (`e852dd64`, `2d349389`); P3 awaits review. The summary moved to `docs/plan-done.md`; the open boxes below are manual owner checks (also listed in `PLAN.md`).** The open P1 boxes are browser
checks (item 1 memory, item 3 `preview:prod`): leave them for the owner. Item 4 also converted `cloud-recognize.service.ts` to `fetchJson`
(the cloud part of 6b). Test gotcha: under the web project use `rejects.toMatchObject({ message })`, not `rejects.toThrow('msg')`
(the jsdom realm made `toThrow` read an empty message from the repo root).

**P2 handoff (2026-12-18):** P2 (5-8) is done and verified (format, lint, lint:types, type-check, `pnpm test` 4352, api int 81, lint:sh) but
**committed** in `2d349389` (P1 in `e852dd64` / `afaa5553`). Open P2 boxes are manual owner checks
(item 6 smoke of fx / stocks / alarms / market / losses / admin usage+logs / a plate photo; the item 5 `PLAN.md` After-deploy log check).
Things to know before P3:

- `fetchJson` now has `allowInternal`, `acceptStatus`, and `FetchJsonError` carries `status` (every answered failure) and `headers` (status
  errors). Tests that assert the fetch URL must wrap it in `String(...)` (`fetchJson` passes a `URL`).
- Item 8 left three justified `react-hooks/set-state-in-effect` disables (ArCameraDialog, CameraCaptureDialog, the route-sync effect in
  use-plate-recognition); `react-hooks/purity` is still `warn` (0 hits now, can become `error`), `incompatible-library` warns once in StatsTable.
- Migration 0121 is applied to the local DB (real data, 24.7M registrations, untouched). The next free migration number is 0122.
- The `docs-after-feature` skill has not been run for P2 (nothing user-visible); run it after the P3 tier, then move the summary to
  `docs/plan-done.md` and delete the `PLAN.md` pointer when everything is ticked.
- Tooling: the permission mode blocks `git show`, `git stash`, `git log -p` and reads of `.env*`/`.envFiles`; use `git status --short` / `git log --oneline`
  and `docker exec carplates-v2-postgres-1 psql -U carplates -d carplates` (user/db from `infra/docker-compose.yml`). No Python: Node one-offs only.

**P3 handoff (2026-12-18):** P3 (9-11) is done and verified (format, lint 0 errors, lint:types, type-check, `pnpm test` 4352, api int 81) and
sits uncommitted until the owner reviews it (the owner commits; check `git status --short`). The `docs-after-feature` skill ran (release notes v2.2008,
plan-done entry, PLAN.md reduced to the owner checks). Nothing in P1-P3 is left for code. Things to know:

- `vi.mock(import('./x.js'), factory)` is now enforced in test files (`eslint.config.mjs`). A partial fake that does not match the real module
  types ends in `as never`. `no-restricted-syntax` replaces (not merges) per file: any new block that sets it must spread `forwardRefBan`.
- Optional follow-ups found while doing P3, **not in the plan, not started** (ask the owner before doing them):
  1. 15 `interface` declarations remain outside the web stores (`apps/api`: `market/market-provider.ts` x2, `race/race.bus.ts`, `race/race.store.ts`;
     `scripts/src`: `backfill.ts`, `cncap.ts` x2, `euroncap.ts`, `iihs.ts`, `ingest.ts` x2, `jncap.ts`, `kncap.ts` x2). CLAUDE.md says `type` over `interface`;
     check that none is `implements`-ed or merged before converting, then add an `@typescript-eslint/consistent-type-definitions` guard
     (`'type'`, with the `Window`/`ImportMeta` `.d.ts` and `declare global` files excepted).
  2. `react-hooks/purity` is `warn` with 0 hits: set it to `error`.
- Open boxes in this file are manual owner checks only (items 1, 3, 6) plus the `PLAN.md` After-deploy log check: leave them unticked.
- Tooling notes from P2 still apply (blocked `git show`/`stash`/`log -p` and `.env*` reads; no Python; local Postgres has real data).

**Already compliant (no work):** GraphQL hardening (prod introspection off, depth/alias/cost limits, masked errors); MCP tools (titles,
`readOnlyHint`, bounded limits, size cap, `isError`); `AppThrottlerGuard` everywhere; explicit `@Inject` on all DI constructors; env only
in `env.ts`; `@Res()` only in SPA/OG/binary routes; BullMQ `attempts`/`removeOnComplete`; no Redis `KEYS` in request paths;
`enableShutdownHooks`; Dockerfiles (digest pins, non-root, multi-stage, healthchecks); prod compose (limits, `read_only`, `cap_drop`, log
rotation); migrations (`timestamptz`, named FKs, no `CONCURRENTLY`); every `<iframe>` sandboxed; admin-ng matches `admin-ng-angular.md`;
no Jest APIs; manual memo hooks minimal.

## P1 - Bugs (users can hit them today)

### 1. OPUS-MT translation pipelines are never disposed (memory leak)

`apps/web/src/lib/local-translate.ts` `translateWithOpus` builds a `pipeline('translation', …)` per language pair on every call and never
calls `dispose()` (`web-react.md` transformers-js rule). ONNX/WASM memory grows with each translation.
`hero-depth.worker.ts` keeps one pipeline per worker: fine.

- [x] Wrap each pair's use in `try { … } finally { await translator.dispose() }`.
- [ ] Check: `pnpm dev`, translate twice in the OPUS dialog, DevTools Memory stays flat.

### 2. Telegram first-login race → 500

`apps/api/src/auth/auth.service.ts` (Telegram upsert, ~L280-305) selects the identity, then inserts `users` + `auth_identities` with no
lock. Two concurrent first logins (double tap) hit the PK `(provider, subject)` → 23505 → 500 (`db-sql.md`: atomic in SQL, 23505 ≠ 500).

- [x] First statement in the transaction: `pg_advisory_xact_lock(hashtext('tg:' || subject))` (pattern: `shares.repository.ts` `insertUnderCap`).
- [x] Int test: two parallel first logins for one subject → both succeed, one `users` row.
- [x] Look for the same select-then-insert shape in the Google/email upserts (they use `onConflictDoUpdate`, likely fine: confirm).

### 3. Open tabs break after every deploy: no `vite:preloadError` handler

A tab opened before a deploy requests a lazy chunk the deploy deleted → the route fails to load. `web-react.md` itself says apps/web has
no handler.

- [x] In `apps/web/src/main.tsx` (after the `@/lib/zod-config` import): on `vite:preloadError`, `preventDefault()` and `location.reload()`
      once, guarded by a `sessionStorage` timestamp so it cannot loop.
- [x] Unit test for the guard (reload once, not twice within the window).
- [ ] Check: `pnpm preview:prod`, open a lazy route, rebuild, navigate → exactly one reload.
- [x] Update the sentence in `web-react.md` ("apps/web has no such handler today").

### 4. Unvalidated upstream JSON in cloud plate recognition

`apps/api/src/recognize/cloud-recognize.service.ts` `(await res.json()) as PlateReaderResponse`: an upstream shape change becomes a
runtime crash instead of a clean 502 (`api-nest.md`: never bare `fetch` + `as`).

- [x] Zod schema for the Plate Recognizer response (reuse `plateReaderResponseSchema` from `local-recognize.service.ts` if it matches).
- [x] Done for real as part of item 6; do this one first because it is the only `as` cast.

## P2 - Warnings (rule violations with latent risk)

### 5. Blue/green deploy can promote a colour that cannot reach the DB

`/healthz` (`apps/api/src/health/health.controller.ts`) returns 200 with `db: 'down'`. Right for Docker liveness and for Caddy
`health_uri` (`infra/Caddyfile`, keeps the SPA up when Postgres blips), but `infra/vps/deploy-api.sh` `wait_healthy "api-$NEW"` then stops
the old colour even when the new image has a broken DB config (`nestjs-production`: readiness ≠ liveness).

- [x] Before the old colour stops, require `"db":"up"` from the new container: done as a third check (`healthz db`) in the existing smoke
      heredoc of `deploy-api.sh` (same `docker compose exec` into the new colour, failure keeps the old colour and exits 1), instead of a
      second exec.
- [x] `pnpm lint:sh` (29 files OK).
- [x] Follow the `deploy-change` skill; "After deploy" check added to `PLAN.md` (watch the next deploy log).

### 6. `fetchJson` rule mostly unadopted: ~16 upstream calls have no body cap

Only `turnstile`, `photos`, `safety`, `vin` use `apps/api/src/common/fetch-json.ts`. The rest use bare `fetch`: Zod-parsed, but no byte
cap (a misbehaving upstream can OOM the API) and no SSRF guard. Internal http targets (ALPR, Loki) are why callers avoided it:
`fetchJson` requires public https.

Sub-tasks (one commit each is fine):

- [x] **6a. Extend `fetchJson`**: `allowInternal?: boolean` in `FetchJsonOptions`, skipping only `assertSafeTarget` (for env-configured
      `ALPR_LOCAL_URL`, Loki). Tests in `fetch-json.test.ts`. Status mapping stays with callers:
      `catch (e) { if (e instanceof FetchJsonError && e.status === 429) … }`.
- [x] **6b. ALPR callers (internal)**: `recognize/local-recognize.service.ts` (2 calls), `recognize/vin-recognize.service.ts`,
      `recognize/model-guess.service.ts`; (`recognize/cloud-recognize.service.ts` is already on `fetchJson`, done with item 4: keeps its 401/403/429 mapping).
      Multipart POST goes through `init`.
- [x] **6c. Public data feeds**: `alarm/ukrainealarm.source.ts`, `fx/fx.service.ts`, `losses/losses.service.ts`, `nhtsa/nhtsa.service.ts`,
      `ria/ria.service.ts`, `stocks/stocks.service.ts` (chart + search; the RSS `.text()` call stays bare).
- [x] **6d. Market + admin**: `market/carapis.provider.ts` (`get()` returns `unknown` today: pass a schema per call or `z.unknown()` plus the
      existing mappers; keep `MarketUpstreamError` kinds), `usage/cloudflare.service.ts`, `usage/posthog.service.ts`, `logs/logs.service.ts`
      (Loki, internal).
- [x] **6e. Rule text** in `api-nest.md`: "JSON from any upstream, internal included (`allowInternal`)"; non-JSON stays bare (`stocks`
      RSS, `shares/anonymize` binary, `mail` POST, `shares/r2-object-store`, `auth/google-id-token` injectable fetch).
- [ ] Check: `pnpm test` is green (done: 4352 unit + 81 api int tests; fetch mocks adjusted, new tests for the alarm 429, RIA 204, CarAPIS kinds and the
      `fetchJson` options). Still manual, for the owner: smoke fx, stocks, alarms, market, losses, admin usage/logs, a plate photo.
      Helper additions beyond the plan: `FetchJsonError` now carries `status` for every answered failure and `headers` on `kind: 'status'`,
      and `acceptStatus` parses the body of listed non-2xx statuses (NHTSA 400 = no match).

### 7. Unindexed foreign-key columns

Seq scans on user delete (CASCADE) and on every `ai_chunks` re-index (SET NULL) (`postgres-best-practices`: index FK columns).

- [x] New `packages/db/migrations/0121_fk_indexes.sql` (check the next free number) with three plain `CREATE INDEX`:
      `app.email_challenges (user_id)`, `app.digest_sends (user_id)` (2nd column of its PK), `app.search_misses (nearest_chunk_id)`.
      Small `app.*` tables: safe inside the migration transaction.
- [x] `pnpm db:migrate` locally, `\d app.email_challenges` shows the index.

### 8. React hook rules are "enforced by hand": turn them on in lint

`react-hooks/set-state-in-effect` and `react-hooks/refs` are off in `eslint.config.mjs`; running ESLint with them on finds only 7 + 2
hits, plus 1 `purity` warning. Fix, then enforce.

- [x] `components/Layout.tsx` (`if (drawerOpen) setHasOpened(true)` in an effect → adjust state during render).
- [x] `components/LazySection.tsx` (no-IntersectionObserver case derived during render).
- [x] `components/ArCameraDialog.tsx`, `components/CameraCaptureDialog.tsx`, `components/use-camera-zoom.ts` (zoom derived + new test; the two dialogs keep a one-line disable: camera: may be genuine
      external sync → keep with a one-line disable + reason).
- [x] `components/BackgroundPhotos.tsx` (`visible` derived from `activeCss === renderedCss`).
- [x] `components/use-plate-recognition.ts` (set-state-in-effect + refs), `components/use-ar-plate-reader.ts` (refs): refs now written in an effect; the route-sync effect in use-plate-recognition keeps a justified disable (revokes the object URL and resets the mutation in the same step).
- [x] `components/vin/VinEuBaseline.tsx`: `Date.now()` in render (`purity`) → pass "now" in or compute in an effect/handler.
- [x] Set both rules to `error` in `eslint.config.mjs`; drop "both lint rules are off - enforce by hand" from `web-react.md`.
- [x] Reproduce the list first:
      `npx eslint apps/web/src --rule '{"react-hooks/set-state-in-effect":"warn","react-hooks/refs":"warn"}'`.

## P3 - Suggestions (consistency / hygiene)

### 9. `vi.mock('…')` string paths → `vi.mock(import('…'))` (CLAUDE.md)

73 string-path calls (7 in `apps/api`, 66 in `apps/web`; 2 import-form calls already existed in `local-translate.test.ts`), none in `packages` / `scripts`. Codemod done; guard in `eslint.config.mjs` (test files; `no-restricted-syntax` replaces per file, so the `forwardRef` ban is shared via `forwardRefBan`); the ~24 factories whose fake did not match the real module types now end in `as never` (the repo's existing pattern for partial fakes).

- [x] **9a.** Node/`tsx` one-off codemod (no Python): `vi.mock('X'` / `vi.doMock('X'` → `vi.mock(import('X')`, relative and package
      specifiers. Run per package so failures stay small.
- [x] **9b.** `pnpm type-check`: the import form types the factory's keys; fix factories that return keys the module lacks.
- [x] **9c.** `pnpm test` per package (`apps/api`, `apps/web`, `scripts`, `packages/*`).
- [x] **9d.** Guard: `no-restricted-syntax` for test files in `eslint.config.mjs` (`vi.mock` / `vi.doMock` whose first argument is a string
      literal).

### 10. `interface` → `type` (CLAUDE.md)

- [x] `apps/web/src/store/background-store.ts` (`HeroOverride`, `BackgroundStore extends …` → intersection),
      `apps/web/src/store/ui-store.ts` (`UiState`). `Window` / `ImportMeta` augmentations stay `interface` (declaration merging).

### 11. Lint noise and docs drift

- [x] Remove the unused disable directives (only the `InfoPopover` L168 directive and the `click-events-have-key-events` half of the `Modal` one were unused; the other two are still needed) in `apps/web/src/components/InfoPopover.tsx` and `components/ui/Modal.tsx`, and the
      duplicate `@carplates/shared` import in `components/semantic/helpers.ts`.
- [x] `docs/vendored-skills.md`: "No Angular app exists yet" is stale (admin-ng exists).
- [x] Add to `PLAN.md` backlog (not now): MCP `outputSchema` + `structuredContent` on the stats tools (`mcp-builder`); the ~280
      `explicit-function-return-type` + 35 import-order warnings in apps/web; keyset pagination for `news` / `auctions` if they grow.

## Verification (after each tier)

`pnpm format`, `pnpm lint`, `pnpm lint:types`, `pnpm type-check`, `pnpm test`, the api int suite (`*.int.test.ts`, local Postgres),
`pnpm lint:sh` when a `.sh` changed. Then the `docs-after-feature` skill and a commit message. Tick the boxes here; when everything is
done, move the summary to `docs/plan-done.md` and delete the `PLAN.md` pointer.
