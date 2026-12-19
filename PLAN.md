- [ ] Hero photo 3D effects (built 2026-12-08, deployed 2026-12-09; details: docs/features-reference.md "Hero photo effects"): the chip works on the model / scanned photo hero (`WikiHeroImage`). Still open: the same chip on the user-photo hero (`PhotoThumbnail`, letterboxed `<img>`, needs a contain-mapping in `depth-session.ts`) and the auction hero (`UaAuctionHero`, needs `crossOrigin` on the lot slide after a Prozorro CORS check, plus the swipe transform). The CSS-only "light" mode was removed 2026-12-08 and the relief mesh smoothed (3x3 blurred depth, 240x144 grid, amplitude 0.055): owner to re-check the silhouette tearing on a real photo (e.g. BC6743PH) and tune amplitude / blur radius if still jagged. Also: owner phone check of the gyroscope and of battery use (the idle sway stops after 20 s), and confirm prod CSP shows no `worker-src` / `connect-src` report for `huggingface.co` after the first full-3D use.
- [x] ✅ (2026-12-09, details in docs/plan-done.md "i18n missing-key handler") Missing-key handler for the pack dictionaries (2026-11-20): `packs.test.ts` cannot see a pack key used through a shared / eager importer of an owner file (the prod trace found `stats.top.*` / `stats.weight.*` raw on the home page and `stats.spec.*` on `/read/extremes` this way). Add an i18next `missingKeyHandler` (`saveMissing: true`) that logs once per key in dev and adds a Sentry breadcrumb once per key in prod (skip keys of a pack that is still loading; `loadPacks` / `await i18nReady` must not trigger it). Read `i18n/` and the "Language dictionaries" section first; tests: Vitest, colocated.

# carplates-v2 — roadmap

Rebuild of `carsua.app`. The 2019 app was a GitHub-Pages SPA reading Azure Cosmos
DB; that DB is gone, so plate search is dead (VIN still worked — it calls NHTSA
directly). This version puts the registry data in Postgres and the external-API
calls behind our own API.

## Locked decisions

| Area      | Choice                                                                                              | Note                                                                                                                                                                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repo      | single pnpm monorepo                                                                                | `apps/{web,api}`, `packages/{shared,db}`, `scripts/`                                                                                                                                                                                               |
| Runtime   | Node 24 LTS · pnpm 12.3.4                                                                           | not Node 26 (LTS only Oct 2026)                                                                                                                                                                                                                    |
| Language  | TypeScript 6.0                                                                                      | **not 6.1+/7.x** — `typescript-eslint` peer caps at `<6.1`                                                                                                                                                                                         |
| DB        | `postgres:18.6`                                                                                     | full-history table + materialized `current_registration` view                                                                                                                                                                                      |
| ORM       | Drizzle 0.45.4 (pinned)                                                                             | **not 1.0.0-rc** — kit/zod satellites still on 0.4x. Revisit when npm `latest` is 1.x.                                                                                                                                                             |
| API       | NestJS 12 + Fastify + `nestjs-zod`                                                                  | `nestjs-zod` peers 10/11 only; allowed via `peerDependencyRules` (see Version pins).                                                                                                                                                               |
| Web       | Vite 8 · React 19 · React Router 8 (declarative) · TanStack Query · Zustand · Tailwind v4 · i18next |                                                                                                                                                                                                                                                    |
| Lint      | ESLint 10 flat config                                                                               | `eslint-plugin-react` dropped (calls removed `context.getFilename`); `react-hooks` covers the essentials                                                                                                                                           |
| Analytics | PostHog Cloud, EU, free tier                                                                        | anonymous events only                                                                                                                                                                                                                              |
| Errors    | Sentry Cloud, free Developer tier                                                                   | official dashboard                                                                                                                                                                                                                                 |
| i18n      | i18next, `localStorage` + `navigator.language`                                                      | ua/ru/en                                                                                                                                                                                                                                           |
| IaC       | none (no Terraform/OpenTofu), decided 2026-12-08                                                    | one VPS + Compose; rebuild = `infra/vps/bootstrap.sh` + deploy workflows + `docs/deploy.md` "First-time setup". Cloudflare drift: one-off cf-terraforming export as a snapshot (`docs/security-wiki.md` step 32). Revisit per "Later, conditional" |

## Version pins — why not `latest`

Everything is on `latest` **except** the five below. Each is held back for a
concrete reason with a revisit trigger — not caution for its own sake. Re-check
by re-reading this section before bumping. `.github/dependabot.yml` `ignore` mirrors these pins (plus `ioredis`/`bullmq` below and major-only `react`, `react-dom`, `zod`, `eslint`, `vite`, `vitest`): lift the ignore together with the pin.

| Package                   | `latest` (2026-09)                                                | We use                                         | Why held back                                                                                                                                                                                                                                                                                                                      | Revisit when                                                                                                                                                            |
| ------------------------- | ----------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **typescript**            | `7.0.2`                                                           | `~6.0.3` (pnpm catalog)                        | `typescript-eslint@8.76` peer-requires `typescript >=4.8.4 <6.1.0`. TS 7 (and even 6.1) breaks **all** type-aware linting (`no-floating-promises`, the parser itself). Moved 5.9 -> 6.0 on 2026-12-15 (Phase U1); one `catalog:` entry in `pnpm-workspace.yaml` for every package.                                                 | `typescript-eslint` declares TS 6.1 / 7 support (watch its peerDeps / release notes). Then bump the one catalog entry.                                                  |
| **drizzle-orm**           | `0.45.4` is the `latest` **tag**; `1.0.0-rc.4` is on the `rc` tag | `0.45.4` (exact)                               | We're on the actual latest **stable**. Not the RC: the maintainers haven't promoted v1 to `latest` (their own signal); `drizzle-kit` + `drizzle-zod` still target 0.4x; the v1 stream ran 23 betas + ≥5 RCs and still iterates. v1's headline features (RQB v2, RLS, generated columns) are irrelevant here.                       | npm `latest` points at `1.x` **and** `drizzle-kit` + `drizzle-zod` have stable v1 releases. Then follow `/docs/upgrade-v1`; our Drizzle surface is tiny.                |
| **jsdom** (`apps/web`)    | `30.1.3`                                                          | `~30.0.1`                                      | With vitest 5.0.5, jsdom 30.1.x breaks `expect(promise).rejects.toThrow('msg')` in the web project (`expected [Function] to throw error including '404' but got ''`, even for a plain `Promise.reject(new Error('404'))`; the error itself is fine). 30.0.1 passes the whole suite. Found 2026-10-15 bumping the Dependabot group. | A vitest or jsdom release fixes it — bump to `^30.1`, run `pnpm test`, check `queries.card.test.ts`. Dependabot keeps proposing 30.1.x; close or ignore until then.     |
| **node**                  | `26.8.2` (Current)                                                | `24.x` (`24.21.0` is the newest LTS "Krypton") | 26 only becomes LTS in Oct 2026; "entering LTS" ≠ ecosystem-ready — native deps and CI images take months. Conservative for an unattended VPS. Upgrading is a one-line `.nvmrc` / Dockerfile change.                                                                                                                               | 26 has been LTS for a few months and `node:26-alpine` is everywhere.                                                                                                    |
| **@tanstack/react-table** | `9.2.8`                                                           | `^8.21.3`                                      | v9 (added 2026-09, Phase 1.5 stats table) is a ground-up rewrite — feature-based internals, no top-level `useReactTable`/`getCoreRowModel`/`getSortedRowModel` (moved under `./legacy`). v8's headless sort/filter API is the one this codebase's usage is built against and is well-established.                                  | v9's docs/ecosystem (examples, Stack Overflow, this model's training data) catch up to the new API — re-verify against its actual docs before bumping, not from memory. |

**Not held back — clarifications so nobody "fixes" them:**

- **Nest 12** (Phase U2, 2026-12-15): `@nestjs/*` 12.6.3 and `@nestjs/swagger` 12.1.3, no longer held back. `nestjs-zod@5.6.0` still peers `@nestjs/common ^10 || ^11` and `@nestjs/swagger ^7 || ^8 || ^11`, so `pnpm-workspace.yaml` `peerDependencyRules.allowedVersions` lets Nest 12 through (the range is conservative, the API tests and OpenAPI doc pass). Nest 12 maps a plain `Error` with `statusCode` to 500: throw an `HttpException` (see `csp-parsers.ts`). Nest 12 is ESM-only: a CJS Nest add-on that `require`s `@nestjs/core` gets a second copy under `tsx` (`pnpm dev`), so its `Reflector` paramtype is the wrong class. `ThrottlerGuard` hit this, hence `common/app-throttler.guard.ts` (explicit `@Inject`); use `AppThrottlerGuard`, never `ThrottlerGuard` (it also throws our own `HttpException` 429: the add-on's `ThrottlerException` is a 500 under `tsx`). Built output under plain `node` is not affected, so only a `tsx` boot shows it. Drop the two `nestjs-zod>` rules once nestjs-zod lists `^12`.

- **CMS image** (added 2026-12-19, Phase 3 step 3.8): `carsua-cms` is built from `apps/cms/Dockerfile` (`node:24-slim` pinned by digest; Strapi and every `@strapi/*` exact `5.67.0`, own npm lockfile) and deployed by commit SHA like the other `carsua-*` images (`CMS_TAG`, seeded `unset`, never `latest`); nothing new to hold back.
- **Container images** are exact tags, never `latest` or a floating major: `postgres:18.7` + `postgresql-18-pgvector=0.8.7` (own image `infra/postgres`, bump the base digest and the package together; not `pgvector/pgvector`, which lags Postgres by months), `caddy:2.11.9`, `redis:8.10.3-alpine` (added 2026-11-22; Redis 8 is AGPLv3, Valkey 9 is the BSD alternative if the licence ever matters). **`ioredis` `5.11.1`** (exact in `apps/api`) although `latest` is `6.0.0`: the throttler store only needs `eval`/`quit`; bump on purpose after reading its changelog. **`bullmq` `5.81.6`** (exact in `apps/api`, added 2026-11-22): it depends on exactly `ioredis` 5.11.1, so one copy; `latest` is 6.7.8 (ioredis only a peer there), move on purpose. `msgpackr-extract` build script is off (pure-JS fallback).

- **Loki and Vector images** (added 2026-11-26, admin Logs tab, `docs/logs-plan.md`): `grafana/loki:3.7.10` (newest 3.7.x; 3.6.x still gets patches, no 4.x) and `timberio/vector:0.63.0-alpine` (newest 0.x). Both exact in `infra/docker-compose.prod.yml`, `infra/docker-compose.yml` (profile `logs`) and the CI step that runs `vector test` (`ci.yml`): bump all places together. A Vector bump needs `vector test` green (VRL syntax shifts between 0.x releases); a Loki bump needs `-verify-config` on `infra/loki.yaml`. Dependabot does not track compose tags.

- **Accessibility guard rails** (added 2026-12-01, `docs/accessibility-plan.md` Step 2), all exact and all the current `latest`: `eslint-plugin-jsx-a11y@6.10.2` (root; its peer range stops at `eslint ^9` while we run ESLint 10.15, so `pnpm peers check` lists it and it works only because the flat `recommended` config does not call the removed `context.getFilename()`: re-run `pnpm lint` on every ESLint or plugin bump, and watch for a release that adds `^10`), `vitest-axe@0.1.0` (`apps/web`; last stable is from 2022, a `1.0.0-pre.5` exists; its `toHaveNoViolations` typings still augment the removed `Vi` namespace, so `src/test/axe.ts` asserts on a plain list instead) and `axe-core@4.14.1` (`apps/web`; the engine vitest-axe runs, same copy the Chrome audit used). Revisit trigger: jsx-a11y with an ESLint 10 peer, or vitest-axe 1.0 stable.

- **react-easy-crop** (added 2026-12-11, `/fun-cards` photo picker, `docs/fun-cards-plan.md`): exact `6.2.5` in `apps/web/package.json` (no caret), the current `latest`, so not held back; pinned exactly because the crop maths feeds the card photo.
- **pnpm** — we _are_ on `latest` (`12.3.4`, pinned in `packageManager`). This
  machine's global launcher was broken (pnpm 10's self-management shim can't hand
  off to pnpm 12's layout, and pnpm 10 can't read a pnpm-12 lockfile); it was
  repointed at 12.3.4 directly. See `.claude/memory/pnpm-launcher-fix.md`.
- **@eslint/js** — `^10.0.1` **is** its latest. It versions independently from
  the `eslint` core package (`10.10.0`). Don't "align" it to `^10.10.0` — that
  version doesn't exist.
- **eslint-plugin-react** — `latest` is `7.37.5`; we **removed it**, not pinned
  it. 7.37.x calls `context.getFilename()`, removed in ESLint 10, so it crashes
  the linter. `eslint-plugin-react-hooks@7` (ESLint-10-native, incl. the React
  Compiler rules) covers what matters. Re-add only if a patched
  `eslint-plugin-react` ships and its extra rules are wanted.
- **Caddy image** — `infra/docker-compose.prod.yml` pins `caddy:2.11.9` exactly (was the floating `caddy:2`; `2.11.9` was the newest 2.x on
  2026-11-21). Not held back: bump it on purpose (edit the tag, deploy, check `docker compose exec caddy caddy version` and the headers), no auto-upgrade.
- **tsconfig `incremental`** — deliberately unset (not a version thing): with
  per-package `tsc` its `.tsbuildinfo` lived outside `dist/`, so `rm -rf dist`
  left a stale cache and tsc silently emitted nothing.

Everything else (React 19.3, React Router 8.4, Vite 8.3, vitest 5, Tailwind 4.3, TanStack
Query 5, Zustand 5, i18next 26, `@sentry/*` 11, `posthog-js`, `drizzle-kit`
0.31, `pg` 8, `fastify` 5, `csv-parse` 7, `unzipper`, `iconv-lite`, `tsx`,
`zod` 4, `globals` 17, `eslint` 10, `typescript-eslint` 8, `vite`/`vitest`
plugins) is on `latest`.

### Vendored agent skills (2026-12-17)

Library skills copied from upstream into `.claude/skills/`, pinned by commit; table, trims and refresh steps in `docs/vendored-skills.md`. Rules and CLAUDE.md win over them.

- [ ] Refresh the vendored skills when bumping the matching lib: Nest (`nestjs/agent-skills` is written for Nest 12), Apollo client (4.x), Docker, React Router, transformers.js.
- [ ] At the **Drizzle 1.0** upgrade: vendor `nestjs-data` and run `drizzle-kit skills` (both target 1.0); recheck the migrator and the hand-written-SQL rule first.
- [ ] Vendor `apollo-server` once its skill covers Apollo Server 5/6 (we run 6.0).
- [ ] Recheck TanStack Query/Virtual for shipped `skills/` on each bump (Table 9 already ships them: `node_modules/@tanstack/react-table/skills/`).
- [ ] Phase 6 (Next console): vendor the Next/RSC parts of `vercel-labs/agent-skills` (dropped from the React skill now).

## Phase 1 and Phase 1.5 — ✅ DONE, archived

The full write-ups (local dev stack, 2026 plate removal, registry statistics,
crash-test ratings, offline/PWA, search history, favorites, etc.) moved to
[docs/plan-done.md](docs/plan-done.md) on 2026-10-01 with their headings intact.
Read them on demand (grep the headings) — don't load the whole file.

## Phase 2 — RIA "similar cars" proxy — **not started, blocked on a token**

`GET /api/ria/similar?brand&model&kind&year` runs the whole `developers.ria.com`
sequence server-side; the `api_key` leaves the client. The ~4700 lines of
hardcoded brand→id matrices from the v1 app move server-side, ideally as a
`ria_marks` table refreshed from RIA's own `/auto/categories/{id}/marks`. Web:
lazy-loaded card list under the plate result, mounted only after the plate query resolves.
Needs a free/low-cost `developers.ria.com` API key first — see backlog below.

## Phase 3 — Platesmania — **skipped for now**

Was: a proxy endpoint injecting `PLATES_MANIA_KEY`, using `denormalizePlate`
(Cyrillic→Latin), lazy-loaded card list. **Parked**: no free API tokens are
available for platesmania.com, and scraping the site directly instead of
using an API isn't a viable substitute (ToS risk, fragile against markup
changes, no stable auth story). Revisit only if a free/affordable token
becomes available.

**Letter sent 2026-11-07** (ru, text in `docs/platesmania-letter.md`): asks for a free low-limit key for a non-commercial app; fallback = no
API, write again only if a paid version exists or the audience grows a lot.

- [ ] ⏳ Platesmania reply (free key?). If **yes**, build: hero photo order shared/attached -> Platesmania -> wiki -> type placeholder;
      a small "add a photo on Platesmania" link under the hero when Platesmania has none; source label + link to their plate page;
      per-plate cache plus a global daily upstream cap (promised 300/day) and kill switch, same pattern as `MarketService` (CarAPIS).
      If **no**: leave parked, close this box.

### Competitor comparison page `/alternatives` ✅ DONE (2026-11-09) — see `docs/plan-done.md`; carVertical ideas below

### Crash board dedupe, IIHS Poor flag, API 4xx ✅ DONE (2026-11-09) — see `docs/plan-done.md`

### Sitemap page `/sitemap` ✅ DONE (2026-11-01) — see `docs/plan-done.md`

### Data freshness: real data-end label + `/data-status` ✅ DONE (2026-11-01) — see `docs/plan-done.md`

### Data freshness links on every data page, favorite labels popover fix ✅ DONE (2026-11-02) — see `docs/plan-done.md`

### Page share QR, make page extras, plates outside the registry preview, latest record per source ✅ DONE (2026-11-02) — see `docs/plan-done.md`

### Link-preview polish (plate outlines, section og:url, preview length guard), /discuss contact link ✅ DONE (2026-11-02) — see `docs/plan-done.md`

### Hub tiles, mobile region quiz, load test (`pnpm load-test`, `THROTTLE_DISABLED`) ✅ DONE (2026-11-01) — see `docs/plan-done.md`

- VPS result: ~60 cold plate lookups/s, 0 errors. Optional, only if traffic grows: merge the 4 sequential queries in `plate.service.ts`, raise `shared_buffers`, CPU-profile the api (`docs/deploy.md` "Load testing").

### Not-found plates, favorites (300), `/login` + `/logout`, certificate photo, polish ✅ DONE (2026-11-01) — see `docs/plan-done.md`

### Releases page (`/releases`) ✅ DONE (2026-10-15) — see `docs/plan-done.md`

### AUTO.RIA link-out for plates/VINs not in the registry ✅ DONE (2026-10-25) — link only; RIA data use is restricted, see `docs/legal-and-monetization.md`

### Wanted / stolen vehicle check ✅ DONE (2026-10-15)

Police open data (data.gov.ua) -> `registry.wanted_vehicles` + `/api/wanted` + `WantedCheck` section; write-up in `docs/plan-done.md`. Scheduled daily in `docs/SCHEDULE.md` (VPS job still to set up).

### Wanted vehicles history, stats and `/wanted` page ✅ DONE (2026-10-17)

stolen.in.ua backfill (Aug 2020+), card history, `GET /api/wanted/stats`, `/wanted` page, home teaser; write-up in `docs/plan-done.md`, steps in `docs/WANTED_PLAN.md`.

### Plate image recognition (camera/upload) ✅ DONE (2026-09-22) — archived

Write-up moved to `docs/plan-done.md` ("Plate image recognition … Plate Recognizer cloud"). On-premise SDK ruled out (same per-lookup licensing).

**Mobile follow-ups (2026-10-01; shipped work in `docs/plan-done.md`, "Mobile UX pass").** A web
page only gets the one stream the browser exposes, so far-away plates on phones are limited by that
lens/sensor. Open ideas, in order: (1) lens switch labelled 1×/3×/5× once we know which cameras Chrome
lists on the S24; (2) native wrapper (Capacitor/CameraX) only if long-distance live AR becomes core.
Not worth doing: extra software zoom beyond the hardware cap (no gain for OCR), and `takePhoto()`
stills for AR (field of view/aspect differ from the preview, so detector boxes don't map onto them).

### Own ALPR model + AR overlay — planned (2026-09-27), step 1 shipped

User-requested pair, scoped together because the second depends on the
first: **AR overlay** (live camera feed, plates read continuously, specs/
ratings drawn over the video) and **own-model plate recognition** (self-
hosted, no token, no per-lookup cost — vs. the metered Plate Recognizer cloud
API above). Written verbosely on purpose — each step below is meant to be
picked up cold in a **new session**, without re-deriving this research.

**Why one depends on the other.** The camera/photo flow above (Plate
Recognizer cloud) is metered (`PLATE_RECOGNIZER_MONTHLY_BUDGET`, ~15s per
call) — fine for "snap one photo, get one plate," structurally unworkable for
an AR loop that needs to read plates continuously from live video at no
per-call cost. Own-model recognition is a **prerequisite** for AR overlay,
not a parallel feature, hence the step order below.

**Chosen approach.**

- Recognition: **hybrid**. A lightweight detector runs client-side (in the
  browser) every frame, just to draw a live tracking box. Once the box is
  stable, only the small cropped plate region — not the full video — is sent
  to a self-hosted OCR service. Rejected: streaming full video to a server
  (bandwidth, no benefit) and pure on-device OCR (heavier browser model;
  revisit in step 2 if the client/server split proves annoying in practice).
- AR: **web-based pseudo-AR** — a `<canvas>` overlay positioned over the
  existing `<video>` element (`CameraCaptureDialog.tsx`), driven by a
  `requestAnimationFrame`/Web Worker loop drawing a bounding box + a spec
  card. Not a native app (nothing else in this stack has a native surface)
  and not WebXR (a plate is a flat 2D marker in the frame, not a 3D-anchored
  object — no depth/pose tracking needed).

**Models, step 1 and the tiled-detection / photo-viewer work are done** — moved to `docs/plan-done.md`
("Own ALPR model — models, step 1 …"). Open work continues below ("Real-photo pass", hard-image TODO, steps 2-4).

**Real-photo pass (2026-09-30 / 10-01, 88 own Ukrainian photos) ✅** — EXIF orientation, truncated reads, candidate filter, stacked/motorcycle plates, legacy-shape junk: findings in `docs/plan-done.md` ("Own ALPR real-photo pass"). `eval/labels.csv` was added later (2026-10-26, 3 plates).

**Moped plates, constrained decoding, alternative reads (2026-10-26) ✅** — row-wise reader for three-row moped plates, slot-class decoding with the registry's real letter set, one-character alternatives returned per plate and shown as numbered/colored chip groups; also a latency regression found and fixed (worst photo 98 s -> 1.3 s): `docs/plan-done.md` ("Own ALPR: moped plates, constrained decoding, alternative reads").

**Shared-secret auth (2026-11-01) ✅** — the ALPR container requires `x-alpr-key` (`ALPR_API_KEY`, shared with the api via `env/alpr.env`): `docs/plan-done.md` ("Own ALPR: shared-secret auth").

### Photo vs registry check (AR measuring + make/model research, 2026-12-01)

**Verdict:** AR measuring rejected (WebXR `immersive-ar` is Chrome-on-Android only, iOS Safari has none; hit-test error ±10-20 cm on a 4.5 m car while C-segment models differ by less; the plate/VIN already gives the catalogue size). Exact make/model recognition rejected (open datasets are US-centric, no VAZ/ZAZ/Lanos/Sens; paid VMMR or LLM-vision calls cost per photo, against the self-hosted ALPR). Built instead: a cheap "does the car match its plate?" hint (colour + vehicle class). Conventions: `docs/features-reference.md` "Photo vs registry check".

- [x] Phase 1 ALPR: `services/alpr/vehicle.py` + committed YOLOX-nano, `vehicle` on each primary read, `ALPR_VEHICLE=0` opt-out, `pnpm alpr:test` green (2026-12-01; plate reads unchanged on the 90 eval photos, no measurable latency cost).
- [x] Phase 2 shared contract + API: `photoVehicle.ts`, `PHOTO_VEHICLE_CHECK` (default off), `photo-vehicles.ts`.
- [x] Phase 3 web hint: `photo-mismatch.ts`, `PhotoWarnings` first row, `photo.mismatch.*` strings.
- [x] Phase 0 eval (2026-12-02 **run 6 PASSES: 1.4 % (2/147 genuine pairs), colour swap recall 8.2 %, class 17.6 %**; the fixes are in `features-reference.md`; the 2 leftovers are a two-tone bus and a red car behind a black bonnet deflector; two real photo-vs-registry clashes were moved to `eval/clash/`). Older runs: `services/alpr/scripts/eval-vehicle.mjs` (rows now carry `vehiclePx`, the vehicle box width in px). Gate = colour false mismatch < 2 % on 100+ genuine pairs (53 now), record swap recall. **Run 1 (2026-12-01): FAILED, 15.1 % (8/53), swap recall colour 16 % / class 0 %**: the band just above the plate caught a dark bumper. **Run 2, after the `vehicle.py` sampling fix** (band starts `BAND_GAP` 0.04 above the plate, `BAND_HEIGHT` 0.40, half width 1.5 plates, dark low-chroma pixels dropped while >= 150 paint pixels remain): **still FAILS, 7.5 % (4/53)**, class 0 %, swap recall colour 17.6 % / class 0 %. The 4 remaining are registry red read as gray / brown / pink (BE3024BK, BE0156BI, BT5517AK, AA7685EM). **A min-vehicle-size gate was ruled out**: the flagged cars are 345-497 px wide, not tiny, and small cars elsewhere read fine. **Root cause:** the sampled paint is washed out, nearly every photo reads "gray" whatever the registry says (black / white / brown / blue / green too), which also explains the low swap recall. **Run 3 (2026-12-01), hue-only comparison done in `photoVehicle.ts`** (`MIN_PHOTO_CHROMA` 30: a low-chroma photo colour is unknown; against a chromatic registry colour `MIN_HUE_CLASH_DEG` 60): **false mismatch 0 % (0/53), PASSES the gate, but colour swap recall falls to 2.2 % (53/2362)**, class 0/488. Only 1 of 5 registry-red cars reads chromatic (C 53), the rest C 8-18; most photos carry a bluish cast (hue ~270, C up to ~22). **Run 4 (2026-12-01), plate-white cast correction in `vehicle.py` (`plate_cast`: brightest 25 % of the plate box = neutral white, its CIELAB a/b offset subtracted from the paint) + `MIN_PHOTO_CHROMA` 10:** corrected paint is still washed out (C 0-17, reflections, not only a cast). Offline sweep on 47 pairs: C>=10 / hue>60 = 0 % false, ~13 % recall; the live eval (46 pairs) gives **1 false (2.2 %, BE2009BX white registry vs red-ish photo, class score 0.36, FAILS the < 2 % gate by one pair)**, colour swap recall 8.5 %, class 0 %. **Decision (2026-12-01): ship as an obvious-clash hint only** (wording stays "looks different - worth checking"); the colour check now also requires `clsScore >= MIN_CLASS_SCORE` (removes that false hit). **Run 5: false mismatch 0 % (0/49) PASSES, colour swap recall 7.4 %, class 0 %.** Remaining: add photos to 100+ pairs and re-run; then step 4 (manual check with `PHOTO_VEHICLE_CHECK=1`, plan-done write-up, release entry + app version, "After deploy" box). Earlier next steps: (1) **colour-cast correction**: estimate the cast from the surroundings (road / sky) in `vehicle.py` and subtract it before bucketing (only way to get colour recall back; needs `pnpm alpr:build` + `pnpm alpr:up` + eval), else ship as an "obvious clash" hint and word the docs that way; (2) tune `MIN_COLOR_SCORE` / `PHOTO_COLOR_CONFUSABLE` after that, not by widening pairs; (3) loosen `KINDS_FOR_CLASS` only if class swaps matter (class swap recall is 0 of 488, likely too loose a map); (4) add photos until 100+ genuine pairs.
- [x] (2026-12-02, real clash photo shows the hint, a genuine photo none; ru/en, light/dark, phone width) Manual check with `PHOTO_VEHICLE_CHECK=1`: a genuine photo shows no hint, a mismatching registry colour shows it (uk/en, light/dark, phone width).
- [x] (2026-12-02, release entry v2.1644, plan-done) Release bookkeeping after the manual check: `docs/plan-done.md` write-up, release entry + app version (the matching `.claude/skills/` checklist); `photo.mismatch.*` wording must say "hint for obvious clashes", never "fake". Caveat: the thresholds were tuned on the same 147 pairs, so add fresh photos (`services/alpr/eval/images`, gitignored) and re-run `node services/alpr/scripts/eval-vehicle.mjs` if the numbers look suspect.
- [ ] Optional Phase 4: body shape with zero-shot CLIP (int8 ONNX ~90 MB, sha256-pinned download at image build), only if the eval passes and far-pair shape accuracy > 85 % at < 1 s/photo.
- [x] After deploy (2026-12-02, verified on prod: AA0104AC shows the hint and the red outline after the deploy-api env fix; `PHOTO_VEHICLE_CHECK=true` is already set in GitHub variables; deploy api + web + ALPR, then check a clash photo on prod): set `PHOTO_VEHICLE_CHECK=1` in the VPS api env and redeploy ALPR (the new image carries `yolox_nano.onnx`), only after the eval gate passed.
- [ ] (2026-12-02) Owner triage of the `scan-clashes.mjs` shortlist on prod: BC0697AA (bus vs motorcycle, yellow bus vs registry black motorcycle) and AA0104AC (truck vs motorcycle) are real clashes and show the hint and outline; BC3700AA (blue vs white) and BC8444CP (gray vs red, likely false) are not yet checked in the UI. If either is false, read the FALSE lines of the eval before touching thresholds, never widen `PHOTO_COLOR_CONFUSABLE`; then move real clash photos to `services/alpr/eval/clash/`.

### Photo search: car model guess + live progress (plan 2026-12-11, nothing built)

When a photo has no readable plate, guess the car make/model self-hosted (SigLIP 2 base int8 vs CLIP B/32 baseline, probe on frozen embeddings for Lanos / VAZ / ZAZ) and show catalog-link cards; plus real step-by-step progress while recognizing. Plan, model choice and the S3 eval gate: [docs/photo-model-guess-plan.md](docs/photo-model-guess-plan.md). One session per step (each under ~150K tokens), do them in order; **stop after S3 if the gate fails** (make top-1 >= 70 %, model top-3 >= 50 %).

- [x] S1 labels + pinned model files (2026-12-12): `pnpm export:model-labels` -> `services/alpr/models/car_labels.json` (1689 models with UA registrations, en + Cyrillic prompts, 358 KB); `pnpm alpr:labels` -> `car_text_emb_siglip2.npy` (1689x2x768 fp16, 5.2 MB) + `car_text_emb_clip.npy` (1689x1x512, 1.7 MB); int8 vision towers (SigLIP 2 94.6 MB, CLIP 88.6 MB) are not committed: `fetch_car_models.py` downloads them at image build, pinned by revision + sha256 in `car_models.lock.json`; text towers dev-only (`models/text/`, gitignored). VPS ALPR container (2026-12-12, `docker stats`): 502.8 MiB / 1.5 GiB (32.7 %, 53 pids) in use (the local dev container idles at 185 MiB). Headroom ~1.0 GiB: SigLIP 2 int8 (+~200-300 MB) should fit without raising `mem_limit`, S2 re-measures with the model loaded
- [x] S2 zero-shot guesser (2026-12-12): `model_guess.py` + `POST /recognize/model` (`?model=siglip2|clip` eval override, `ALPR_MODEL_GUESS=0` opt-out, `ALPR_MODEL_GUESS_MODEL`) + `eval-model.mjs` + `test_model_guess.py` (in `alpr:test`). Eval on 80 photos / 113 labelled vehicles (plate -> registry brand/model -> `/api/catalog/lookup` key), 89 covered by a guess (78.8 %, the rest below the size filter or undetected), gate needs make top-1 >= 70 %, model top-3 >= 50 %: **SigLIP 2 int8** make top-1 37.1 %, model top-1 5.6 %, model top-3 18.0 %, 167 ms median per crop (p90 177); **CLIP B/32 int8** make top-1 27.0 %, model top-1 6.7 %, model top-3 15.7 %, 47 ms median (p90 57). Both far below the gate zero-shot (Kia best, ~73 % make; Lada / ZAZ 0 % make), so S3 depends entirely on the probe + gallery; SigLIP 2 is the better starting point. RSS: ALPR container 466 MiB after both towers were loaded and run (vs 185 MiB idle locally, 503 MiB on the VPS before the model), so one tower should fit the 1.5 GiB limit. Scores are a softmax (scale 100) over cosines, uncalibrated until S3. Eval is on the same photos S3 would train on: split held-out there
- [x] S3 gallery + probe, **GATE FAILED, plan stopped (2026-12-12)**: `build_gallery.py` (`pnpm alpr:gallery embed|eval|train`) + `fetch-wikimedia.mjs` (2487 CC0/CC-BY/CC-BY-SA/PD Commons photos for 172 models, `services/alpr/wikimedia-manifest.json` = URL + licence + author, images gitignored in `eval/wikimedia`, never shipped). Held out BY PLATE (5 folds, 96 covered vehicles of the 113 / 80 photos; Wikimedia is training only; probe lambda chosen by an inner 3-fold). **SigLIP 2**: zero-shot make top-1 35.4 % / model top-3 16.7 %, probe (zero-shot-initialised linear head) 39.6 % / **43.8 %**, kNN blend 51.0 % / 36.5 %. **CLIP B/32**: zero-shot 27.1 % / 14.6 %, probe 39.6 % / 42.7 %, kNN 34.4 % / 36.5 %. Gate (make top-1 >= 70 % AND model top-3 >= 50 %): the best make is 51.0 % (kNN), the best model top-3 is 43.8 % (probe), so **neither passes, not even make-only; no `car_probe` is shipped, S4-S5 (model cards) are not to be built** on this. Calibration of the SigLIP probe (temperature 0.4): even a top-1 score >= 0.4 keeps only 9 % of vehicles at 78 % make precision, so no `MIN_GUESS_SCORE` / `MIN_GUESS_MARGIN` gives usable cards. Cost: SigLIP 2 167 ms median per crop, RSS 466 MiB for the container with both towers (S2); CLIP 47 ms (the probe adds one 1689x768 matvec, negligible; not run in the container as it is not shipped). Weak points: only 113 eval vehicles / 75 models (about 1.5 photos each), Wikimedia photos are cleaner than UA phone photos. Revisit only with several hundred more labelled UA photos; S6-S7 (live progress) do not depend on the guess and can still go ahead. `model_guess.py` keeps the optional probe path (`car_probe_<tower>.npz`, absent = zero-shot), tests in `test_model_guess.py`
- [x] S4 (2026-12-12, EXPERIMENT despite the failed S3 gate, owner decided to try it on prod and remove it if it disappoints): `packages/shared/src/photoModels.ts` (`PHOTO_MODEL_MIN_SCORE` 0.35, alternatives >= 0.1 max 2) + `ModelGuessService` / `POST /api/recognize/model` (throttle 20/min, `PHOTO_MODEL_GUESS` default off -> 503, wired in `deploy-api.yml` + `sync-env.sh`). ALPR default tower is now `auto`: SigLIP 2 + `car_probe_siglip2.npz` (lambda 3, T 0.4) and zero-shot CLIP both run, the higher top-1 score wins (local trial on 15 stock photos: CLIP right on Challenger 97 %/90 %, Camaro, Mustang, the probe only on cars it saw)
- [x] S5 (2026-12-12) web cards `PhotoModelGuesses` under the "no plate" line (`use-plate-recognition.ts` calls `recognizeModel` on a plate-mode 404 with the same shrunk file; `recognize.model.*` strings). Not done: car outline colours matching `PhotoPlateBoxes`, a pending line. To remove the experiment: delete the card block in `SearchRoute.tsx`, `recognizeModel` call in the hook, `ModelGuessService`, `photoModels.ts`
- [x] (2026-12-13, deployed; see S8 line for the prod result) After deploy (experiment; GitHub variable `PHOTO_MODEL_GUESS=1` is set 2026-12-12): redeploy ALPR (new image carries the probe) + api + web; try plate-less car photos, then keep or remove
- [x] S6 progress, client steps (2026-12-12): `photo-progress.ts` reducer (shrink -> upload % -> server -> model, done / error / abort; the plan's separate `meta` step is folded into shrink, EXIF reads in parallel), `xhrPostImage` in `lib/api.ts` (shared `unwrapBody` with fetch, same `ApiError` / maintenance / abort mapping) behind `recognizePlate` / `recognizeModel` / `recognizeVin` (optional `onUpload`), `PhotoProgressList` under the photo (✓ / spinner / thin upload bar, lingers 1 s after success, sr-only `role=status` announces step changes only, spinner off under reduced motion, 8 s slow hint kept), `photo.step.*` strings ua/ru/en. Tests: reducer + list (axe); web suite 1410 passed. Not yet checked in a real browser (S8)
- [x] S7 progress, server steps (2026-12-12): `POST /api/recognize/plate/local?progress=1` and `/model?progress=1` answer `application/x-ndjson` (`step` lines, then one `result` or in-band `error` {status, message} line; HTTP status stays 2xx, upload / throttle / maintenance errors stay normal HTTP). Without `?progress=1` plain JSON as before (shares, third-party). Schema + `parsePhotoStreamLine` / `drainNdjson` in `packages/shared/src/photoStream.ts`, `recognize/progress-stream.ts` (`StreamableFile`, no `@Res()`), services take `onStep`. Web: **XHR is enough** (`responseText` grows in `onprogress`, no fetch needed, upload % kept); steps feed the S6 reducer; `PHOTO_STEPS` = shrink, upload, server, detect, [document], [registry], [cars], [compare] (bracketed = listed once reached; the old client `model` step became `cars`). Not done: a separate `ocr` step (the ALPR container does detect + OCR in one call, so `detect` covers both) and "N models" in `compare` (it fires after the ALPR call, just before the catalog join). Behind Cloudflare / nginx the stream may arrive in one piece (`X-Accel-Buffering: no` is set): then the steps just flash by. Tests: shared 1047, api 826 (incl. `recognize.controller.test.ts`, real Nest + Fastify stream order), web 1415; not yet checked in a real browser (S8)
- [x] S8 (2026-12-12) manual check in real Chrome (dev): plate-less Ford Focus photo -> steps stream live (no dev-proxy buffering) -> card "Ford Focus" (a training photo, not an accuracy test); a second Focus photo gave no card (below 0.35); UA plate photo AI1920JA -> steps + registry, no `/model` call; phone width, light theme, ua / ru ok. Not checked: VIN photo, Challenger photo, buffering behind Cloudflare / nginx on prod. Bookkeeping: features-reference, About credit (`siglip2`), plan-done, release v2.1848. **The S3 gate stays FAILED** (best held-out make top-1 51.0 %, model top-3 43.8 % vs 70 % / 50 % needed); the cards are an owner-approved experiment, not a validated feature.
- [x] After deploy S8 (2026-12-13, prod): steps stream step by step (no buffering), a Mustang photo gave the right "Ford Mustang" card, slow hint shows. [ ] Still open: try 10+ more plate-less photos (incl. Challenger, a VIN photo) for a hit rate, then owner decides keep or remove the experiment

**Own ALPR — open actions (as of 2026-10-26, continue here):**

- ⏳ **Ground truth for the eval — partly done.** `services/alpr/eval/labels.csv` (gitignored) has 3 plates, recall 3/3 (`forte_ft__645663814hd.webp` `AB1918AB`, `imz-ural_m-67-36__605381145hd.webp` `AH4018AC`, `ua_ai1920ja.jpg` `AI1920JA`). **Still to do:** the photos for `BX5213BO` (white-rack Mercedes 1940) and `BC3064XC` (red truck) are not in `eval/images/` (not found; copy them in and add the rows), and the other 85 photos are unlabelled, so recall is still measured on 3 files only. The `ALT_CONFIDENT_*` and `ALT_MIN_SCORE` values stay untuned until more are labelled.
- ✅ **Web upload resize (2026-10-26).** `shrinkImage` cap 3200 -> 4608 px: the 3200 cap cost 4 confident reads on 4000 px phone photos (incl. `BC9779IX`); `eval.mjs --shrink` mirrors it. Details: `docs/plan-done.md` ("Web upload resize").
- ✅ **Alternatives noise (2026-10-26).** A primary >= 0.97 now suppresses alternatives more than 0.03 behind it (`ALT_CONFIDENT_SCORE` / `ALT_CONFIDENT_GAP`); near-ties stay. 6 of the alternatives on 90 photos dropped, none added, `ALT_MIN_SCORE` 0.55 unchanged: `docs/plan-done.md` ("Alternatives noise"). Re-tune once more photos are labelled.
- ✅ **Registry check of alternatives (2026-10-26).** `RegistryRankService` (`apps/api/src/recognize/registry-rank*.ts`): when a plate's best read is not in `registry.registrations` but an alternative is, the alternative takes its place (scores swapped inside the box group). No contract change, so no visible "exists" flag; add one only if wanted (it means editing `schemas.ts`, which resets offline data). Not yet exercised end to end against the real registry.
- ✅ **Concurrency (2026-10-26).** `/recognize` and `/recognize/vin` are plain `def` (FastAPI threadpool): 3 simultaneous uploads of the slowest photo finish in ~6.3 s wall instead of 3/6/9.4 s serial, reads identical. Uploads still compete for the same CPU (no 3x); more workers only if that becomes a real problem. Detail: `docs/plan-done.md` ("Concurrency").
- ⏳ **UI polish still to check:** light theme and desktop, the zoom dialog (`PhotoZoomDialog`) with groups, a11y of the chain/number badges, and the moped
  and truck photos end to end in the browser (only the car and the parking photos were checked). Not started; also confirm the new 4608 px shrink and the registry re-rank in the real app (the re-rank has only unit tests, not run against the registry).
- ✅ **Letter set (2026-10-26).** Re-measured on the full registry (24.7M rows): same 18 letters (12 Cyrillic + Y J F D G Z, 60k-389k each); L/U/N/S/R/V/Q are 0.5k-10.5k. Kept as is in `app.py` only. Known gap: TS side (`isUaPlate`) accepts any Latin letter and `repairOcrPlate` maps `5`->`S` (rare letter); the own ALPR never sends it. Sharing the set needs a file copied into the ALPR build context; not done.
- ❓ **Cloud route.** `/api/recognize/plate/cloud` + `PLATE_RECOGNIZER_*` env still exist (off unless flag + token; the web app never calls it). Decision
  pending: delete it entirely (also `deploy-api.yml`, deploy.md) or keep as a manual cross-check.
- ❓ **Unexplained label.** A screenshot showed `AA4018AC` for the `AH4018AC` moped; the local service never returned it (it returned `AH4078AC`). Source unknown
  (older build or another tool), nothing to fix unless it reappears.

- **Idea, not built:** use the photo date to show who held the plate _on that
  date_ (the registry keeps full history), and flag a read that only matches an
  older owner as a likely misread.

**Improving the model on hard images — TODO (eval set partly done).** The stock
`yolo-v9-t-384` detector + `cct-xs-v2-global` OCR miss plates a human reads
fine: rain, night/dark, motion blur, dirt/mud, steep angles, tiny plates.
Plan, in order — stop as soon as recall is good enough:

1. **Build an eval set first — photos collected (88), labels still missing;
   `eval.mjs` exists, `labels.csv` and the false-positive count don't.** Collect ~100-300 real Ukrainian photos (incl.
   the hard cases above) into a gitignored `services/alpr/eval/` with a
   `labels.csv` (file → plates in the photo, since the count of plates is the
   issue, not just the text). Add `services/alpr/eval.py` that runs the
   `/recognize` logic over it and reports plate recall (found/labelled),
   exact-match OCR accuracy and false positives per image. Every change below
   must beat this baseline — no tuning by eyeballing single photos.
2. **Cheap inference-side wins (no training):** detector confidence
   threshold (`alpr.detector` default may be too strict — sweep it against
   the eval set), tile size/overlap in `app.py`, test-time augmentation for
   dark photos (CLAHE/gamma on the crop, retry OCR on the brighter copy,
   keep the higher score), deblur/sharpen retry for low-score reads, and a
   second OCR pass on a 2× upscaled crop. Plus accept the result only if
   `repairOcrPlate` yields a valid Ukrainian format, which filters false
   detections.
3. **Fine-tune the OCR** (`fast-plate-ocr` supports custom training; its
   docs describe the dataset format + config): label ~1-3k cropped Ukrainian
   plates (export crops from the detector over our photos, correct the text
   by hand — Ukrainian plates are a closed alphabet of 12 letters + digits,
   which makes a small custom head realistic). Start from the global model's
   weights, train with heavy augmentation (blur, noise, brightness, rain
   streaks, perspective), export ONNX, swap in `app.py`, re-run the eval.
4. **Fine-tune the detector** only if step 2-3 leave missed _detections_
   (check per-image whether the box was absent vs. the text wrong): train a
   YOLOv9-t on labelled boxes (`open-image-models` documents its training
   recipe; licensing stays MIT as long as nothing Ultralytics is pulled in —
   re-verify before adopting any other trainer). Needs several hundred
   boxed photos; annotate with CVAT/Label Studio.
5. **Feed it from real use.** Optional opt-in "this read was wrong — send
   the photo" button (needs a privacy/retention decision — plates are
   personal data; see Phase 5 accounts) to grow the dataset over time.

Data sourcing caveat: only use photos you own or have rights to; public
Ukrainian plate datasets are scarce, so expect to label your own.

**Step 2 — client-side live detection box, no OCR yet. Not started.** Run
just the detector (`yolo-v9-t-384-license-plate-end2end`) in-browser via
`onnxruntime-web` (WASM, falling back from WebGPU where unsupported — iOS
Safari's WebGPU support is inconsistent as of this writing), drawing a
tracking rectangle over the live `<video>`. Decide when starting this step
whether `CameraCaptureDialog.tsx` is the right host for this or a new
full-screen AR route is cleaner. Getting the ONNX file into the browser:
inspect `/root/.cache/open-image-models/` inside the built `services/alpr`
image (or re-read `open-image-models`' source) for the exact Hugging Face
Hub URL/filename it downloads server-side, and fetch that same file
client-side rather than re-deriving/re-exporting it. Pure rendering/perf
work, **no backend changes**. Running detection on a Web Worker +
`OffscreenCanvas` (not the main thread) is a hard requirement, not a
nice-to-have — React 19's render loop shares the main thread and a
per-frame detector would jank it otherwise.

**Step 3 — wire live detection → stabilization → crop → OCR → overlay. Not
started.** Once step 2's box is stable for N consecutive frames, crop that
region from the video frame and POST it to step 1's
`/api/recognize/plate/local` (a small crop, not a full frame). Run the
result through the **already-existing, unchanged** `normalizePlate`/
`repairOcrPlate` → `/api/plate/:plate` (+ `/api/safety`) chain, and render a
spec card (brand logo, vehicle-kind icon, safety star rating — all already
built, see Phase 1.5 above) anchored near the tracked box. Debounce so a
stable, already-answered plate isn't re-queried every frame.

**Step 4 — polish. Not started.** Multi-plate tracking (more than one car in
frame at once), graceful fallback to the existing single-shot capture flow
on unsupported/slow devices, telemetry on detection/OCR hit rate.

### VIN image recognition (camera/upload) — researched 2026-10-03; first slice built 2026-10-05

**Status:** two slices shipped 2026-10-05 (button, barcode + OCR path, ranking; then outlines + "Also found" chips,
stamped-VIN reads, junk rejection, WMI look-alike correction, offline VIN-prefix fallback on the decode page) —
write-up in `docs/plan-done.md` "VIN photo search". Still open below: eval set (step 1 — every OCR tweak so far was
judged on ~10 ad-hoc photos), multi-frame voting (step 4), LLM fallback (step 5), a second recognizer pass on the
cropped VIN band (a Jincheng engine plate with wide-spaced dotted characters still reads only 14 of 17 chars; plain
contrast/upscale passes made it worse, width-squeezing helped other stamped VINs), look-alike variants beyond the
3-char prefix (a misread later in the VIN is not caught), and a partial-VIN (<17) hint.

**Decision: share the capture UI, not the model.** `fast-alpr` (plate detector +
`fast-plate-ocr`) is trained on short plate crops — it can't find or emit a 17-char
VIN. A VIN is a different task (text line on a windshield sticker / door-jamb label /
stamped metal), so it gets its own recognizer. Shared: the camera/upload dialog,
`use-plate-recognition.ts` (rename to something generic when starting), the
`/api/recognize/*` route shape, and "navigate to the result". No published accuracy
benchmarks exist for VIN readers (Anyline/Dynamsoft/Vincario publish none); only
data point found: Mindee docTR fine-tuned on 5,000 VIN photos → 80% recognizer-only /
90% end-to-end exact match, generic OCR clearly worse. We have no such dataset.

**Plan, in order:**

1. **Eval set first.** Copy the `services/alpr/eval/` pattern: 30–50 own VIN photos
   (windshield, door jamb, glare, angles) + labelled VINs, scored by exact match.
   Every choice below is decided against it, not vendor claims.
2. **Barcode path, on-device, free.** Door-jamb VINs are often Code 128 / Code 39 /
   Data Matrix: browser `BarcodeDetector` (or zxing-wasm fallback) — exact, no OCR
   errors, no backend call. Mostly US-style labels.
3. **OCR path for windshield text.** `POST /recognize/vin` in `services/alpr/`
   (same Docker image, CPU/ONNX): general text detector + recognizer (PaddleOCR or
   RapidOCR). Post-process: regex `^[A-HJ-NPR-Z0-9]{17}$` (no I/O/Q), remap
   `O→0`, `I→1`, `Q→0`, pick the best 17-char window across detected lines.
   Check digit (pos. 9) is a **soft** signal only — mandatory in North America,
   legitimately fails on many EU/UA-market VINs. A successful NHTSA decode is the
   stronger confirmation. Put VIN normalization/validation in `packages/shared`
   (single source of truth, like `normalizePlate`).
4. **Multi-frame voting** in live camera mode — agreeing reads across frames add more
   accuracy than any model swap. Reuses the AR steps' stabilization above.
5. **Optional fallback: multimodal LLM** (Claude vision) for photos OCR rejects. Low
   volume so cost is small, but adds latency, a privacy question (VIN leaves our
   infra) and hallucination risk — only accept output that passes the validation in
   step 3. Compare against step 3 on the eval set before enabling.

**Skipped:** paid VIN SDKs (Anyline from ~€457, Dynamsoft from ~$1,249 — no published
accuracy, and plate OCR is deliberately self-hosted/no per-lookup cost); stamped
chassis model (low-contrast embossed metal — plain stamped door-sill VINs now read via the squeeze retry, see
plan-done.md; only dotted/very wide-spaced ones still fail); fine-tuning
a VIN model until there are thousands of labelled photos.

### Phase 3+ — recalls — **researched, parked (2026-09-24)** — _revisited 2026-10-07: RDW (EU) recall data is CC0, see "Open-data round 2"_

Crash-test _ratings_ (`api.nhtsa.gov/SafetyRatings`) graduated out of this
section and shipped for real — see Phase 1.5 above ("Crash-test safety
ratings (NHTSA), reversing the earlier 'parked' call") for what changed and
why the original pessimism below turned out to be too broad-brush (it holds
for grey-import/Euro-only-spec vehicles, but not for the many
globally-sold-platform nameplates actually common in Ukraine's fleet).

**Recalls** (`api.nhtsa.gov/recalls/recallsByVehicle?make=&model=&modelYear=`,
same free provider, separate from SafetyRatings) still has the same
make/model/year key and the same US-market caveat — a recall campaign may not
apply to a non-US-spec unit sharing the model name, and unlike a star rating
(where a shared global platform genuinely shares its crashworthiness), a
recall is about a specific parts/build defect that may simply not exist on a
non-US production run. Per-recall fields: `Component`, `Summary`,
`Consequence`, `Remedy`, `NHTSACampaignNumber`, `ReportReceivedDate`,
`parkIt`/`parkOutSide`/`overTheAirUpdate` flags. **Decision: still skip** —
the mismatch risk here is sharper than it was for ratings, since a recall
presented as applicable when it isn't is actively misleading (not just
"missing data"), not merely low-value. Revisit only alongside a real accuracy
story for matching recalls to non-US-spec vehicles, not just a shared model
name.

## Backlog (2026-09-22)

Snapshot of what's actually next, split from what still needs a decision
before it's buildable. Not a phase — items here get folded into Phases 2-5
above once scoped, or dropped if research says no.

- ✅ **Home blocks, brand line, quiz full screen (2026-10-31)** - see plan-done "Home blocks, brand line, quiz full screen".
- [ ] **Garpun wanted plates + SETAM auctions (2026-10-31; Garpun steps 1-3 + auctions steps 4-5 (DB, parser, schedule) done, step 6 + per-lot SETAM link + `/auctions` page (step 7a) done; Garpun tab on `/wanted` + auction cards + catalog make line done 2026-10-31; step 9 (read article) done; steps 11 + direct lot link skipped (SETAM terms); deployed + first load + API checks done 2026-10-31 (docs/garpun-auctions-plan.md "Production first load"); open: browser / phone checks, first cron rows, healthchecks, step 12 (later))** — two new data.gov.ua feeds: wanted plates joined into the `/wanted` card section with a Garpun chip, and car lots from SETAM auctions as a card section + `/auctions` route + stats. Steps: `docs/garpun-auctions-plan.md`.

- [ ] **Road safety (DTP stats; 2026-10-31): page, plate-card chip and refresh cron done (2026-11-01), first production load + Cloudflare Cache Rule done and verified 2026-11-01; open (owner, not code): healthchecks + secrets for `dtp-*` (skipped for now), dark/desktop look (legal review decided 2026-11-01: `/api/road-safety` stays out of `PUBLIC_API_PATH_PREFIXES`) - see "Your to-do" in `docs/road-safety-plan.md`** — see the ✅ line below and `docs/road-safety-plan.md`. **No make/model in any source, so no "top models in DTP" chips.**

### Actual — ready or in progress

- [ ] **UI / integration / e2e tests (researched 2026-11-04, steps 1-6 built, step 7 deploy smoke + docs done 2026-12-01)** — real-Postgres integration suite, Playwright smoke (~10 specs), both gating deploy via `ci.yml`. Steps 1-7 (steps 1-6 done, step 7 partly: deploy smoke + docs done; `pnpm test:int` plumbing, DB specs, CI `integration` job, Playwright scaffold, smoke specs 1-10, e2e in CI; only optional extras left): [docs/TESTING_PLAN.md](docs/TESTING_PLAN.md).
  - [x] After next `deploy-api` run: the **GitHub Actions run log** (not Loki, the script prints over SSH) shows `smoke ok plate API` and `smoke ok SPA meta` (also in the run summary under "Blue/green switch") before the old colour stops (a deliberately broken tag must keep the old colour). **Observed on deploy run #27 (PR #312, 2026-12-01):** `smoke ok plate API ... -> 404`, `smoke ok SPA meta ... -> 200`, `api-green is live`, also in the run summary "Blue/green switch".
  - [ ] After deploy / next PRs (e2e in CI, step 6): (1) open a PR that changes only a `.md` file: the `integration` summary must say `e2e: false (docs-only change)` and skip the build/Playwright steps; a code PR says `true (code changed)`. (2) When a spec fails for real (or on a throwaway branch with one failing spec, not pushed without asking), open the `playwright-report` artifact and check the trace is inside. (3) ✅ Watch `integration` stays under ~5 min; if not, split e2e into its own job: **3 min 42 s** on deploy run #27 (2026-12-01; Playwright alone 47 s, 30 passed), no split needed. (4) Remove `target-size` / `label-content-name-mismatch` from `BASELINE_GAPS` in `e2e/tests/a11y.spec.ts` when accessibility-plan step 9 lands. (5) ✅ On a car with a photo, eyeball the darker photo badges ("DB", "Update photo") in light and dark: checked by hand 2026-12-01, all fine (uk + en). Open: (1), (2), (4).
  - Run summaries exist (2026-12-01): `build-image` action (image + digest), `e2e-summary.mjs` (integration job), `deploy-api.yml` "Blue/green switch" (smoke + live colour), `zap-scan.mjs`, `verify-release.sh`, `security-images.yml`. `deploy.yml` has no overall "what shipped" summary yet (optional idea).
- ✅ History, favorites, camera/photo search, registry stats (table + map), brand breakdown, kind icon + logo — done, see Phase 1.5 / "Plate image recognition" in `docs/plan-done.md`.
- ⏳ **Speed round: advanced search + photo recognition on 4G** (researched 2026-10-29; nothing measured yet, estimates from code). Indexes are already
  complete (0012–0015, 0042, 0059), so the cost is the query shape: every page/sort click re-fetches up to 10k wide rows (`SEARCH_COUNT_CAP`) and sorts in Node.
  (1) ✅ result cache + `Intl.Collator` sort in `search.service.ts` (write-up in `docs/plan-done.md` "Search result cache");
  (2) ❌ tried 2026-10-29 and **removed**: uploading only on-device plate crops (detector as in AR) was 5-10x faster on emulated 4G (1.2-5.6 s vs 10-29 s) but lost confident reads on 10 of 90 eval photos
  (15 reads; small background plates the detector does not box) - not acceptable, no plate may be lost. Write-up and numbers: `docs/plan-done.md` "Photo search: on-device plate crops". Instead: ✅ photo search always uploads the whole photo and shows an
  "Uploading and recognizing..." status line, which turns into a slow-connection hint after 8 s (`PhotoThumbnail.tsx`, `photo.recognizing` / `photo.slowHint`).
  (d) ✅ cache was storing a lazy Drizzle query (re-ran on every await), fixed with `Promise.resolve`; now 2.3 s first call, 0.2 s for page 2 / re-sort (write-up in "Photo search: on-device plate crops" > Measured).
  (e) ❌ lower upload size: 2560 loses 7 confident reads, 4608 loses 1, so `MAX_DIMENSION` stays 4608 (`docs/plan-done.md` "Photo search: upload shrink size"). (f) ✅ `shrinkImage` runs in a worker (`image.worker.ts`); navigating on the plate string needs nothing (one JSON response). (g) ✅ `EXPLAIN` on brand+model: 2-char models defeat the trigram index; spellings now resolved from `stats_by_*` and served by the btree, 2.3 s -> 0.37 s, no migration (`docs/plan-done.md` "Advanced search: brand + model via the rollups").
  **Left in the speed round (all optional, do when it hurts):**
  (h) 📋 composite btree `(brand, model, make_year)` (new `packages/db/migrations/NNNN_*.sql`, backward compatible, `CREATE INDEX CONCURRENTLY`-style build): brand+model+year/colour still takes ~1.1 s (lossy bitmap heap scan, 1M rechecked rows, `docs/plan-done.md` "Advanced search: brand + model via the rollups"). Cost: long build and several hundred MB on the 8.8 GB `current_registration` (16.7M rows). Measure disk and the plan with the index first; only if brand+model+year is a common combination.
  (i) 📋 `EXPLAIN (ANALYZE, BUFFERS)` on the other combinations, not measured yet: brand alone, model alone (the `= ANY` route needs both), region, fuel, body, oper, `purpose` (unindexed). Needs one slow filter from the owner; same recipe: resolve the spellings from `stats_by_*` when a substring filter is the cost.
  (j) 📋 the per-instance match cache is cold after every deploy/restart (first call per filter set pays the full query); a warm-up of the top brand+model pairs is possible but not needed yet.
- 📋 **What is left overall: [docs/leftovers.md](docs/leftovers.md)** (triage 2026-11-02).
- ⏳ Own ALPR model + AR overlay — step 1 (self-hosted OCR service,
  preferred over the metered cloud API above) done 2026-09-27; the AR scan
  dialog (`ArCameraDialog.tsx`) has since shipped, remaining polish/eval work — see
  "Own ALPR model + AR overlay" under Phase 3 for the full plan and exact
  resume point. Accuracy work since (EXIF rotation, padded OCR, tile-seam fix,
  registry-verified plate shapes, photo EXIF info, stacked two-row plates,
  sharpened OCR retry for small motorcycle plates, legacy-shape score floor) —
  see its "Real-photo pass";
  next: `labels.csv` for the 88 photos, then two-row plate support.
- ⏳ RIA "similar cars" proxy (free token) — Phase 2, blocked on getting a
  `developers.ria.com` API key; otherwise unchanged from that section's design.
- ⛔ Platesmania — **skipped**, see Phase 3: no free token, scraping ruled out.
- ✅ **Size & parking section + size-class chip** — done 2026-10-14 (`?section=size&tab=schema|parking|garage|norms`; RDW +
  Wikipedia + VIN merged, gaps forecast, scaled side/top drawing, ДБН / German / US bays, ПДР limits) — see
  `docs/plan-done.md`. Open: ⏳ ДБН Додаток Є class table (only the clause 5.2 / 4.6 figures are verified).
- ✅ **/stats tabs + fleet age chart** — done 2026-11-03 (overview / rankings / origin / registry tabs, age bars with % / count). Write-up: `docs/plan-done.md`. Monthly trend chart added the same day (rollup `stats_by_month`). Cars / All vehicles filter for the trend added the same day (migration `0093`). Shared `components/charts/` reused on /fuel, /road-safety and /wanted.
  - [x] **After deploy (2026-11-03; checked on prod right after the deploy: 0093 is applied, `/api/stats/monthly` has all 24 months with `cars`, the last month's cars total matches the local DB):** migrations `0092_stats_by_month` and `0093_stats_by_month_cars` are applied by the deploy (blue/green safe). 0093 drops and rebuilds the matview `WITH DATA` (about 12 s inside the migration, which takes a lock on the view meanwhile), so no manual refresh is needed. Check the migration step of the deploy run passed and the api health check is green. If the view is ever empty (`{"months":[]}`), run `REFRESH MATERIALIZED VIEW registry.stats_by_month` on the VPS (about 12 s on 24.7M rows); the next `plates` ingest's `refreshStats` also fills it. No `jobs.ts` entry exists for a stats-only refresh.
  - [x] (checked 2026-11-03: first request MISS, second HIT with `s-maxage=21600`, `Age: 0`, so the edge was already fresh; 24 months, every one with `cars`) Purge `/api/stats/monthly` and `/api/stats/origin` at Cloudflare (the edge may hold the old shapes for 6 h). Then `curl -s https://carsua.app/api/stats/monthly`: 24 months, each with a `cars` object; twice, `cf-cache-status` HIT with `s-maxage=21600`.
  - [~] (2026-11-03, Chrome DevTools at phone width 485 px, dark mode, no console errors: `/stats` Cars chip and monthly + age charts, `/wanted` stolen columns + found line, `/road-safety` hour + weekday charts with a solid peak, `/fuel?pt=electric&ptView=years` rows all OK. Still open: **light mode**, a desktop width, and the weekday chart cap added after this check (`TimeSection`, deploy it first)) Prod browser check, light / dark / phone width (hard reload): `/stats` (Cars / All vehicles chips change the bars, Age and Monthly charts look unchanged after the `ColumnChart` / `BarList` refactor), `/wanted` (stolen columns + found line, legend), `/road-safety` (hour and weekday charts: peak solid, axis labels readable on a phone), `/fuel` (adoption-by-year rows). No console errors.
  - [~] (2026-11-03: strip is live, Kyiv 13.6% / Dnipropetrovsk 7.5% / Lviv 6.7% for Plates; still to look at its layout and the Plates / VINs / Rows switch) `/stats?tab=registry&view=map`: the Top 3 regions strip under the map follows the metric chips and stacks on a phone.
  - [ ] Cars figure sanity check: the cars-only monthly total should be in the range of RST's passenger-car numbers for the same month (the point of the filter); note any gap here.
  - [x] (done 2026-11-03, see above) Check `curl -s https://carsua.app/api/stats/monthly` returns 24 months (not `{"months":[]}`) and, twice, `cf-cache-status` HIT with `s-maxage=21600` (no new Cloudflare rule: it is under `/api/stats/*`). If it was fetched empty before the refresh, purge `/api/stats/monthly`.
  - [x] (checked 2026-11-03: `byMakeYear` is served, 102 rows) `/api/stats/origin` now has `byMakeYear`; the edge may serve the old shape for up to 6 h, then the Age chart appears. Purge `/api/stats/origin` to see it at once.
  - [~] (2026-11-03: four tabs, Age and Monthly charts seen; deep links not tried) Open `/stats` in prod (hard reload): the four tabs, the slide animation, the Age and Monthly charts (light, dark, phone width), and a few old deep links (`?dim=brand&highlight=BMW`, `?view=map`, `?weight=truck`, `?highlightModel=VOLKSWAGEN::PASSAT`) land on the right tab. No Zod errors in the console.
  - [x] (checked 2026-11-03: listed) Public OpenAPI doc `/.well-known/openapi.json` lists `/api/stats/monthly` (the prefix `/api/stats` is allowlisted, so no code change is needed).
  - **Next, in this order:**
    1. [x] **Cars-only filter for the trend** - done 2026-11-03: migration `0093_stats_by_month_cars` (rebuilt `WITH DATA`, so no refresh is needed after deploy), `months[].cars`, Cars / All vehicles chips. After deploy: check `/api/stats/monthly` has `cars` per month and purge `/api/stats/monthly` at Cloudflare (the edge may hold the old shape for 6 h).
    2. [x] **Shared chart components, then reuse** - done 2026-11-03: `components/charts/ColumnChart` (SVG columns + optional line; trend, /wanted years, /road-safety hour and weekday) and `BarList` (horizontal rows; age chart, /fuel year adoption). Colors `--age-*`, no API change. Check the four pages in a browser (light, dark, phone width): the /wanted found series is now a line, not paired columns.
    3. [x] **Regions top-3 strip** - done 2026-11-03: `RegionTopStrip` under the /stats map (registry tab, map view), rank / flag / name / share of the country / bar scaled to the leader, from the existing `byRegion` and the chosen metric; no API change. Prod check: it follows the Plates / VINs / Rows chips, looks right in light, dark and at phone width (cards stack).
- ✅ **Realistic vehicle drawings** — done 2026-10-29 (side/top silhouettes with arches, towing diagram, 6 new kind icons; original art, About note). Write-up: `docs/plan-done.md`.
  ✅ Follow-up 2026-10-29: side outlines traced from real side-on photos (`SIDE_PATHS`; source photos not recorded - redraw from catalogue dimensions if a licence question comes up), pickup examples with dimensions. Write-up: `docs/plan-done.md` "Advanced search legend and icons, news page, page width, traced silhouettes".
- ✅ **Advanced search legend + icons, news page colours/skeletons, one page width (`max-w-6xl`)** — done 2026-10-29, see `docs/plan-done.md`.
- ✅ **Share links `/go/<alias>` + `/share` page** (2026-10-30; per-alias previews, client redirect to home with the entry pulsing). Write-up: `docs/plan-done.md` "Share links"; conventions `docs/features-reference.md` "Share links".
- ✅ **Catalog MVP `/cars/:make/:model`** (2026-10-30; top 300 models indexable, 1,697 pages, sitemap index + `sitemap-cars.xml`, injected `#root` block, `db:refresh-catalog`). Live 2026-10-30 (first build on the VPS, Cloudflare rules, prod browser check done). Blocks 1-3 and 5 of `docs/catalog-plan.md` "Next: make the pages usable" are deployed and checked on prod 2026-10-30 (plate/VIN/`/stats` links, `/cars` + `/cars/:make` hubs, breadcrumbs, year/generation/fuel/body chips with generation stats, `Car` JSON-LD, engine line, sitemap 1,029 URLs read by Search Console). Bing is submitted (imported from Search Console), 29 display-name overrides are live, the catalog job timeout is 60 min. Open: check Search Console "Pages", Bing and the `/cars/*` cache hit ratio about 2 weeks after 2026-10-30, then **year pages** (block 4) only when the first 300 pages are indexed. Full done / left list: `docs/catalog-plan.md` "Done and left". Write-up: `docs/plan-done.md` "Model catalog MVP"; conventions `docs/features-reference.md` "Model catalog".
- [x] **Dependency updates, later (owner, 2026-11-01; 5 open Dependabot PRs, 3 days old).** #65 minor-and-patch group (5 updates, CI green): review the diff and merge first. #66 `@nestjs/platform-fastify` 12, #67 `@nestjs/testing` 12, #69 `@nestjs/core` 12 (CI red): close, Nest 12 is pinned until `nestjs-zod` lists `@nestjs/* ^12` (see "Version pins"). #68 `typescript` 6.0.3 (CI green): close, TypeScript stays `~5.9` (see pins). `.github/dependabot.yml` now ignores major bumps of `@nestjs/*` and `typescript`, so they stop coming back; remove those two ignores when the pin is lifted. Also to bump then: the `pnpm audit --prod` findings (moderate `minimatch` to 11.0.1+ and `glob` to 14.0.2+ via `@fastify/static` and others; low `deepmerge`, no patch yet). Done 2026-12-09: 0 open PRs.
- 🟡 **`/api/stats/*` edge cache 6 h (`STATS_CACHE`)** — coded 2026-10-31, deployed and verified on `/api/stats/top` 2026-11-01 (MISS then HIT, `s-maxage=21600`); the browser, timing and cron-lag checks below are still open. Sitemap deliberately unchanged (`/stats?...` views are query variants of one indexed page). Conventions: `docs/features-reference.md` "Agent discovery, edge cache…". **After the api deploy test:**
  - [ ] Deploy run's "Purge Cloudflare cache" step succeeded for the exact URLs (a prefix-purge warning is fine on the free plan).
  - [x] `curl -sI https://carsua.app/api/stats/top` twice: `cache-control` has `s-maxage=21600, stale-while-revalidate=3600`; `cf-cache-status` HIT (checked 2026-11-01; the other stats URLs not repeated).
  - [x] `/api/stats/version` still has no cache header (DYNAMIC) and `/api/fuel/stats` still answers `max-age=300` (HIT), checked 2026-11-01.
  - [~] (2026-11-05: map views and Registry tab seen clean, console empty; EV, imports, origin and weight tabs not all walked) Open `/stats` in prod (hard reload): all views load (map, EV, imports, origin, weight tabs), no Zod errors in the console, Network shows `/api/stats/*` from cache (HIT) on a second load.
  - [~] (2026-11-05: mobile Lighthouse on `/stats` a11y 100, best practices 100, SEO 100, agentic 98; `/api/stats/*` MISS then HIT on monthly, region-brands, region-facets; cold vs warm timings not recorded) Time `/stats` cold vs warm (Lighthouse or DevTools); expect the warm API calls to drop to edge latency.
  - [ ] After the next Tue/Fri cron or ingest: confirm new numbers show within 6 h, or purge `/api/stats*` by hand; note the observed lag here.
- ✅ **Discovery/SEO groundwork** — done 2026-10-30: robots/sitemap purge on deploy, per-page share cards `/og/page/<slug>.png`, IndexNow, catalog Step 1 fold check (catalog MVP is next, see `docs/discovery-plan.md` "Next"). Write-up: `docs/plan-done.md`.
- ✅ **Size drawing blueprint + front view, VIN EU fallback / Asia history links, section share text** — done 2026-10-30. Write-up: `docs/plan-done.md` "Size drawing, VIN fallbacks…"; conventions `docs/features-reference.md` "Blueprint style".
- ✅ **Chip "?" explainers, `?weight=` tab URLs, mobile polish (pinch zoom, photo swipe), "VIN data starts in 2021" note** — done 2026-10-14, see `docs/plan-done.md`.
- ✅ **VIN decode overview + plate-card split** — done 2026-10-02 (tabs, VIN anatomy, equipment map, engine/origin
  cards, grouped details; plate card now has separate _Registration history_ and _VIN decode_ sections) — see
  `docs/plan-done.md`. Open follow-ups:
  - ⏭️ **Skipped 2026-10-31 (owner):** VIN page: headline the current plate (`registry.plate` / `registry.plateInferred`, already returned by
    `/api/vin/:vin`, still unused there); retitle the registry timeline to match `result.historyTitle`.
  - ⏭️ **Skipped 2026-10-31 (owner):** Translate the Raw-tab / detail-row labels (NHTSA variable names) and common values into ua/ru (Raw stays exact English by design).
  - ⏭️ **Skipped 2026-10-31 (owner):** Polish: hide the GVWR class scale for motorcycles (meaningless there); drop the near-duplicate Vehicle Type /
    Body Class chips; Windows renders flag emoji as letters (consider SVG flags); compute the VIN check digit locally
    for non-NHTSA-covered markets.

- ✅ **Side widgets — Bluesky posts + share price** (2026-10-06, `037f7a7` / `7b225cb` / `c8d9950`) — built, see `docs/plan-done.md` ("Side widgets"). **Open:** (a) the share price rides Yahoo's
  _unofficial_ chart endpoint (no key, no SLA, terms unclear) — fine for a side widget, but cache longer / drop it if it ever rate-limits or breaks, and don't build anything on it; (b) `stockCompanies.ts` covers 32 tickers —
  brands without a listed parent (or private groups) simply show nothing; (c) Bluesky shows whatever the keyword search returns (no relevance/spam filter beyond the opt-out label) — judge on real plates; (d) browser-check at
  ≥ 1400 px with the left sidebar open (overlap) and on the VIN / photo-result routes.
- ✅ **Share price section for phones + catalog** (2026-11-01) - `SharePriceSection` (`?section=shares`) on result cards, catalog model pages and an open card on `/cars/:make`; `StockQuote` shared with the desktop left widget. Instruments (preferred / ADR / OTC / second listing) with charts + facts, and a bonds note, added the same day (`/api/stocks/quote`). Write-up: `docs/plan-done.md`. **Open:** market-index chart not built (needs a new multi-ticker endpoint); bond price charts (no free source); the left widget stays main-listing only.
- ✅ **Stock news widget + Social chip, mobile sidebar buttons, viewport-safe info popups, `/install` page, `pnpm tunnel`** (2026-10-13, `ffceeff` … `55a1fcb`) — built, see `docs/plan-done.md` ("Stock news, mobile sidebar…"). **Open:** news rides the same unofficial Yahoo endpoints as the share price (drop the widget if they break).
- ✅ **Skeleton placeholders** for stats pages and homepage stats (2026-10-06, `de0a53c`) and the **About page sources + icons** (`9b974fd`) — built, see `docs/plan-done.md`.
- ✅ **Weight rankings, Stack Exchange + Lemmy community posts, richer "Copy all info" export, WebP brand logos** (2026-10-09, `3f7a596` … `bb9f055`) — built, see `docs/plan-done.md` and `docs/features-reference.md`. **Open:** Stack Exchange / Lemmy are unauthenticated public APIs (rate limits unmeasured — judge on real traffic, drop the widget column if they throttle); weight edges for models with few vehicles are percentile-based, so tiny samples are noisy (per-group floor only); Lighthouse/LCP not yet measured after the perf pass (Phase 4).
- ⏭️ **Feature guide + "What's new" bell** (`/features`-style tour with Playwright screenshots, ua/ru/en) — planned 2026-10-06, **skipped 2026-10-31**: [docs/FEATURES_PLAN.md](docs/FEATURES_PLAN.md). The "What's new" part shipped as the `/releases` page (2026-10-15, no bell). **Conflicts with the
  paid-features route** — see Phase 5 "Stage A".

- ✅ **Wanted (stolen) vehicles** — built 2026-10-15 (`5bed8de`), see above and `docs/plan-done.md` (original design archived there).
- ✅ **Vehicle origin** (flags chip, `?section=origin` timeline, model plants, `/stats` "Where cars come from"; 2026-10-25/26) — built, see `docs/plan-done.md`, `docs/features-reference.md` and [docs/ORIGIN_PLAN.md](docs/ORIGIN_PLAN.md) (open follow-ups listed there).
- ✅ **Cross-links between result-card sections, About features list** (2026-10-15, `6df9280`, `c1951da`) — see `docs/plan-done.md`.
- ✅ **Pre-public secrets audit, production DB-credential guard, first Dependabot round** (2026-10-15) — see `docs/plan-done.md`. **Open:** run
  gitleaks over the full history before flipping the repo public; `@tanstack/react-table` 9 migration (v8 held).

- ⏭️ **Window sticker** (Monroney-style spec label, PDF/print) — idea 2026-10-13, **skipped 2026-10-31**: no demand signal, no new data (MSRP/options unavailable),
  and the PDF export + plate card PNG already cover printing/sharing. If it returns, build only a one-page summary layout on the existing PDF export, not a Monroney page.
  - **Templates:** no free official one to reuse. The US Monroney label is mandated by the Automobile Information
    Disclosure Act (1958) and the EPA fuel-economy label by 40 CFR 600 — specs only, no licensed artwork; the EU has
    the CO₂/fuel label (Directive 1999/94/EC) at the point of sale; Ukraine mandates nothing. So we design our own
    A4/Letter layout (not an "official" label — say so in a footer) and render it with the existing `export-pdf.ts`
    pipeline (lazy, online-only chunk) as a new `ExportFormat`, or a print-styled `/sticker` view.
  - **What we can fill (already in the app):** brand/model/year/generation + hero image & logo, body, colour, fuel,
    engine capacity/power, weight, region and registration history (registry); NHTSA VIN decode (trim, engine,
    transmission, drive, GVWR, plant, safety equipment); RDW specs (EU); VehiclesDB chips; CO₂ score + EPA/EEA fuel
    economy; NHTSA / Euro NCAP / JNCAP ratings; recalls + MOT; value estimate; QR code to the result page.
  - **What we cannot:** original MSRP, option packages and prices (the real Monroney comes from the manufacturer per
    VIN, not NHTSA's free decode) — so it is a "spec label", not a reproduction; no data → omit the block.
  - **Next:** reuse the `ExportReport` sections from `export-report.ts` (single data gatherer) and add a layout that
    maps them to fixed label blocks; decide Letter vs A4 and the three languages.

- 📋 **Link-preview follow-ups** (2026-10-01): (a) e-Ukraine typeface (thedigital.gov.ua/fonts, Dropbox
  download) for the OG cards — blocked on confirming its license (page only says CC BY 4.0 for "content") and
  glyph coverage (ї є ґ) + TTF/OTF files; the site itself stays on the system font stack; (b) test a real
  unfurl through ngrok/prod (Telegram, Facebook debugger) once deployed.

- ✅ **Fuel economy & emissions (CO2 score + icon)** — built 2026-10-02 (EPA + EEA, result-card badge, /fuel stats page); tuning left.
  See "Fuel economy & emissions" below.

- ✅ **Year-aware hero image** (2026-10-02) — Wikimedia Commons search by brand/model/year, per-kind placeholder when
  no photo. Open: pick the default via `WIKI_IMAGE_SOURCE` after A/B comparing `?source=commons|wiki` on real plates.

- ✅ **Background layers** (2026-10-04) — built, see `docs/plan-done.md`. Open: (a) Lviv publishes free GTFS-Realtime vehicle positions
  (`track.ua-gis.com/gtfs/lviv/vehicle_position`, ~11 s; licence unchecked) — an API proxy + lazy Leaflet map would give real moving public
  transport for Львів only; (b) YouTube ISS streams can be retired or embed-blocked — swap ids in `LIVE_STREAMS` (earth / traffic / city, `apps/web/src/lib/live-background.ts`; traffic/city streams added 2026-10-05).

### Visual stats, map logos, cards and quizzes — planned 2026-10-29, steps 1-5 built

**Resume here:** steps 1-3 are built, browser-checked and committed (`bb4f87e`, `45723e8`; write-ups in `docs/plan-done.md` "Overlap fix for step 2" and "Map modes, step 3"; convention `docs/features-reference.md` "Map modes"). Step 4 (plate card PNG) is committed (`daf02cf`, `d3e822f`) and browser-checked 2026-10-29 (card with badge, long model title).
Next: (a) browser-check step 4 (`lib/plate-card.ts`, write-up in plan-done "Plate card PNG"; try a plate with and without a ranking badge, dark/light, phone share sheet); (b) the link-preview `/og/<PLATE>.png` stays the API-rendered card, but now has the region flag (top-right) and `carsua.app` (done 2026-10-29, see plan-done "OG card flag"); (c) step 5 (quiz). `releases.ts` + About lines for map markers, modes and plate card done 2026-10-29 (steps 1-4 deployed to stage). Small follow-ups: model mode shows the logo only (name is in the tooltip); the `/stats` map is online-only.
Setup on a fresh DB: `pnpm install`, `pnpm db:migrate`, `pnpm db:refresh-region-brand-stats` (162 rows, 27 regions), `pnpm db:refresh-region-facet-stats` (434 rows, 27 regions), `pnpm --filter @carplates/shared build` and `pnpm --filter @carplates/db build` (both consumed from `dist/`), then `pnpm dev` (web on the first free port from 5173, API on 3000). Check at `/stats?view=map&logos=1&mode=brand|model|fuel|origin|ev`.

Idea round: put the registry stats on the map and in diagrams, and add small canvas/HTML interactions on top of what already exists
(`StatsMap`, `BrandLogo`, region flags, racer, `renderChartPng`). Routes touched: `/stats` + `/wanted` (shared `StatsMap`), `/` + `/:query`
(card), a new `/play`-style route (quiz; needs `ROUTE_TITLE_KEYS`, `STATIC_PAGES`, sidebar, About, releases).

1. ✅ **Per-region brand rollup + API** (2026-10-29) - `registry.stats_region_brand` (migration 0079; top 5 brands per plate region, folded by
   logo slug, plus the region's fleet), `scripts/src/region-brand-stats.ts` (`db:refresh-region-brand-stats`, in `db:refresh-derived`),
   `GET /api/stats/region-brands`, `regionBrandStatsQuery`. Covered by the existing edge-cache rule (`/api/stats/*`).
2. ✅ **Brand-logo layer on `StatsMap`** (2026-10-29) - `logos` prop, `/stats?view=map&logos=1` checkbox; the biggest brand's logo on a white
   chip at each polygon centroid, sized by the region's fleet share; tooltip lists the top 3 brands. `/wanted` does not pass `logos`.
   Browser-checked 2026-10-29 (dark + light, phone width); overlaps fixed by `spreadLogos` (chips pushed apart, leader line to the centroid). Open: `releases.ts` entry once deployed.
3. ✅ **Map modes** (2026-10-29) - `?logos=1&mode=brand|model|fuel|origin|ev` select on `/stats`; `registry.stats_region_facet` (migration 0080), `region-facet-stats.ts`, `GET /api/stats/region-facets`, `regionFacetStatsQuery`. EV share = electric fleet share from the fuel rows. Open: `releases.ts` / About once deployed.
4. ✅ **Shareable plate card PNG** (2026-10-29, built and browser-checked) - canvas card (plate, brand logo, region flag, year, one fact) through the `renderChartPng` pipeline; button
   on the result card; link previews stay API-side (`apps/api/src/spa/`).
5. ✅ **Games hub `/play` + quizzes** (built 2026-10-29, write-up plan-done "Games hub /play"; region and higher-lower browser-checked, logo quiz / end screen / phone not yet) (decided 2026-10-29: own route `/play`) - a hub listing every game (quizzes, the racer `/race` and `/relax`, later ones) as cards, plus the quiz itself:
   "guess the region from the plate" on `StatsMap`, then logo quiz and higher/lower from `stats/top`. Streak and best score in localStorage first, accounts later.
   Cross links both ways: `/stats` map, `/read/plates`, the result-card region line and the racer banner link to `/play`; the quiz end screen links to `/stats`, `/read/plates`, `/race`
   and a plate lookup; a score can be shared as a picture (`renderPlateCardPng` / `renderChartPng`). New public route checklist: CLAUDE.md (`ROUTE_TITLE_KEYS`, `STATIC_PAGES` ua/ru/en, sidebar, About, releases).
6. ⏳ **Diagrams on `/stats`** - treemap (brand -> model), heatmap (region x fuel / body), year histogram, import-wave line (`/read/imports`),
   stolen-by-year vs. registered share (`/wanted`); hand-rolled SVG + `d3-scale`/`d3-shape`, each a `LazySection`, each with an export `chart` builder.
7. ⏳ **Later** - Sankey (origin -> brand -> fuel), bar-chart race by registration year, collectible region cards, racer "drive Ukraine" route.

### Air-raid alerts: plate-region badge, `alarm` background layer, history page — key received 2026-11-04, steps 1-5 built

Plan, terms, live API findings, rejection path: `docs/alarm-plan.md`. Steps: ✅ poller + `/api/alarms` (deployed and verified on prod 2026-11-04) · ✅ region badge on the plate result · ✅ `/alarms` map page (checked in the browser: full, partial, none, 503) · ✅ `alarm` layer (`BACKGROUND_MODES`, `/relax`; checked in the browser) · ✅ history ingest from the MIT siren dataset (`registry.alarm_history_daily`, migration 0098, seed `alarm-history.csv.gz`; daily refresh cron not built) · ⏳ safety-over-time page next to DTP stats (no "most bombed", no combined score) · ⏳ later: districts, SSE, webhook. ✅ active list with start time / duration + recorder `alarm_events` + today stats (2026-11-04) · ⏳ later: day timeline, average duration per district.

- ✅ `/alarms` views (2026-11-05): `?view=` tabs on the same live map - Cars and regions (fleet chips + region card), Rhythm (alerts vs crashes by hour, today only), Roads (hazard sections as dots + deaths per region), Alerts vs fleet (hours under alert vs EV / diesel share scatter, "correlation, not cause" note); write-up `docs/plan-done.md` "`/alarms` views".
  - [ ] After deploy: look at every `/alarms?view=` tab on prod (`cars`, `rhythm`, `roads`, `fleet`): chips above names, region card numbers, Roads dots, Fleet scatter; Rhythm uses the live recorder, so check the `recordingSince` date is the real recorder start (dev showed 11 December on 5 November = seeded data, not confirmed on prod). Phone (390 px) and forced 503 were checked on dev for Rhythm, Roads and Fleet.
- ⏳ `/alarms` views next: fleet age on the scatter (needs a new region rollup: migration + scripts job + `/data-status` row); Rhythm over many days (a Today / 7 days / 30 days switch on the existing Rhythm tab; multi-day endpoint over `alarm_events` or hourly history rollup); Fleet scatter next to the map (on desktop the map outline is out of view while hovering a dot: sticky panel or chart inside `AlarmMapCard` children). Owner skipped these on 2026-11-05; none needs a new tab.
  - How to add a view: `docs/features-reference.md` "Views / tabs" (`ALARM_VIEWS` + lazy branch in `AlarmsRoute` + `alarms.view.<name>`; reuse `AlarmMapCard` with `overlay` / `onSelectRegion`; **never recolour the alarm fills**; fail closed on 503). Fleet data already exists per region: `/api/stats/region-brands`, `/region-facets` (fuel classes, models, origins), `alarmHistoryQuery`, `roadSafetyRegionsQuery`; hazard points: `roadSafetyHazardsQuery` (lat/lon). Owner decisions: Rhythm = today's alerts only; no combined safer / less safe score; per-capita figures would need a pre-war population denominator (see the Ukrstat item above), so use shares of the fleet, not per-capita, until that is decided.

### War-loss figures + Ukrstat population (losses built 2026-11-05, Ukrstat checked, not built)

Findings and planned shape: `docs/alarm-plan.md` "Research: war-loss figures and Ukrstat data". zsu.gov.ua blocks bots (403); use `russianwarship.rip` (third-party, ~1,700 daily records).

- ✅ Losses (2026-11-05): table, `ingest:losses` backfill, API fetch every 30 min (6 h until 2026-11-06; edge `LOSSES_CACHE` 30 min), `GET /api/losses` (+ `/history`), `LossesSection` on `/alarms`; write-up `docs/plan-done.md` "War-loss figures on `/alarms`".
- ✅ Polish (2026-11-05): infographic + details modal for losses, map zoom/drag, alert type labels, collapsed active list, daily `losses` cron (04:50) + `/data-status` row, About/releases updated.
  - [ ] After deploy: `run-ingest.sh losses` once; add `/api/losses` + `/api/losses/history` to the Cloudflare Cache Rule (verify MISS then HIT); look at `/alarms` on prod.
- ✅ DREAM recovery tab (2026-11-06): `?view=recovery` on `/alarms` (all war stats stay on one route), table `dream_projects` (migration 0102), `ingest:dream` (incremental, cron 05:10, `/data-status` row), `GET /api/dream/summary`, markers by projects / committed funding + region card + "What is DREAM?" popover; ACLED (licence) and shtab.net (no licence) not used; write-up `docs/plan-done.md` "DREAM recovery view on /alarms".
  - [ ] After deploy (DREAM recovery view, 2026-11-06): migration 0102 applied (blue/green safe, new table); run `bash /opt/carsua/compose/run-ingest.sh dream` once with `--full` semantics (first run on an empty table is already a full load, about 15 min); add `/api/dream/summary` to the Cloudflare Cache Rule (`docs/deploy.md`, check MISS then HIT); look at `/alarms?view=recovery` on prod (markers, region card, phone width, light / dark); confirm in writing that DREAM data is CC BY 4.0 if the credit wording should change.
- [ ] Ukrstat (checked 2026-11-05: `REGION` = KATOTTG, latest year **2022** pre-war, Crimea / Sevastopol end 2014; details in `docs/plan-done.md`): decide whether a pre-war denominator is acceptable, then a static population table in `packages/shared` -> `/read/plates` `RegionsSection` + per-100k metric in `AlarmHistorySection`.
- ⏳ Fuel prices from Ukrstat: only if `DF_PRICE_CHANGE_CONSUMER_GOODS_SERVICE` has petrol/diesel items (unchecked).

### Test-drive racer game ("Free test drive" banner) — ✅ built (2026-10-08), follow-ups left

Built: a desktop-only promo banner beside the result card (xl+; a 🎮 circle on lg; eases in 3 s after the card shows) opens a pseudo-3D racer in a modal. Write-up, file map and gotchas: `docs/plan-done.md` "Test-drive racer game".

- ✅ (2026-10-09) Standalone **`/race`** route (no plate; random famous car + hardcoded presets per body type in `lib/racer/presets.ts`; HUD km odometer for the session) — see `docs/features-reference.md` "Test-drive racer".
- ✅ (2026-10-28) **Mini-map** of the generated road (rotating top-down radar, curves/trees/traffic from the engine) — `docs/features-reference.md` "Test-drive racer". [ ] Ideas left: real OSM scenery along the map (forest/village sprites from real data), hills strip, a destination/route mode.
- ✅ (2026-10-11) **Full screen + mobile virtual buttons** — built, needs real-device testing (`docs/plan-done.md` "Test-drive racer game"). [ ] Still open: tilt steering, landscape lock, lower default resolution on touch — `docs/GAME_PLAN.md`.
- [ ] Optional **music**: the original's track is licensed to that project only (Lucky Lion Studios) — not reusable. A CC0/CC-BY loop would be a separate lazy download (~1-3 MB) behind the sound toggle, with a credit line in the modal.
- ✅ Credits (javascript-racer, Kenney, and the CC BY 4.0 Sketchfab authors: animanyarty, MaG80, JUFF, mk2design, snafuj, Houdini1561, Han66st, cgart.com) are in `about.source.racer` (plus the Pixabay background track "Pixel Song #8" by freesound_community, 2026-12-13).
- ✅ Models (2026-10-08): sedan, hatch, sport, SUV, pickup, van and bus are now CC-BY Sketchfab renders; the owner's other candidates were rejected for licence (CC BY-NC / "Sketchfab Standard") or because the body can't be tinted — see docs/plan-done.md "Racer art pass".
- ✅ Start settings: scenery, backdrop, lanes, traffic and resolution are random on every opening; the HUD lap/last/best readout is hidden (speed only).
- [ ] **Art-pass leftovers** (details: docs/plan-done.md "Racer art pass"): (a) delete the unused Kenney `van.webp`, `van-l/-r.webp` and their `-mask` files from `lib/racer/assets/` once `pnpm dev` is stopped (Windows holds them open; keep `van-gmc*`); (b) verify in the game: moto steering direction, the per-category top speed, the sunset/night/winter washes on all four backdrops (bus, sedan, hatch, sport, SUV, pickup and van steering/plates are verified); (c) more models from the owner (tractor, tow truck, a better motorbike, a replacement for the Kenney garbage truck; taxi/police/ambulance/fire done 2026-10-12 with siren + horn): GLB, CC0 or CC-BY (never CC BY-NC / "Sketchfab Standard"), closed rear, separate body material; (d) roadside trees/signs are still generated; (e) tune bus/moto size and plate rects; (f) the backdrop ridges are mirrored, so the centre peak is symmetric — more photos or a wider crop would fix it; (g) the banner appears 3 s after the card (xl+ only) — confirm that is what the owner meant.
- [ ] Remember the sound choice and the last settings in localStorage (today: sound off every open; settings only via the share link).
- [ ] Touch/mobile controls — deliberately out of scope (desktop only, keyboard).
- [ ] Track variety / a second track, ghost of the best lap, a local top-N lap table.
- [ ] Count game opens in `app.usage_events` (new kind in `ROUTE_KINDS` + `USAGE_KINDS` + the `admin.stats.kind.*` i18n keys) to see whether the banner earns its space.

#### Racer multiplayer (plan 2026-12-03)

Online lobby with random names and avatars, challenge + accept, a versus car-select screen, and a race on a shared road where cars bump each other. Own WebSocket gateway on the VPS (Nest + Redis), limits in `env.ts`. Plan: [docs/race-multiplayer-plan.md](docs/race-multiplayer-plan.md).

- [x] Owner: generated avatars in Fooocus (67 portraits in `C:\Fooocus\...\outputs\2026-12-03`, raws kept outside the repo)
- [x] Convert the avatars (`scripts/racer-render/avatars.mjs` with `sharp`, WebP 96 / 192 px): 48 picked, top-biased crop, 572 KB total (2026-12-13). Still to do in step 2: `AVATAR_COUNT = 48` in `race.ts`, precache like the flags, About credit line "avatars generated with Fooocus"
- [x] Step 1: seeded random generator + equal physics (`lib/racer/rng.ts`, `Racer.setMatch(seed)`; 2026-12-13). Engine-level tests with a canvas stub now exist (`lib/racer/engine.match.test.ts`; a same-seed-same-road comparison is still not among them)
- [x] Step 2a (2026-12-13): shared + pure logic, with unit tests: `packages/shared/src/race.ts` (message Zod schemas, limits, `AVATAR_COUNT = 48`), `names.ts` (~200 nicknames, ua/ru/en), lobby / room / challenge services on an injectable store (limits, idle kick, challenge expiry + cooldown, name + least-used avatar assignment, resume token)
- [x] Step 2b (2026-12-13): Nest gateway `apps/api/src/race/` (`@nestjs/websockets` + `@nestjs/platform-ws` 11.2.12, `WsAdapter` in `main.ts`, path `/api/race/ws`, ping 25 s, 30 msg/s cap, per-IP cap 3 + 10 new/min via the throttler), `RedisRaceStore` + `RedisRaceBus` (pub/sub for blue/green, sweep lock), `RACE_*` limits in `env.ts`, metrics (`GET /api/admin/race` + a log line a minute), avatars precache glob + About credit; tests: gateway (fake socket + timers), wiring (real `ws`), Redis int test + a CI `redis` service. No admin metrics tab yet
- [x] Step 3 (2026-12-13): versus screen + online player list, web only: Multiplayer button, `use-race-lobby-actions.ts` (socket, resume, ping, back-off, kick / error codes), `RaceVersusScreen` / `RaceCarGrid` / `RaceLobbyList` / `RaceChallengeCard` (+ idle card, notice), `raceVs` i18n pack (ua / ru / en), avatars with `?no-inline`; tests with a fake WebSocket. **Not deployed**; a matched race only shows the opponent (racing is step 4)
- [x] (2026-12-13, deployed; owner played with two real players on prod) After deploy of 3 (needs 2b live + CSP `connect-src wss:`): two browsers join, challenge, accept / decline / expire, lobby-full message, avatars load from the precache offline-first (`assets/avatar-*.webp` in the service worker)
- [x] Step 4 (2026-12-13): racing with the opponent, **not deployed**: engine match mode (`Racer.setMatch(seed, {slot, link, opponent, greenAt})`, `oppState`, `oppHit`, `endMatch`; held at the line, state 10 Hz, extrapolated opponent car, bump rules, finish / wreck forfeit), `use-race-match-actions.ts`, `RaceMatchOverlay` (VS splash 3 s, 3-2-1, GO, gap in metres, leave) + `RaceResultCard` (winner, time, bumps, Rematch through the normal challenge, Back to lobby), `start.now` for the clock offset, tests (reducer, hook, overlay, engine with a canvas stub). Not yet checked: two real browsers on a throttled network (plan "Verification" manual list)
- [x] Two-browser check in Playwright (2026-12-13): `e2e/tests/race-multiplayer.spec.ts` (join, challenge, accept, race, rematch, leave, drop < 5 s resumes, gone > 10 s = DNF) with `RACE_FINISH_KM` / `start.finishKm`; found + fixed the stuck "GO!" overlay. Ram and idle kick: unit tests only
- [x] CSP `connect-src` has `wss://carsua.app` (Caddyfile; ships with the next Caddy reload)
- [x] (2026-12-13, deployed; a two-player race works on prod, ram / lag cases not yet checked by hand) After deploy of 4: two browsers race (same road, ram from behind and from the side, finish, rematch, leave mid-race, drop the network < 5 s and > 10 s, blue/green deploy during a race)
- [x] (2026-12-13, deployed; the socket works through Cloudflare, two players joined) After deploy of 2b (safe to ship alone: no UI uses it, no new env/secret): smoke the socket through Cloudflare (`wscat -c wss://carsua.app/api/race/ws`, send `{"t":"hello","car":null}` -> `welcome` + `lobby`; 4th tab from one IP -> `ip-limit`), check `GET /api/admin/race` and the `race online=…` log line in Loki, check `redis-cli keys 'race:*'` is empty after the socket closes + 5 s
- [ ] (2026-12-13: deployed, Caddy / `TRUST_PROXY` work, two players race; still open: small `race:load-test` against prod) After deploy: reload Caddy (`docker exec` / the usual Caddy reload; the new `connect-src wss://carsua.app`), re-run `race:load-test` against staging (Step 5b result), set `TRUST_PROXY` correctly in prod, then tune the limits from `GET /api/admin/race` / the log line (an admin tab for it is optional)
- [x] Ramming (side, rear-end) and the idle kick driven in two real browsers (2026-12-13): fixed `SIDE_Z` 40 -> 100, a parked player now forfeits after `raceIdleMs` (it used to be only the 10 min cap), the green light compensates half the ping round trip; e2e cases added
- [x] 300-socket load test `scripts/src/race-load-test.ts` run locally (300 sockets, 50 races, RSS 244 MB, ping p95 20 ms; docs/race-multiplayer-plan.md "Step 5b result"); limits unchanged
- [x] With 250 ms of lag a side contact was missed on both screens (2026-12-13): the opponent was dead-reckoned at constant speed (150 units behind when both floor it) and `touchOpponent` only ran when the car stood in our road segment. Fixed in `engine.ts` (constant-acceleration extrapolation, segment-independent check), engine tests added; known limit: the uplink delay of the opponent is not removed (the server stamps `at` on arrival), so the lagged player's own screen is the one that reports the contact
- [ ] Optional: same-seed-same-road engine test, admin tab for `GET /api/admin/race`, traffic drift check between the two screens
- [x] Step 4 resends `start` after a `resume` during a race (`RoomService.resend`, called from the gateway `hello`; 2026-12-13)

### Wikimedia hero-image cache in Postgres + pre-warm — ✅ built and fully pre-warmed (2026-10-06); small tail left

Pre-warm finished over every model (steps 1-7 done 2026-10-05/06; table 112,398 rows, seed CSV `scripts/seed-data/wiki-images.csv.gz`
2.0 MB); **62.8% of registered cars have a photo**. The result-card hero now loads through the photo-only
`GET /api/wiki/image` (stored row → live fallback → per-kind placeholder) and the Wikipedia text loads only when its section
is opened. Design, schema, runbook, run log and the endpoint write-up are in `docs/plan-done.md` ("Wikimedia hero-image cache
in Postgres + pre-warm").
**Alias passes + coverage 62.8% → 99.1% (2026-10-09 … 10):** done — run log in `docs/plan-done.md` ("Wikimedia hero-image cache … alias passes").
**Origin label + "Update photo" + RAF-2203 alias (2026-10-12):** ✅ (`docs/plan-done.md`); refresh endpoint is unauthenticated — gate before a public deploy; add a RAF case to `wikiAliases.test.ts`.
**КРАЗ trucks (2026-10-11):** ✅ `--all-kinds` + KrAZ alias + `ru` lead edition — 64 of 118 КРАЗ groups have a photo (`docs/plan-done.md`). Other truck brands: see the 2026-10-13 line below (ГАЗ/ЗИЛ/ПАЗ/УАЗ/MAN/Mercedes vans done); МАЗ, КамАЗ, Renault, DAF, Volvo, Scania, Iveco, Mercedes trucks, trailer makers still to do.
**Soviet trucks + MAN + Mercedes vans (2026-10-13):** ✅ new `wikiSearchName` aliases (ГАЗ 51/52/53/66/69/21/24/3307/3110 + Gazelle 3302 family, ЗИЛ, ПАЗ, УАЗ-452, MAN TGX/TGS/TGA/TGL/TGM + L2000/F2000, Mercedes 4xx/6xx/8xx → Vario); re-scraped with `--aliased --all-kinds --min-cars 1 --brand X`, seed CSV re-exported (131,243 rows, 2.5 MB). Write-up in `docs/plan-done.md` ("Wiki photo aliases for trucks"). Biggest gaps left by cars: Mercedes trucks, Renault, DAF, Schmitz / Krone trailers, КамАЗ, Volvo, МАЗ, Iveco, Scania.
**Left (all optional):** (1) ~~resume `--aliased`, `--retry-failed`, export~~ done; (2) spot-check matches visually on real plates (Niva, Priora, Sens, Gazelle, Geely MK, Mercedes 200/230 → E-Class, UAZ 469 — needs plates from the user); (3) remaining `not_found` tail: Geely JL7162 / FE-2, Honda M-NV, СКС RDS-02РП, Fiat Grande Punto / Doblo Panorama, Kia Optima, Renault Taliant, ZAZ T13010 / TF69 (verify Chance), trim words ("307 xs 2.0 e", "pajero wgn 3.2 did") — each model < 300 cars; (4) check the offline `wiki` cap (200 entities) is enough now that every result fetches the photo. Ideas not done:
search by normalized name for odd spellings ("118 i" → "118i"); non-Latin article titles (zh/ja/ko) are mostly rejected by
the "title mentions the model" guard; a Wikidata `P18` query could replace the lead-image stage.

### Wiki photo colour filter - steps 1-6 done (2026-11-06), candidates / strip / rollout next

Plan and handoff: `docs/wiki-recolor-plan.md`. Table `registry.wiki_image_paint` (migration 0101), `/api/wiki/recolor` + `/api/wiki/paint/:id.webp`, shared `applyPaint`.

- [x] Deployed 2026-11-07 (migration 0101, Cloudflare rule, nightly job); masks loaded on the VPS 2026-11-08.
- [ ] Check the filter in a browser on a real plate on carsua.app (canvas aligned with the photo, pill toggles, credit says "modified: colour").
- [ ] Steps 7-9: candidate photos, thumbnail row, rollout (scan job, `/data-status` row, gallery review).

### Car reviews, videos, 3D & 360° — mostly shipped (2026-10-03 → 05); open items below

**Shipped** (details, findings and measurements in `docs/plan-done.md`, "Car reviews, videos, owner stories, press, 3D & 360°"):
infocar catalog + owner reviews, infocar videos (3,739), e-drive owner posts (62.6k), TopGear UK (1,032), itc.ua/mezha.ua test drives
(~310), Sketchfab 3D (7.8k) and CarShow360 360° (1,393) — all as committed CSV seeds loaded by `pnpm ingest:ratings:csv`.

**Open checks (nothing blocks them; do in a browser / with the registry query):**

- Browser pass over the whole reviews toggle: ВС6743РН (Kia Ceed 2012) and ВС4170МІ (BMW 328, 2013) for infocar; КА4845ІО (RAV4 2017)
  should show only 2015-2018 videos; Kia Sportage / BMW X5 / Mercedes for TopGear; ITC/Mezha row layout, logos, UA/RU/EN chips;
  a Kia Ceed II plate shows only 2012-2017 e-drive posts; the 360° modal (galleries without an interior view are untested).
- Measure and record: e-drive posts per brand and share of registry (brand, model) pairs with ≥1 post; TopGear coverage vs. infocar
  (expect lower: UK catalog); press/360° hit rates over the top 400 pairs. infocar match rate was measured 2026-10-03 (brand-page-only
  fallbacks 856k → 441k of ~12.2M rows over the top 800 pairs; remaining misses are mostly outside the catalog — per-model aliases are the next lever).
- carshow360: robots allow it but the origin is slow/flaky and ToS for embedding is unchecked — consider asking permission; `--enrich` not run.
- Small additions not done: AutoTrader UK search link (link only; the site is behind a Cloudflare challenge — never fetch it); an optional
  "search YouTube for this car" link in the Videos section (requested 2026-10-05, scope unconfirmed); YouTube Data API enrichment of
  the infocar videos (views, videos not on `/video/`; `GOOGLE_API_KEY` is in `apps/api/.env`, untested).
- Periodic refresh = re-run the ingest and re-export the CSV (new e-drive/TopGear items are rare; a `--since` shortcut could page only to the first known item).

**Further text sources (not started).** Checked 2026-10-02/03 (robots.txt + one page each):

| Source                                 | Lang                     | Access                                                                                                                                                                             | Role                                                       |
| -------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| infocar.ua `/test-drive/`, `/reviews/` | uk                       | open; no `/*?`, `/forum/`, `/search.html`; no sitemap → crawl brand pages. URL has brand/model                                                                                     | primary editorial                                          |
| avtoporadnyk.com.ua                    | uk                       | open, sitemap, model-tagged                                                                                                                                                        | editorial                                                  |
| auto-blog.com.ua                       | uk/ru                    | open, WP REST `/wp-json/wp/v2/posts`; filter to "огляди" category                                                                                                                  | editorial (low yield)                                      |
| nv.ua test-drive                       | uk                       | robots OK + sitemaps, but fetch got 403                                                                                                                                            | optional, skip if bot-walled                               |
| driver.top                             | uk                       | robots fully open, sitemap. **UGC social network** (`/car/ID`, `/exp/ID` posts, car profiles with engine/gearbox) — owner posts, not editorial reviews; some features premium-only | owner experience; check what `/exp/` really contains first |
| drive2.ru                              | **ru** (tag `lang='ru'`) | **robots.txt blocks every bot except Google/Bing/Yandex/Twitter/DDG/archive, incl. ClaudeBot/GPTBot; catch-all disallow**                                                          | **gated — see below**                                      |
| autoarmor.com.ua                       | —                        | shop reviews, not cars                                                                                                                                                             | dropped                                                    |

**drive2 gate (decision needed):** the owner logbooks are the best owner content,
but the site explicitly disallows our crawler; scraping it would go against its
rules and we won't evade them (UA spoofing, proxies). Options, in order:
(1) **link-only**: curated `drive2.ru/cars/<brand>/<model>/` URL per make/model,
tagged RU, no fetching — zero risk, ships in MVP; (2) ask drive2 for written
permission / an API or partnership, then add an adapter; (3) never: bypass.

**Step 2a — infocar video crawl ✅ (2026-10-04) and YouTube fallback ✅ (ingest 2026-10-05, lookup 2026-10-07, runs finished 2026-10-11):** 3,739 infocar videos + 2,320 YouTube videos for gap models; top-400 pairs 96.8 % covered. The no-video model list, tiers and the day-by-day run log are in `docs/plan-done.md` ("infocar video crawl and YouTube fallback — run log").

**Remaining (YouTube fallback) — the design, trial, language cascade, title filter and quota notes moved to `docs/plan-done.md`
("YouTube fallback for models with no infocar video — design, trial and build notes"):**

1. ✅ _done 2026-10-11_ — **Finish the runs:** ≥ 5,000 tier finished 2026-10-07 (Day 3), ≥ 1,000 tier finished 2026-10-11 (Day 7). `--min-cars 500` is deferred (≈ 9+ days for few, older-model videos).
2. **Generation/year matching** — _partly done 2026-10-11:_ a title year that falls inside a catalog generation now requires the car to be in that generation too (`videoLookup`, replaces the flat ±3 window); _generation words done 2026-10-12:_ a single standalone Wikipedia generation code in the title (`MK1`, `Mk 2`, `B8`; codes with a letter and a digit only, ambiguous titles ignored) pins the span (`titleGenerationSpan`, `ReviewsService` passes `GenerationsService.locate().list` for the fallback); **deliberately parked (2026-10-12):** year-less titles without a code (≈ 74% of rows) only get the publish-date ranking hint (e.g. Fusion 2008 lists a 2026 video first); coverage is already 88.5% of top-400 triples. If revisited: year from the video description (not stored today), or engine/body words matched against the Wikipedia specs. Original scope: parse a year or generation word (`MK1`, `Mk2`, `B`, `3`, `X`) from the title and map it to a generation
   year range via the infocar version catalog (as `videoLookup` does for infocar videos), else store the title year.
3. ✅ _done 2026-10-07_ — **`videoLookup` integration + UI label** — `youtube_videos` as a second source after the infocar ones (dedupe by `youtube_id`, infocar
   first, `MAX_VIDEOS` still caps the section), labelled as YouTube search results rather than infocar picks.
4. ✅ _done 2026-10-12_ — **Verify** (the "Done when" below) and measure again (via `/api/reviews`, dev API, DB with the Day 7 CSV: top-400 (brand, model) pairs **96.8%** with ≥1 video, 98.7% of their registrations (was 74.1%); top-400 (brand, model, year) triples **88.5%** with ≥1 video, 89.3% of their registrations; Lanos, Touran, Fusion, Lancer and Doblo each return 5–6 videos; RAV4 2017 returns the infocar video). Original wording: share of the top-400 pairs with ≥1 video (was 74.1% of registrations), share of
   lookups with a year-matched video.

_Done when:_ the no-video models in the Step 2a list (Lanos, Touran, Fusion, Lancer, Doblo, Laguna, Omega, ВАЗ 2107…)
show ≥1 video in the UI, the browser check (КА4845ІО RAV4 → 2015–2018 videos; a Lanos / Touran plate → videos) passes,
and the CSV is committed.

**Step 2d — Auto news (RSS): ✅ v1 built (2026-10-05)** — details, the source-verification table and the original plan are in
`docs/plan-done.md` ("Auto news (RSS)"). `pnpm ingest:news` (feeds in `scripts/news-sources.json`), `registry.news_items`, `GET /api/news`, homepage
`NewsTicker`, result-card 📰 News section (last) and a desktop-only scroll-in `NewsWidget`. **/news archive built 2026-10-06** (`c04716c`; write-up in
`docs/plan-done.md`, "Auto news archive"): paged list with outlet chips, date sort and title search, linked from the sidebar and the ticker. **Open:**

- **Schedule it:** cron on the VPS (Phase 4), daily per `docs/SCHEDULE.md`. Not part of `ingest:all`.
- **Measure** (the plan's step 7): items/day per source, % tagged with a make / model, and for the top-50 registry (brand, model) pairs how many have ≥1 news
  item in 30/180 days — the DB has had one manual run so far.
- **English sources added 2026-10-05:** Car and Driver, Motor1, Carscoops (news + reviews) — verified, see the table in `docs/plan-done.md`. Open: the Ukrainian UI sends `lang=uk` so it never shows them; decide whether English items should appear for uk/ru users, and re-measure tag rates after a few days.
- **More sources:** topgir.com.ua added 2026-10-09 (`docs/plan-done.md`, "topgir.com.ua feed"); still to check: auto.ria.com/news, autocentre.ua, avtoradnyk, nv.ua/auto (robots first, then categories, then a tagger run on the real items).
- **Backfill** beyond the feed windows: `news.infocar.ua` paging — not RSS.
- [x] mezha.ua RSS disabled (2026-11-28): Cloudflare challenges the VPS IP (see `docs/plan-done.md` source table); chip, seed rows and DB rows removed, the ingest now drops rows of any disabled source
  - [ ] After deploy: `pnpm ingest:news` once on the VPS (log shows `N from disabled sources`)
  - [ ] Optional: ask mezha.ua to allowlist the VPS IP / user agent `carsua.app-ingest/1.0`, then set `enabled: true`
  - [ ] Check `ingest:press` (mezha.ua HTML, same VPS) in the job logs / `/data-status`; if it is challenged too, decide whether to hide the mezha press links and the About entry
- **Hot / News toggle** (the original design's `kind='hot'`: ≤7 days AND (model match OR new-models source)) — not built; the News section lists model then make news.
- Tagger limits seen: "Stellantis" resolves to Peugeot, "ID.4 and ID.5 → ID.Tiguan" to the Tiguan; brands outside the infocar catalog (Alpine) stay untagged.
- Browser-check the widget/section at tablet and phone widths (only desktop was checked); with the left sidebar open at ~1400 px the widget may overlap the card.
- Browser-check `/news` (chips, search, paging, shared URL, ua/ru/en) — built 2026-10-06, not verified in a browser by the author of this note.

**Step 2f — Brand YouTube channel videos: ✅ built (2026-10-06)** — design, discovery results and rejected options are in `docs/plan-done.md` ("Brand YouTube channel videos").
`pnpm ingest:social` polls 54 official channels (50 makes + 4 parent groups, `SOCIAL_CHANNELS` in `packages/shared/src/socialChannels.ts`) via their public RSS feeds
(no key, no quota) into `registry.social_posts`; `GET /api/social?brand=`; shown in the result card's **Videos** section as an "Official channel" strip under the infocar model
videos, with a Make / Group toggle where a make has a parent group. **Open:**

- **Schedule it:** daily (`docs/SCHEDULE.md`); until a scheduler exists, run it by hand on every other environment (the strip is empty before the first run). Not part of `ingest:all`.
- **Coverage gaps (feeds were empty or stale on 2026-10-06):** Land Rover, Triumph, Kawasaki, DS, Dacia (own channel; Renault Group still covers it), Volkswagen Group, JLR (last upload 2023);
  no Stellantis channel found. Re-check from time to time, and add makes outside the table (e.g. Chery, Suzuki, Škoda-group sub-brands) after verifying the channel title with `ingest:social -- --dry-run`.
- **Regional channels:** Citroën uses Citroën do Brasil, Hyundai/Kia/Mazda/INFINITI the US channels — no active global channel was found. Ukrainian channels exist for Toyota
  (`UCj4tEdLmxjWXemSLOLu4XLg`), Škoda (`UCBAruWiHKmPN2RerZZVhMnA`) and Renault (`UCKDogp5MchjxMrJRr4EBWbA`) but are not added; decide whether to prefer a Ukrainian channel per UI language.
- **Not verified in a browser:** the Make / Group toggle, playing a channel video in the modal, narrow widths, ru/en labels (only the Audi plate КА6336СК was checked: 6 model videos + 8 Audi channel videos).
- Group-channel videos are corporate news, not model content — consider showing the Group tab only when the make channel is empty, or dropping it.
- The left gutter (1400 px+) is free again: a first "brand videos" side panel was built and removed the same day in favour of the Videos section; other left-hand widgets are to be discussed.

**Step 3 — infocar motorcycles (`moto.infocar.ua`), same ingest family, after Steps 1-2**

Same site family and robots.txt (checked 2026-10-03: disallows `/*?`, `/forum/`, `/account/`,
`/new_export/`, `/code_`, `BuBiNG` blocked; no crawl-delay, no sitemap), so the same polite
fetcher/cache/parser infrastructure applies. Structure differs from the car tree
(first look only — **verify against raw HTML**):

- Brands `/{brand}/` — 80+ (Suzuki, BMW, Honda, Ducati, Yamaha, Kawasaki, Harley-Davidson, KTM …).
- Models `/{brand}/{model}_{id}/` — **the model id is in the URL**, so URLs can't be built from a
  name; read them from the brand pages. Models show a production year range (2002–2023 seen),
  a review count and a star rating. There is no separate "version" level seen yet (check).
- Owner reviews `/{brand}/{model}_{id}/reviews/`; test drives under `/tests/`; videos on the site
  (YouTube embeds — same join-by-`youtube_id` idea as Step 2); news on `news.infocar.ua` (skip).
- Same rules: facts + links only (names, year ranges, review count/avg rating, URLs, video
  ids) — no review text/authors; never crawl `?` URLs.

Build deltas vs Steps 1-2:

- Add `vehicle_type` (`car`|`moto`) to `infocar_versions` / `car_videos` (or a parallel
  `moto_*` table if the model/version shape stays too different — decide after the first
  crawl); a moto row has `model_id` from the URL and year range at model level.
- **Matching is the real work**: the registry's motorcycle rows (`kind`, see
  `vehicleKind.ts`) carry free-text brand/model, and `brandLogo.ts`'s slug table is
  cars/trucks only ("does not cover motorcycle-only marques"). Needs its own moto brand alias
  list (Yamaha, Kawasaki, Harley-Davidson, KTM, Ducati …, Cyrillic/Latin spellings) — build it
  from the infocar moto brand list + the registry's distinct moto brands. Measure how many
  registry moto rows match before building UI.
- UI: show the "Reviews & test drives" block only when `resolveVehicleKind` says moto and a
  match exists, linking to the moto model page / reviews.
- Cost: 80+ brands + a few hundred models ≈ a few hundred requests (≈ 5-10 min at 1 req/s,
  unmeasured).

**YouTube env note (applies to any script using `GOOGLE_API_KEY`):**

- Env: `GOOGLE_API_KEY`. Only `apps/api` loads `.env` (`tsx watch --env-file-if-exists=.env`);
  `scripts/` run plain `tsx src/<file>.ts` and load none. So the video ingest script's
  `package.json` entry must pass `--env-file-if-exists=../apps/api/.env` (cwd is `scripts/`
  under `pnpm --filter`), read the key with a Zod-checked, scripts-local env read, and exit
  with a clear message when it is absent (the key is optional — see ordering below). The key
  is server/script-side only; never ship it to `apps/web`, never log it, never put it in a
  URL that gets logged or cached (`?key=` goes in the request only; redact on errors).

Open questions: driver.top `/exp/` content quality and ToS; drive2 permission route; whether to show owner posts (driver.top) in the same block as editorial reviews or a separate tab.

### Fuel economy & emissions (CO2) — built (2026-10-02), tuning left

**Shipped:** one `registry.fuel_economy` table for every source (`source`, `cycle`, `powertrain` columns): EPA
(fueleconomy.gov zip, 50k rows) + EEA (EU, WLTP from 2018/19, NEDC before; 2010-2025, ~221k rows — the EEA DiscoData SQL
endpoint groups ~10M registrations a year server-side to ~10-25k groups, so no multi-GB download; the 2023 table name
is probed). 118 MB in Postgres, 4 MB gz committed CSV. Matching (`packages/shared/src/fuelMatch.ts`, one code path for
the API and the stats script): same make, model prefix either way, nearest year within +/-3, powertrain from the registry
fuel combo, engine capacity +/-12%, one source per estimate (EEA before EPA on ties). `GET /api/fuel` + `CO2Badge` in a
collapsed "Show emissions" section on the result card; `GET /api/fuel/stats` + `/fuel` page backed by `registry.stats_fuel`
(`pnpm db:refresh-fuel-stats`). **Coverage: 66% of registered passenger cars** (EPA alone ~37%; EEA from 2015 only ~51%).
**Left / ideas:** the score cap (`CO2_SCORE_MAX_G_KM` = 300) is untuned — EPA numbers read high, EU WLTP low, so the
scale should be tuned once; cars built before ~2007 can only match US-spec EPA rows (artificial cliff on the /fuel
by-year chart) — an EEA-independent older source (UK VCA, NRCan) would fix it; VinResult has no emissions section;
Soviet/Daewoo/ZAZ models have no source at all; reference links live in `CO2Badge.helpers.ts`.
**Also shipped 2026-10-02** (details in `docs/plan-done.md`): WLTP/EEA/EPA explainer, expandable cleanest/dirtiest
lists, `/api/stats` split into `/top` + `/field/:dimension`, fuel/crash-test ranking chips on the result card, `/safety`
combined crash-rating page.

**Refresh cadence:** manual/annual (EPA ~2x/year, EEA once a year, no cron); `export:fuel:csv`, then commit the gz CSV. Sources, design and full cadence notes: `docs/plan-done.md`.

### VehiclesDB cross-market data — ✅ built (2026-10-07), small follow-ups left

Catalog (`registry.vdb_models`, CC BY 4.0), shared matcher, `GET /api/vdb` + `/api/vdb/stats`, result-card chips (UA-only, also sold
in, popularity band, rare elsewhere, "?" popover with all 15 countries), `/stats` Markets panel, About credit. **Coverage: 92.6% of
passenger cars** (models with a catalog entry). Full write-up: `docs/plan-done.md` "VehiclesDB cross-market data"; status, gaps, matching
rules and refresh rules: `docs/DATASETS_PLAN.md`. **Built since (2026-10-08):** cross-make alias chip, one decimal for <1% shares, "approximate match" note
for prefix matches, the full 108-pair plate-region table (stage A), motorcycle/truck/bus matching + per-class `/stats` (stage B) — see
`docs/plan-done.md`. **Left:** the `plates/ua.yml` cross-check of `normalizePlate`/`regions.ts`; the gor3a/autoevolution specs source
stays blocked (they want to see the public app first). **Gate before deploy (Phase 4):** every external dataset
needs its licence/permission recorded and attribution on About (VehiclesDB done).

- [ ] **Open data round 3 (OBFCM real-world fuel + Traficom Finland)** — steps in `docs/REAL_WORLD_DATA_PLAN.md`. R0 (verify files) ✅ 2026-12-15 (both sources confirmed, CC BY 4.0; OBFCM table = new `registry.fuel_real_world`). R1 (Traficom ingest) ✅ 2026-12-15: `registry.fi_vehicle_stats` (migration 0117, 21,373 groups, seed `fi-vehicle-stats.csv.gz`), UA match rate 77.9 % at n>=10. R2 (OBFCM ingest) ✅ 2026-12-15: `registry.fuel_real_world` (migration 0118, 3,569 groups, seed `fuel-real-world.csv.gz`), UA coverage 49.0 % of passenger cars (56.2 % of 2019-2024). R3 (API) ✅ 2026-12-15: `realWorld` block on `/api/fuel`, new `/api/fi-stats` (mileage by age, still on the road, colour/body/gearbox shares, spec fallback), contracts `fuelReal.ts` / `fi.ts`, offline group `fi-stats`; checked on a petrol, a diesel, a PHEV and a 2005 car. R4 (result card) ✅ 2026-12-15: real-world fuel block + cost calculator, "Typical mileage (Finland)" block, Traficom spec fallback, CO2Badge gap line, About credits, v2.1919. R5 (catalog, compare, rankings, `/fuel`, `/stats`) ✅ 2026-12-15: per-year OBFCM table + Finnish mileage on model pages, compare rows, thirsty / longest-living boards, gap by fuel and brand, PHEV electric share, Finnish fuel mix and fleet age vs Ukraine, v2.1920. R6 (extras, partial) ✅ 2026-12-15: `/data-status` rows, SCHEDULE cadence, public API + MCP + AI chat tool for real-world fuel (fun cards and semantic-search chunks left, see `docs/REAL_WORLD_DATA_PLAN.md` R6).
  - [x] After deploy (R1-R3) ✅ 2026-12-15 (seeds loaded on the VPS: 21,373 + 3,569 rows; both Cache Rules extended and verified MISS then HIT; `/api/fuel/real-world/overview` 7.7M vehicles, `/api/fi-stats/overview` 2.65M cars; two per-model URLs kept an empty cached answer up to 24 h, expires by itself): `bash /opt/carsua/compose/run-ingest.sh traficom-seed` then `obfcm-seed` on the VPS (no pnpm there; needs the deploy-ingest run of the commit with the new jobs first; fills `fi_vehicle_stats` and `fuel_real_world`; migrations 0117/0118 are applied by the deploy), then check `/api/fi-stats?brand=TOYOTA&model=COROLLA&year=2015&fuel=БЕНЗИН` and `/api/fuel?make=BMW&model=330E%20XDRIVE&year=2022` return `match` / `realWorld`; `/api/fi-stats` and `/api/fuel/real-world*` are now public API paths: add them to the Cloudflare Cache Rule (`docs/deploy.md`) and republish the MCP Registry entry only if the tool list changes (it did not: `catalog_model` just carries `realWorldFuel`).
  - [x] R6b ✅ 2026-12-15: real-world + Finnish facts in the catalog chunks (`ai:index` dev, golden 34/34), shareable stat cards (`components/stat-card/`), release note v2.1924, About / `/mcp` wording. Write-up: plan-done "R6 extras". Owner: Cloudflare Cache Rule above.
  - [x] After deploy (R6b) ai-index ✅ 2026-12-15: `bash /opt/carsua/compose/run-ingest.sh ai-index` on the VPS (1,119 chunks embedded, corpus 19,733); the chat answers "real consumption Toyota Corolla / Yaris hybrid" with the `real_world_fuel` tool.
  - [ ] After deploy (R6b): click "Save as image" on a prod result card (real vs label) and on the Finnish mileage block.
  - [ ] R4 follow-ups (gearbox colon done in R5): ~~check the placeholder fuel prices~~ done 2026-12-15 (`DEFAULT_PRICES` = petrol 78, diesel 91, LPG 58 UAH/l, 15 UAH/kWh, minfin.com.ua averages; no price feed, refresh by hand about twice a year); see the Traficom spec fallback live once (RDW miss + Traficom hit, only unit-tested so far); verify Traficom gearbox codes before showing a word for them (1 manual, 2 automatic, 3 CVT are guesses, `docs/REAL_WORLD_DATA_PLAN.md` R1).
  - [ ] After deploy (R4): on prod open `СЕ8752ЕК`, `АХ8878ІР`, `СЕ9016ЕС` and a car without data: "Реальна витрата" under Викиди, "Типовий пробіг (Фінляндія)" block, no raw i18n keys in ru/en, About lists Traficom + OBFCM, the footer shows v2.1919 or newer.

### Open-data round 2 — recalls, complaints, specs, MOT faults, EV data — **licences verified 2026-10-07; RDW specs built 2026-10-08, rest not started**

- ✅ Stage K leftovers, K-M4 → K-M7 (motorcycles, buses, curated seed; 2026-10-12) — all done; the step log moved to `docs/plan-done.md` ("Stage K-M leftovers log"). Counts at close: generations 1,213 / wikispecs 1,206.

**Built:** ✅ /stats, /fuel, /safety section explanations + sources, collapse-all button on plate/VIN pages only (2026-10-11; `docs/plan-done.md` "/stats, /fuel, /safety explanations"). Spec rankings (power / engine / height / length / fuel tank) + section skeletons (2026-10-11; `docs/plan-done.md` "Spec rankings + section skeletons"). Stage K follow-ups (2026-10-12; `wikiSpecs` in the card bundle, engine/chassis code split, stale alias notes; ✅ engine vs chassis codes stored separately (gearbox words and trailing hyphens dropped); `docs/plan-done.md` "Stage K follow-ups"). Wikipedia generation specs (stage K, 2026-10-11; engines per generation, drive, gap dimensions; `docs/plan-done.md` "Generation specs from Wikipedia"). Car generations (stage I, 2026-10-11; `docs/plan-done.md` "Car generations"). Transport Canada recalls with no US twin (stage H, cut down; `docs/plan-done.md` "Canada recalls"). RDW specs (the "Specs" block, stages C/C2/C3 + regroup) — `docs/plan-done.md` "RDW specs (EU / NL)". RDW recalls (stage D) and C4
(estimated value) are built (2026-10-09); stage M (model alias unification, M1–M3) is built (2026-10-10; M4 stats grouping built too — `docs/plan-done.md` "Model alias unification"); stage E (Open EV Data, "Electric" block) is built too (2026-10-09; the upstream data is frozen at 2020); stage F (NHTSA recalls + owner complaints, live API + cache, merged into the Recalls block) is built too (2026-10-10; `docs/DATASETS_PLAN.md` "Stage F — done"); ✅ stage G (UK MOT "Common faults": fail / advisory rates by mileage from DVSA 2021–2023, lazy section `faults`, 64 MB of tables, 3.2 MB seed) is built (2026-10-10; `docs/plan-done.md` "UK MOT Common faults"). Details, licences, URLs, caveats and the skip list:
`docs/DATASETS_PLAN.md` ("Round 2"). Buildable (all free, own tables, each a
removable card block, credit on About): **RDW** registered vehicles (CC0; "Specs") + RDW recalls (CC0), **NHTSA** recalls +
complaints (public domain, live API like `api/safety`), **UK MOT** (OGL v3; "Common faults", years 2019 + 2021–25 loaded ✅ — Stage G2 in `docs/DATASETS_PLAN.md`), **Transport
Canada** recalls (OGL-Canada, low priority), **Open EV Data** (MIT; "Electric" block). Order: RDW -> NHTSA -> EV -> Canada -> MOT. **Refresh cadences** (RDW specs 6 mo, RDW recalls monthly, NHTSA live + cache
7/30 d, MOT yearly, Canada quarterly, EV quarterly) are in `docs/DATASETS_PLAN.md`; **each source's ingest, seed, refresh command and
`docs/SCHEDULE.md` entry are implemented only when its card block is built** — nothing ahead of the feature.
Recalls are model-level and market-labelled, never "your car has a recall"; this revisits the 2026-09-24 park in "Phase 3+ —
recalls" above (open owner call: NHTSA recalls or RDW/EU only). **Skipped:** Eurostat (country totals only), ANCAP / Latin NCAP /
ASEAN NCAP (no licence/permission), Kaggle sets, DVSA recalls API. Wikidata deferred. data.gov.ua is a separate session.
**Stage J (other countries' open data: KBA, DataVic, MLIT, Korea) — ⏸ skipped for now (owner, 2026-10-13); research found nothing worth building (country-level totals add little to a result card, DataVic has no model year, MLIT/Korea have no confirmed open data), revisit only if asked;** short licence re-check and findings in `docs/DATASETS_PLAN.md` "Stage J".

### Car dimensions (automobiledimension.com) — **waiting for the owner's permission (asked 2026-10-07)**

Source: `automobiledimension.com/<make>-car-dimensions.html` (per brand: model, year, thumbnail, L×W×H mm, boot dm³, fuel
icons) -> `/model/<make>/<model>` detail pages (width incl. mirrors), `/previous/<make>` for older generations. No API.
robots.txt allows everything, but **Terms and Privacy (`/terms-privacy.html`) forbid** commercial use/public exhibition and
"inclusion, in whole or in part, on other websites … without prior authorization"; linking is allowed with attribution.
So showing their data/images (hotlinked or re-hosted) needs written permission. **Message sent via their contact form
(≤283 chars) — blocked until they answer; do not build before that.**

- **If they agree:** crawler `scripts/src/dimensions.ts` like `ingest:infocar` (1 req/s, robots-aware, HTML cached, `--brand`/
  `--limit`/`--dry-run`/`--refresh`) -> `registry.car_dimensions` (make, model, generation/year, length, width, width with
  mirrors, height, boot, `source_url`, `image_url`) + `:csv`/`export:*:csv` seed; match to registry models like press/infocar;
  "Dimensions" block + thumbnail on the result card with credit and a link to their full page (images stored as the owner
  allows). ~1.5-3k pages, ~30-60 min cold.
- **If only a link/credit is allowed:** store just `source_url` per model, no facts/images.
- **If no / no reply:** drop it; alternative = Wikidata/Wikipedia infobox dimensions (CC) like the Wikimedia hero photos.

### Data insights: holding time, theft rate, VIN flags, auction prices — **planned 2026-12-13, steps 0-6 built, next step 7 + deploy (2026-12-14)**

Plan and steps: `docs/data-insights-plan.md` (no new route; model pages, `/stats`, `/wanted`, `/auctions`, result card).

- [x] After the first full local `db:refresh-ownership-stats`: spot-check 3 models of `stats_ownership` against raw SQL (step 2). ✅ 2026-12-13: 3 325 rows as of 2026-08-30; Lada 2107 raw SQL 11 042 tenures / median 446 d / 4 946 flips vs stored 11 014 / 448 / 4 927.
- [x] ✅ 2026-12-15: first load done on the VPS, 22:10-ALL-DONE overnight, ~62 s per ownership page (log `~/derived.log`, `/tmp/derived.log` was left by the first attempt and not writable); 571 flagged VINs (multi_plate 26, wmi_brand 51, year_char 496). After deploy (deployed 2026-12-14, migrations 0114-0116 applied; the three rollups were EMPTY on prod right after: `asOf: null`): first load of `stats_ownership`, `stats_theft`, `vin_flags` on the VPS. `run-ingest.sh theft-stats` only does theft; ownership and VIN flags have no job, so run the three scripts in turn, see `docs/deploy.md` "Data insights first load" (first attempt 17:45-21:00 UTC was stopped: the old `ownership-stats` query seq-scanned half the registry per page, ~20 h projected; query fixed and verified locally 2026-12-14 (same rows; fold made order-independent), needs `deploy-ingest`, then rerun; plan B there). Then check `/wanted` ranking and one model page (step 3).
- [x] Step 4 (VIN flags) verified locally 2026-12-14: spot-checked 3 VINs per flag against raw SQL, tests added.
- [x] Decide the `multi_plate` key (model 3 104 / make 897 / catalog make 26 VINs, see `docs/data-insights-plan.md` step 4 notes), edit `vin-flags.ts`, re-run `pnpm db:refresh-vin-flags`.
- [x] Step 5 (auction prices) built 2026-12-14: `GET /api/auctions/prices`, `/auctions` panel, model-page block (no migration).
- [x] Step 5 browser check of the `/auctions` panel (2026-12-14, dark, ua: 6 637 lots, median 62 566 UAH, top-20 models link to the catalog).
- [x] Step 5 leftovers (2026-12-14): model page browser-checked (light + dark, ua/ru/en), calibration note against C4 in `docs/data-insights-plan.md` (lots 20-40 % under the EU estimate at 8-12 y).
- [x] Step 6 wiring in the repo (2026-12-14): public doc, MCP tools `ownership_stats` / `theft_stats` / `auction_prices`, purge list, deploy.md rule text.
- [x] After deploy (2026-12-14): `"/api/wanted/theft"` and `"/api/auctions/prices"` added to the live Cloudflare "Cache API rollups" rule; `/api/auctions/prices?make=toyota&model=camry` MISS then HIT (Age 2, 4). MCP Registry re-published as `app.carsua/carsua` 1.1.0 (10 tools, description 99 chars: the registry caps it at 100).
- [x] ✅ 2026-12-15: `asOf` set on all three endpoints, MISS then HIT on `/api/wanted/theft?make=toyota&model=camry` (Age 3, 6); the first requests were already MISS with data. After the first load finishes: purge the edge copies of the EMPTY answers (`/api/wanted/theft?make=toyota&model=camry`, `/api/stats/ownership`, `/api/stats/vin-flags`; the `/api/stats/` prefix rule cached `asOf: null` for up to 6 h), then verify MISS then HIT on `/api/wanted/theft?make=toyota&model=camry`.
- [x] ✅ 2026-12-15: chip "Увага: дані VIN" shown on all three VINs, /stats Origin "VIN consistency" 26 of 7 917 837 / 51 of 3 781 497. After deploy: migration 0116 applied (done), `vin_flags` filled by the first load above, check the chip on a flagged VIN (local examples: `1C6SRFFT2KN620221` / KA0701HB multi_plate, `JF1000DB7P1003474` wmi_brand, `1A8GYB1536Y107253` year_char) and the `/stats` Origin tab totals (step 4).
- [x] ✅ 2026-12-15 (`infra/vps/spot-check-insights.sql`: octavia, camry, golf VPS rollup = local rollup, raw within 0.2 %; theft fleet exact; all flag totals = vin_flags; browser checks all fine). After the first load: spot-check 3 models of `stats_ownership` and `stats_theft` on the VPS against raw SQL; browser checks: `/wanted` ranking, `/stats` Ownership + Origin tabs, `/auctions` panel, `/cars/toyota/camry`.
- [ ] Idea (not built): the site chat (`apps/api/src/chat/chat-tools.ts`, 6 tools) has no tool for ownership, theft or auction prices, only MCP has them; so "how many cars were stolen in Kyiv last year" gets "no data" in the chat (and the theft rollup is per model, not per city or year anyway). Add `theft_stats` / `ownership_stats` / `auction_prices` to the chat, and reword the `/mcp` example question.

### Ideas from the carVertical report — **researched 2026-11-09 from screenshots, nothing started**

**Policy:** reuse the _shape_ of the report (summary cards, timeline, scales), never their data, wording or photos. Their damage, past-sale photos, odometer and
owner records come from paid insurer / police / dealer databases we do not have; everything below is built from data we already store.

- [x] **1. Report-style summary strip at the top of the result card** (best value for effort). carVertical opens with 8 small cards, each "Attention" / "No problems found" / no data.
      Ours from existing data: wanted (wanted check), last registration operation + registry status, crash-test stars (6 sources), CO2 / fuel badge, auction and debtor flags (SETAM / Prozorro), recalls count.
      Where: a new `ResultSummary.tsx` in `apps/web/src/components/`, rendered at the top of `ResultCard.tsx`; reuse each section's own query so nothing new is fetched; keep "no data" visibly different from "no problems".
      Wording rule as for MOT: never "this car is fine", only "nothing found in <source> on <date>".
      ✅ 2026-11-09: built as `ResultSummary.tsx` + `use-result-summary.ts`, see `docs/plan-done.md` "Result summary strip".
- [ ] **2. "Typical mileage for this model and age" + odometer sanity check.** carVertical draws the car's mileage against a typical-for-model line. We have pooled UK MOT mileage bands per model (`mot_stats`, see "UK MOT Common faults" in `docs/features-reference.md`).
      Where: a card in the MOT section (or the summary strip) with a typical band by age; an optional input "seller says N km" -> "below / within / above the typical range in UK inspections of this model". localStorage only, nothing sent.
      Caveats: UK market, model level, bands with < `MOT_MIN_BAND_TESTS` stay "not enough data".
- [ ] **3. One timeline per car.** carVertical's "Chronology" lists 8 dated events. Merge what we already have per plate / VIN: registry operation date, wanted record and found-wanted history (`stolen.in.ua`), SETAM / Prozorro lots, recalls by model year.
      Where: a lazy `VehicleTimeline` section (`LazySection`, add its id to `sections` + `lib/share-section.ts`); pure merge helper in `helpers.ts` with a test; dates are what the source says, no guessing.
- [ ] **4. CO2 class bar.** A 0 to 225+ g/km scale with a class badge (A to G, EU WLTP bands) next to the fuel badge, from `registry.fuel_economy` (EPA / EEA). Where: the existing fuel badge popover and `/fuel`. Check the band edges against the EU label rules before shipping.
- [ ] **5. Depreciation curve with a "best time to sell" hint.** carVertical forecasts price by age. Ours would build on the value estimate (Belastingdienst BPM depreciation table) and the age of the car. **Check first:** listing prices from CarAPIS may only be shown to our own users and cached for days (About, `carapis`), so do not aggregate them into statistics.
- [ ] **6. Trust counters on the home page.** carVertical shows "330M records, 1000 sources, 48 countries". Ours from `/data-status` and `/stats`: registry rows, number of sources, number of countries with data. Where: a one-line strip on the home page, loaded lazily, cached with the stats endpoints.
- [ ] **7. Technical-inspection card.** carVertical shows "TO passed 04.2022, Poland". We only link out to the MVS HSC OTK protocol today; keep it a link-out unless an open dataset appears.
- ⏳ **Not reusable (needs paid or private data):** damage diagram and repair-cost estimate, photos from past sales, odometer rollback verdict, ownership changes, taxi / rental / police checks (no open Ukrainian dataset known, not researched), factory option codes (no open decoder; NHTSA is US only).
- **Gaps the page already lists** (`OUR_GAPS`): encumbrance check, registration history, owner count, accident history, odometer, history abroad, past sale ads, plate photo gallery (ties to the Platesmania item), commercial use, own listings.

### Spec-page ideas from carsized.com / autosize.org — **researched 2026-10-10, nothing started**

**Policy: do not scrape or reuse either site.** carsized.com robots.txt blocks only `/cdn-cgi/` (plus Meta crawlers); its terms
could not be fetched. autosize.org answers 403 to bots (bot protection) and its footer says "© 2026 AutoSize. All rights reserved".
Their photos, 0-1000 ratings, "who it suits" texts and compiled tables are theirs; the underlying facts (dimensions, fuel use,
recalls, NCAP stars) come from public sources we already use. Everything below is built from our own / open data. Owner decisions
(2026-10-10): ~~no multi-car compare / duel / overlay (skipped)~~ **reversed 2026-10-29: compare is planned, after the
catalog pages** (see "Car compare" below); no contact with the site owners.

**Group 1 — own data, new UI (no new source)**

- Single-car **dimension callouts** over the hero photo (length / width / height / clearance lines, like the AutoSize hero) from RDW
  Specs; no second car.
- **Fits my garage / parking bay** check: user enters a space (stored per account or localStorage), card shows pass/fail from RDW width
  (+ mirrors if known) and length.
- **Running-cost line**: consumption (RDW/EPA) x current UA fuel price; reuse C4 customs + NBU currencies. Fuel-price source TBD.
- **Ukrainian cost items to verify**: OSAGO category by engine volume, luxury-car tax (price/age thresholds), road-tax-free band.
  Each needs an official source read first; hide when unsure.
- **Rule-based "Who it suits"** sentence generated from our numbers (length, boot, seats, power, 0-100), translated via i18n keys.
  Our own template text, never AutoSize's wording.
- **Engine/trim table** (RDW variants grouped by engine: kW/hp, torque, 0-100, top speed, Euro class, CO2, gearbox, drive, L/100 km,
  MPG) as a collapsible block; tyre-size column only if a verified source appears.
- **Fleet context** (already unique to us): units in UA, regions, colours, years; **import-market view** (EU / US / JP share via
  registry + VehiclesDB markets); **variants actually sold in UA** from registrations.
- **Segment-peer list** — a mini-compare; do it with "Car compare" below.

**Group 2 — Euro NCAP (already ingested; improvements only)**

- State: `scripts/src/euroncap.ts` scrapes euroncap.com (sitemap discovery, 1 req/1.5 s, identifying UA, robots-aware) into
  `registry.euroncap_ratings`, committed as `euroncap-ratings.csv.gz`. **No licence/terms review is recorded** for it (the round-2
  sources each got one). **Terms read 2026-10-10 (`docs/DATASETS_PLAN.md` "Euro NCAP terms"): not cleared** — content is copyrighted,
  commercial reproduction "not authorised", prior permission needed for text and multimedia. **Before deploy: stars + percentages +
  source link only; drop images/videos/logos and copied wording unless Euro NCAP permits.**
- Ideas: stars + the four percentages (adult / child / vulnerable road users / safety assist) in the spec summary; test year and
  protocol badge ("2012 results, older protocol — not comparable to current stars"); link every star line to the source page.

**Group 3 — more open sources (already in DATASETS_PLAN, order unchanged)**

- NHTSA recalls + complaints (stage F, owner call pending), UK MOT "common faults" (OGL, 2019 + 2021–25 loaded), Transport Canada recalls
  (low), RDW recall refresh. Maybe: other national open registers (Norway, Sweden, Estonia, Latvia) as an RDW cross-check for models
  RDW lacks; **each needs a licence read before use**.

**Group 4 — Wikidata (CC0)** _(kept separate from Wikipedia and Commons)_

- Generation list via P179 "part of series" + P155/P156 previous/next; ua/ru labels from sitelinks (stage I, step 1).
- Predecessor / successor model links, production start/end (only ~58 of 943 generation items have dates), body type, platform,
  manufacturer, country of origin, assembly plants.
- Stable `wikidata_id` as a join key for generations, photos and links across the other sources.
- P18 (image) and Commons-category pointers for the Group 6 photo work.

**Group 5 — Wikipedia text + infobox (CC BY-SA; facts only, credit + link)**

- Generation fallback when Wikidata has no items: prefix search ("BMW 3 Series (") and main-article **section headings**
  ("Third generation (J12; 2021)") give number, code and start year (stage I, steps 2-3).
- `{{Infobox automobile}}`: production / model years, body styles, platform, **dimensions, wheelbase, kerb weight, engines,
  transmissions** — a free fallback for models RDW lacks, and the "if no" alternative already noted under automobiledimension.com.
  Parsing traps: regional production years, `<ref>`, nested templates.
- Localised article titles (ua/ru) and the existing wiki text/summary on the card; facelift and regional articles as flagged rows.
- Per-model **"also sold as"** (badge-engineered twins) from infobox / disambiguation lines — complements VehiclesDB aliases.

**Group 6 — Wikimedia Commons (per-file licences; credit author + licence)**

- **Generation-specific photos**: file names carry the code (XV40, JD); pick by the car's year (stage I UI idea). Extends the
  existing wiki-images pipeline and `wiki-images-coverage.ts`.
- Side-profile / front-three-quarter selection for the dimension-callout hero (Group 1), with a licence + author field per image.
- Colour variants, interior and engine-bay photos for an optional gallery; a background-removal pass for cut-outs only if the
  licence allows derivatives (CC BY-SA = share-alike, check before storing edited copies).
- Coverage report: which (brand, model, generation) pairs have no usable photo, to drive manual picks.

**Suggested order:** Group 2 licence check (small, unblocks honest credits) -> stage I (Groups 4+5 core) -> Group 6 generation photos ->
Group 1 dimension callouts + garage-fit -> Group 3 (existing order). Owner says "go" per item.

### To discuss / research

- [ ] **Backlog from the rules audit (2026-12-18, not now):** (1) MCP `outputSchema` + `structuredContent` on the stats tools (`mcp-builder` skill); (2) the ~280 `explicit-function-return-type` + 35 import-order warnings in apps/web (`pnpm lint` warns, 0 errors); (3) keyset pagination for `news` / `auctions` if they grow.

- [x] **RU/BY/Baltic car databases and СТО repair data (researched 2026-10-31, nothing to build)** - cats.parts is a BMW/Mini-only shop catalog (no API, no licence); no free open dataset for Russian/Belarusian cars (7zap/ilcats = browse-only, scraping ruled out); Baltic inspection data (LV CSDD, LT TRANSEKSTA, EE Transpordiamet) has no usable VIN; СТО data (labor times, torque, parts cross-refs) is paid (TecDoc, MOTOR, Autodata). Only built: NHTSA/RDW/CA recalls + complaints on the VIN page ✅. Open idea: generic OBD DTC code lookup page (not started). Write-up: `docs/plan-done.md` "RU/BY/Baltic data and СТО research".

- [ ] **Driver assist + CarPlay / Android Auto** — researched 2026-10-28, not started. Owner says "go" per step. **Step 1 ✅ 2026-10-28** (ASSISTS extended, SAE level, US-spec footnote, shareable plate-card section with explainer; see features-reference "VIN page" > Driver assists). **Step 2 ✅ 2026-10-28** (EU GSR2 baseline by model year, `vin/gsr2.ts`; seen working on Porsche Taycan 2023 НС0500YС). Steps 3-4 ✅ 2026-10-28 (owner closed the remaining polish 2026-10-31, nothing open). Polish (decided): the NHTSA chips (US spec, ✓) and the EU baseline chips (dashed) can look contradictory on one card (e.g. a US-decoded Taycan) - add a separator line ("above: decoded equipment; below: what EU law required") and/or hide baseline chips whose system already shows ✓. Polish ✅ (divider + note on top). ADDW and pedestrian/cyclist AEB rows ✅ (second GSR2 stage). VIN page baseline ✅ (`VinTypicalEuBaseline`, inside "Typical model data", only when the NL register knows the model). Step 4 link-out ✅ (`VinSmartphoneLinks`; curated CSV not built).
      **Legal (verified 2026-10-28): do NOT scrape Apple's CarPlay list or Google's Android Auto page.** Apple site terms ban
      "page-scrape / robot / spider" and copying (robots.txt is open, the ToS still applies); Google terms ban scraping content
      "that doesn't belong to you"; EU database right covers the compilation even though single facts are free. No open dataset
      and no Wikidata property exists. Allowed: link-out, or a hand-written table from manufacturer pages (same rules as
      `wikispecs-curated.csv`: facts only, one citation per row, nothing copied). Not legal advice; ask a lawyer before any scrape. - [ ] **Step 1 — NHTSA vPIC ADAS chips (do first, no new source).** The VIN decode already gives `vinFields`
      (`Map<name, value>`, see `SteeringChip` in `ResultCard.tsx` / `VinResult.tsx`). First check what a real decode returns:
      call `GetVehicleVariableList` and decode ~10 VINs (US 2018+, EU, Tesla, pre-2015) to see which ADAS variables are
      filled (expected: Adaptive Cruise Control, Lane Departure Warning, Lane Keeping, Lane Centering, Forward Collision
      Warning, Automatic Emergency Braking, Blind Spot Warning, SAE automation level). Then a `DriverAssistChip`/section in
      `components/vin/` with `helpers.ts` parsing (values are "Standard" / "Optional" / "Not Applicable" / empty), hidden when
      nothing is filled, "standard vs optional" wording and a footnote that it is the US-market spec. If the data comes via
      the API instead, the contract goes in its own file with `.nullable().optional()`. i18n ua/ru/en, About source line,
      `releases.ts` entry. Never say "has autopilot": only SAE level + listed systems. - [x] **Step 2 (done 2026-10-28) — EU baseline by first-registration date (GSR2).** For EU/RDW cars, derive "mandatory since" systems (AEB,
      lane keeping, intelligent speed assistance, driver drowsiness) from the first-registration date: new types from
      2022-07, all new cars from 2024-07. Label it a legal baseline, not the car's equipment. Verify the exact dates from the
      EU regulation (2019/2144) text before coding. - [x] **Step 3 (optional) — Tesla (done 2026-10-28, `teslaHardware`).** Only if the decode names Tesla: "Autopilot hardware" chip, no FSD claim (software
      subscription, no public source). - [x] **Step 4 (done 2026-10-28, `VinSmartphoneLinks`) — CarPlay / Android Auto.** Link-out "Check CarPlay / Android Auto support" to Apple's and
      Google's own pages (like the AUTO.RIA link-out). A curated CSV of the top ~50 models only if the owner wants it, built
      by hand from manufacturer pages, with a citation per row. - **Worth it?** Step 1 yes (cheap, accurate per VIN). Step 2 yes (cheap, honest). Steps 3-4 only if time. Full
      scraped database: no.

- ✅ robots `Allow: /api/catalog/` deployed 2026-11-19 (live-checked). Live test: `/cars/bmw/x1?lang=ru` passes, `/cars/honda/civic?lang=en` and `/news` still Soft 404, so the block was not the only cause (the pages render from a client `/api/catalog` fetch; on failure/slow they show an error card or skeleton). Do **not** click Validate Fix on Soft 404 until the next two items are deployed and the live test is green.
- ✅ (code done 2026-11-19, deploy api + web) **Catalog pages without the client fetch (Soft 404 root fix):** embed the model/make/index data as JSON in the injected HTML (`<script type="application/json">`, `catalogPageOf` in `spa.controller.ts`) and use it as `initialData` of `catalogModelQuery` / make / makes queries (Zod-parsed, `catalog` contracts live in their own file or stay `.nullable().optional()`). Result: real h1/content on first render, no skeleton. Web change: bump `releases.ts`.
  - [ ] After deploy (owner): URL Inspection > Test live URL on `/cars/honda/civic?lang=en` and `/news`; only when green, Validate Fix on Soft 404.
- ✅ (code done 2026-11-19, deploy api) **`/news` noindex + out of the sitemap:** third-party headlines, thin. Add a `NOINDEX` set (known page, `noindex`, no `alternates`, excluded from `sitemapPaths`) in `apps/api/src/spa/`, keep `/api/news*` blocked in robots, tests in `sitemap.test.ts` / `meta.test.ts`, note in `features-reference.md` "Sitemap, robots". `/play?game=region` alternate is intentional, do not validate.
- [ ] **Search Console re-check (about 2026-11-20)**: Soft 404 validation (started 2026-11-09; the 83 URLs were a one-off bad render, live test of `/cars/honda` is clean) passed or which URLs failed; indexed count against 527 (2026-11-06); "Duplicate, Google chose different canonical" for `/read/*?lang=en` gone after the keyword-first English titles (deployed with the api). Noindex 283 / redirect 3 (http, www) are intentional, do not validate. Then decide on the year pages below.

- [ ] **Model catalog year pages `/cars/:make/:model/:year`** (block 4) — model and make pages are live (see the ✅ catalog entry above); year pages wait for Search Console to index the first 300 pages (check about 2026-11-13). Plate-free model pages
      (registry stats + the existing model-level sections) as indexable SEO slugs; needs a canonical make/model taxonomy
      (registry models are trim-level) and TS-built rollup tables, not a matview. Full write-up: [docs/catalog-plan.md](docs/catalog-plan.md).
      Discovery checklist around it (Search Console, IndexNow, outreach, Reddit draft): [docs/discovery-plan.md](docs/discovery-plan.md).
- [ ] **Telegram bot** (plate or VIN in, short answer + link to the carsua.app page out; idea 2026-11-01, build only after the audience check in
      [docs/discovery-plan.md](docs/discovery-plan.md) "Social channels"). Plan: `apps/api/src/telegram/` (webhook controller without logic,
      Zod-validated update, service with explicit `@Inject` reusing `plate.service` / `vin.service` and `normalizePlate`, never re-implement plate logic);
      env `TELEGRAM_BOT_TOKEN` + `TELEGRAM_WEBHOOK_SECRET` in `env.ts`, `deploy-api.yml`, `docs/deploy.md`; `@Throttle` on the webhook plus a per-user
      limit; reply language from `language_code` (ua/ru/en); rows with `plate = null` resolve by VIN; honest "not found" with a site link; no owner
      personal data. Tests: update parsing and reply formatting. Owner creates the bot in @BotFather. Estimate about 1 day for text replies.
- [ ] **Compare two vehicles `/compare`** — **phase 1 (core) done 2026-10-30** (route, plate/VIN/model resolver, mirrored pruned table, coverage strip, chips); phase 2 done 2026-10-30 (adds ranges, stars, CO2 scale, price / MOT curves, generations timeline, fit verdicts, PNG; open: depreciation and registrations curves); phase 3 export core done (`CompareExportButton`; open: pictures and the new blocks in docx/pdf); phase 4 client side done (tray, slot B suggestions, saved comparisons; **2026-11-06: queue persisted in localStorage with an add / remove + Compare chip on plate, VIN, favourites and history, Latin share links, link preview + OG card for a pair**; open: indexable pairs, `GET /api/compare`, `/read` embeds). Exactly 2 vehicles;
      input per slot = plate, VIN or model ref (so any vehicle we hold data for, not only catalog models). Mirrored table that hides rows
      with no data on either side, radars (fixed scales, only axes both cars have), mirrored/dumbbell/share bars, depreciation and MOT curves,
      size blueprint overlay, generated difference sentences, export like "Copy all info", "Compare" chip on the plate/VIN card and catalog
      page (slot A prefilled). Phases: (1) core, (2) visuals, (3) export, (4) tray / suggestions / saved / indexable pairs.
      Full plan: [docs/compare-plan.md](docs/compare-plan.md). Also covers the segment-peer list and a `/read/sizes` overlay embed.
- ✅ **Shareable photo-search links** — done 2026-11-02 (signed-in users share a plate photo as a private 7-day link; faces blurred server-side, R2 storage, My shares in `/profile`, viewer at `/<plate>?p=<token>`). Write-up: `docs/plan-done.md` "Shareable photo-search links". Manual setup (bucket, token, secrets, ALPR redeploy): `docs/deploy.md` "Shared photo links".
- ✅ **Shared photos v2 (S1-S7, done 2026-11-02)** — steps, each shippable alone; everything new is lazy (inside `SharePhotoDialog` / `SharesSection` chunks, in PWA `globIgnores`), loaded only when the user opens Share:
  - ✅ **S1** admin cap 50 (`shareMaxActive(role)`), limit error names the max + links to `/profile#shares`, "My shared photos" link after the link is copied.
  - ✅ **S2** profile thumbnails in `SharesSection` from `GET /api/shares/:id/preview` (owner-only, `private, max-age<=300`, works on any device); click opens the lazy `PhotoZoomDialog` with prev/next.
  - ✅ **S3** share dialog: the preview is a button with a zoom icon that opens the lazy `PhotoZoomDialog` (`raised`, z-60) over the dialog; plate boxes toggle with the 🏷 button.
  - ✅ **S4** (code) `og:image:width/height` from new `shared_photos.width/height` (migration 0089), image throttle 120/min; deploy.md has a curl check for the Cloudflare/429 causes. **Still to do by hand:** run that check on production against the link that showed the wiki image.
  - ✅ **S5** `removed` ({ facesBlurred, originalSize, storedSize }, migration 0090, from the ALPR `X-Faces-Blurred` header + sharp sizes) in the create response and `GET /api/shares`; `ShareRemovedList` in the dialog and (collapsed) in My shared photos; metadata and file name lines are always shown.
  - ✅ **S6** the share preview outlines the parsed plates (`PhotoPlateBoxes`, per-plate colours, plate text label, 🏷 toggle); My shared photos returns `candidates` so the zoom there shows them too.
  - ✅ **S7** manual blur editor in the Share dialog (option A: the unblurred upload is kept privately as `shares/<id>.orig` until confirm / cancel / close, sweep every 15 min for anything older than 60 min, 8-day bucket rule as backstop). Lazy `PhotoBlurEditor` (brush size, add / erase blur, undo / redo, Save); `POST /api/shares/:id/retouch` re-renders on the server from the original (auto face blur, then the strokes in order), same object key and token; `DELETE /api/shares/:id/original` on confirm. Migration 0091. Details: `docs/plan-done.md` "Shared photos v2", features-reference.md "Shared photo links", privacy note in deploy.md.
- ✅ **Photo viewer prev/next, share-link polish, catalog skeletons** — done 2026-11-02. Write-up: `docs/plan-done.md` "Photo viewer, share-link polish, catalog skeletons".
- **Show key "test drive" facts for a looked-up car** — surface curated
  specs/review highlights (not just registry fields) for the car's
  make/model/year. Needs a data source: is there a free API, or does this
  require licensing/curating content ourselves?
- **Auth with Google** — Phase 5 already specs Passport Google OAuth; open
  question is scope beyond syncing history/favorites to the cloud — what
  else should be account-gated (cross-device sync, data export, change
  alerts on a saved plate/VIN)? One answer since 2026-11-01: creating a
  shared photo link (see plan-done.md "Shareable photo-search links").
- **Use more of the NHTSA vPIC decoder surface — researched, nothing left worth adding (2026-09-24)** —
  full endpoint catalog enumerated from `vpic.nhtsa.dot.gov/api/`: Decode
  (`DecodeVin`, `DecodeVinValues` flat, `DecodeVinExtended`,
  `DecodeVinValuesExtended`, `DecodeWMI`, `DecodeVINValuesBatch`), Manufacturer
  (`GetAllManufacturers`, `GetManufacturerDetails/{id}`,
  `GetWMIsForManufacturer/{id}`), Make (`GetAllMakes`,
  `GetMakeForManufacturer`, `GetMakesForManufacturerAndYear`,
  `GetMakesForVehicleType`), Model (`GetModelsForMake(Id)`,
  `GetModelsForMake(Id)Year`), reference (`GetVehicleTypesForMake(Id)`,
  `GetVehicleVariableList`, `GetVehicleVariableValuesList`), misc
  (`GetEquipmentPlantCodes`, `GetParts`, `GetCanadianVehicleSpecifications`).
  Checked the two candidates that looked promising against a real VIN:
  - `GetManufacturerDetails/{id}` — company-registry metadata (address,
    contact info, `DBAs`, `ManufacturerTypes`, `VehicleTypes` GVWR ranges,
    `PrimaryProduct`) about the _manufacturer as a company_, not the car. No
    end-user value on a result card, none of it overlaps or extends the
    per-VIN decode fields.
  - `DecodeVinValues` (flat single-object shape) — same ~95 fields
    `DecodeVin` already returns, just reshaped from variable/value pairs into
    one object. No new data (this is on top of the already-resolved
    `decodevin` vs `DecodeVinExtended` comparison from Phase 1.5).
  - Everything else in the catalog (Make/Model/vehicle-type/WMI/plant-code
    lookups) is reference data for _building_ a decoder, not for enriching a
    single VIN's result — not applicable here.
    **Conclusion: not pursuing further vPIC surface.** `/api/vin/:vin` already
    forwards the richest endpoint (`DecodeVin`) and the UI already renders every
    non-empty field. Crash-safety/recall data from the separate
    `api.nhtsa.gov/SafetyRatings` and `/recalls` APIs was a different topic,
    researched separately for a different reason (US-market-only relevance, not
    decoder coverage) — ratings shipped, see Phase 1.5's "Crash-test safety
    ratings" entry; recalls are still parked, see "Phase 3+ — recalls" below.
- **Self-host NHTSA's own data instead of proxying it live — researched,
  deferred (2026-09-25).** Prompted by the Euro NCAP CSV export/import work
  (see Phase 1.5) — same instinct ("keep a local copy, depend on the external
  source as little as possible") applied to the two things `VinService` and
  `SafetyService` still live-fetch per request.
  - **vPIC VIN-decode database — deferred, bigger lift than it looks.** NHTSA
    does publish this for exactly this purpose:
    [vpic.nhtsa.dot.gov/Downloads](https://vpic.nhtsa.dot.gov/Downloads) ships
    a monthly PostgreSQL custom-format dump (`vPICList_lite_*.custom.zip`,
    ~70 MB zipped) — no format conversion needed, we're already on Postgres.
    The catch: it's a decode-_only_ schema (~100 tables of WMI patterns, VDS
    decode rules, code tables) — `VinService.decode()` would have to
    reimplement NHTSA's own pattern-matching decode algorithm against those
    tables, not just persist pre-decoded rows the way the Euro NCAP scraper
    does. That's a real project on its own, closer to Phase 3/4 scope than a
    quick follow-up. **Decision: keep `/decodevin` live-proxied as-is** — it
    already works fine locally behind the existing bounded in-memory cache.
  - **NHTSA Safety Ratings bulk data — deferred, cheaper if it comes back
    up.** `data.transportation.gov` hosts "NCAP 5-Star Safety Ratings" as a
    Socrata dataset, exportable in full as CSV/JSON — the same shape as the
    Euro NCAP scrape (bulk rows → one table → replace `SafetyService`'s live
    two-step `api.nhtsa.gov/SafetyRatings` walk). Crash photos/videos would
    stay referenced URLs, never downloaded — the same "media stays linked,
    never rehosted" rule already applied to Euro NCAP. Not started; revisit
    if/when the NHTSA tab's live dependency becomes an actual problem (rate
    limits, downtime) rather than a theoretical one.
- **Укртрансбезпека КТЗ certificate registry — watch, not usable yet (2026-10-03).**
  "Реєстр сертифікатів затвердження типу та сертифікатів відповідності колісних ТЗ і обладнання"
  (КМУ постанова №715, 18.06.2024; pilot since 19.12.2025; fully operational 2026-09-01; electronic-only
  certificates from 2026-09-27). Holds type-approval, conformity and individual-approval certificates.
  Per vehicle _type_, not per car, so no help for plate lookup. Possible later value: technical specs
  (mass, dimensions, engine, emissions) on VIN pages where NHTSA decode is weak (EU/Asian cars).
  **Blocker:** no public search, open-data download, API or data.gov.ua dataset found — access is for
  manufacturers, certification bodies and state authorities. Sources: dsbt.gov.ua/reiestry/reiestr-sertyfikativ-ktz.
  Re-check dsbt.gov.ua and data.gov.ua in a few months (~2027-01) for a public extract.

### Parked — no free API token (same class as Platesmania)

- ⛔ RIA "similar cars" — see Phase 2, blocked on a `developers.ria.com` key.
- ⛔ Platesmania — see Phase 3, no free token, scraping ruled out.
- ⛔ **Vehicle history/images from other countries, by VIN** — e.g.
  `copart.com`, `bid.cars` auction listings for imported vehicles. No free
  API token surveyed yet for any provider; scraping these sites is the same
  ToS/legal no-go as Platesmania, not a fallback. Revisit if a free/affordable
  token turns up for one of these or a similar provider.
- ⛔ **Ukraine average fuel prices — researched, parked (2026-09-24)** —
  wanted price-per-fuel-type data (e.g. estimated fill-up cost on a result
  card). [serg-ill/ukraine-fuel-prices](https://github.com/serg-ill/ukraine-fuel-prices)
  turned out not to be a usable data source at all: it's a Home Assistant
  custom component (Python) that scrapes 12 gas-station-network sites plus
  Minfin hourly, with no hosted API and no dataset files — using it means
  reimplementing its scraping, not consuming an API. Went to the underlying
  source instead (`index.minfin.com.ua/ua/markets/fuel/`): its A-95/A-92/diesel/LPG
  averages are licensed from **Консалтингова група А-95** (`a95.ua`) per the
  page's own schema.org `creator` attribution — a commercial market-research
  firm whose product _is_ this price data. Checked a95.ua directly: no public
  API, no free tier, no listed licensing terms, contact-them-only access.
  `robots.txt` doesn't block the page, but that's a weak signal against a
  paid third party's commercial dataset republished with attribution, not
  Minfin's own open data. **Decision: skip scraping** — same ToS/licensing
  risk class as Platesmania and the Copart/bid.cars entry above (no free
  API, scraping licensed commercial data as the only alternative). Revisit
  if A-95 Consulting Group offers a free/affordable API or data license
  (contact: a95@a95.ua), or if a genuinely open fuel-price source turns up
  (e.g. a state statistics service, or networks that publish their own
  prices under an open license).
- ⛔ **New-car MSRP + specs from official distributor sites (UA and
  EU/US fallback) — researched, parked (2026-09-25)** — asked: can we pull
  real current model prices from Ukraine's official brand distributors
  (Toyota/UkrAVTO, Škoda/Eurocar, Hyundai Motor Ukraine, Winner Group
  (Ford/Volvo/JLR/Porsche/MG), UkrAVTO's other marques (Mercedes, KIA,
  Chery/Jetour, Geely, ZAZ), BYD/BBCars, etc.), falling back to EU/US
  manufacturer sites, and is there a free RIA-like API covering all
  makes' prices + specs. Findings on all three:
  - **UA distributor sites**: no brand publishes a price API — Škoda's
    is PDF price-list downloads (`skoda-auto.ua/owners/price-lists`),
    others are plain marketing HTML with no structured feed. There isn't
    one "Ukrainian official sites" set either — each brand has its own
    distributor/dealer-group site (UkrAVTO alone runs Toyota, KIA
    (Falcon-Auto), Mercedes (Avtokapital), Chery/Jetour, Geely, ZAZ under
    separate sub-brands), so covering "all real models" means ~15-20
    independently-run sites, each needing its own PDF/HTML parser that
    breaks on redesign — before even reaching the ToS question. Same
    scraping-a-commercial-site's-priced-catalog risk class as Platesmania
    and the fuel-price entry above, times ~15-20 sites instead of one.
  - **EU/US fallback**: doesn't solve pricing either. The free, official,
    no-auth options that exist (`fueleconomy.gov/ws/rest` — EPA/DOE MPG +
    CO2 + spec data; NHTSA vPIC, already used for VIN decode; the EU
    type-approval register on `data.europa.eu`) all carry technical specs,
    **not retail prices** — MSRP is a national/dealer-network decision the
    EU/US regulators never collect. Manufacturer configurators
    (toyota.com, vw.com, bmw.com) don't expose a public pricing API either.
  - **Free RIA-alternative with prices + specs, surveyed**: CarAPI
    (`carapi.app`) — free tier is unauthenticated but capped to 2015-2020
    Ford/Toyota only, full MSRP coverage is a paid plan ($199-299/yr).
    API Ninjas Cars API — free tier has no price/MSRP field at all (specs
    only), and its own terms forbid commercial use on the free tier
    regardless. CarQueryAPI — dead, unmaintained since 2019. Auto-data.net
    / Car2db — paid, demo key only. No free source currently combines
    current prices with specs across makes, for UA or elsewhere.
  - **Decision: skip building any distributor-site scraper.** The one
    actually-viable path for real market prices remains what Phase 2
    already tracks: a `developers.ria.com` API key (AUTO.RIA already
    aggregates UA dealer listings/prices under one API) — pursue that
    token, don't route around its absence with N one-off site scrapers.
    Revisit only if a free/affordable all-makes pricing API turns up, or
    a specific brand's distributor ships a real public feed (not a PDF).

- ✅ Export polish: prettier PDF / Word done 2026-10-27 (verdict banner, origin timeline, table polish, cover strip; `docs/plan-done.md` "Export polish"). Skipped on purpose: country flags in origin rows, extra chart types, a PDF layout library.
- ✅ About page refresh (Cloudflare source, discuss + share features) and photo-search timeout fix done 2026-10-27 (`docs/plan-done.md` "About page refresh").

- **Import customs calculator `/customs` (done 2026-11-01; write-up: `docs/plan-done.md` "Import customs calculator").** Duty + excise + VAT + pension fee for a car imported to UA, rules as a versioned object (`ua-import-2026.1`, valid 2026-01-01..2026-12-31), NBU EUR rate via `fx.ts`. Steps (each is shippable on its own; run `pnpm format`, tests, suggest a commit after each):
  1. ✅ (2026-11-01) **Shared calc** (`packages/shared/src/customs.ts` + test): `calcImportCosts(input, rules)`; formulas: duty 10% (0% EV, 0% EUR.1), excise petrol €50/cm³k up to 3000 else €100, diesel €75 up to 3500 else €150, x age coefficient (current year - model year, min 1, max 15), EV €1/kWh, VAT 20% of (value + duty + excise), pension 3/4/5% of UAH value at 165/290 x subsistence minimum (₴3,328 in 2026; EV exempt). Fixtures = the 3 preset examples (€480 / €1,200 / €60 excise). Also the query-param parser (Zod: `fuel,value,cc,year,kwh,duty,eur1`) and `mapFuel()` (free text / NHTSA / Prozorro -> petrol|diesel|hybrid|ev|null). **Verify first** against zakon.rada.gov.ua: EV excise/duty for 2026, hybrid excise, cm³ thresholds, under-1-year cars. Build `@carplates/shared`.
  2. ✅ (2026-11-01) **`/customs` route**: form + result + "what was counted" + official sources + 3 preset links + rules audit card; defaults to the petrol preset, computes on load when params exist. Own contract file for the rules (new fields `.nullable().optional()`); EUR rate from the existing NBU/fx path. Route checklist: `ROUTE_TITLE_KEYS`, `STATIC_PAGES` ua/ru/en (`spa-text.ts`), `max-w-6xl`, App.tsx lazy route, i18n ua/ru/en.
  3. ✅ (2026-11-01) **Sitemap**: XML (`STATIC_PAGES` entry + `apps/api/src/spa/seo/sitemap.test.ts` list) and the `/sitemap` page (`routes/sitemap/helpers.ts` + its test).
  4. ✅ (2026-11-01) **Read guides**: `CostSection` in `/read/imports` (compact calc + presets, add to `jumps`), short section + link in `/read/auctions`, entry in `routes/read/links.ts` / `/read` index.
  5. ✅ (2026-11-01; VIN page only, hidden for registered cars; lot links removed because lots are sold in UAH inside UA; plain link in `AuctionCheck`; empty fuel option) **Prefill links**: `/auctions` lot card and `AuctionCheck`/`AuctionVinModal` (year, `fuel`, `engineCc`, price -> EUR via NBU; only when `year` + `engineCc` exist), VIN page `VinEngineCard` (cc, fuel, year; value empty). Hybrids need an explicit user choice.
  6. ✅ (2026-11-01; `latest.ts` already 2026-11-01) **Docs and release**: About (`FEATURES` + `about.brief.*` + `about.feature.*`, `SOURCES` NBU + Tax Code), `releases.ts` `new` item (+ `latest.ts` bump), `features-reference.md` section, `plan-done.md`, ✅ line here. Later/low priority: links from `/cars/:make/:model`, `/compare`, `/fuel`.

## Phase 4 — VPS / production

The recurring-job plan (cadences, locking, run log, alerting, build steps) is drafted in [docs/SCHEDULE.md](docs/SCHEDULE.md) — build it as part of this phase.

VPS sizing, provider shortlist (Contabo Cloud VPS 6), static IP and DNS: [docs/deploy.md](docs/deploy.md) "Sizing and provider".

- ✅ Load-performance pass done 2026-10-09 (lazy sections, per-language i18n, chunk groups — `docs/plan-done.md` "Load-performance pass").
  **Remaining load-performance actions (value order; context in "Load-performance pass"):**
  1. [x] Measured 2026-10-28 on carsua.app (Fast 4G, 4× CPU): LCP 1174 ms, **CLS 0.79** (`Presence` animating open after load; fixed in code) — `docs/plan-done.md` "Load-performance pass". ✅ Re-measured 2026-10-29: **CLS 0.01**, LCP 1362 ms, 103 requests, PostHog 225 ms; Lighthouse mobile a11y 96 / BP 96 / SEO 100. ✅ `color-contrast` fixed and verified 2026-10-29 (`CO2_BAND_TEXT_COLOR`; Lighthouse mobile a11y 100 on `/` and on `/fuel`, light and dark). ✅ Found on `/fuel` and fixed in code 2026-10-29: CLS 0.22 (the bare route `Spinner` left `QuickLinks` in the first screen, pushed out when the chunk rendered; the `Suspense` fallback in `App.tsx` is now `min-h-svh`) and axe `td-has-header` (`PowertrainDetail` name cell is `<th scope="row">`, the empty header has an sr-only label). ✅ Re-measured after deploy 2026-10-29: `/fuel`, `/safety`, `/about` all CLS 0.00 (`docs/plan-done.md` "Load-performance pass"). ✅ `td-has-header` re-checked on `/fuel` after deploy 2026-10-29: passes (mobile a11y 100). ✅ `inspector-issues` found 2026-10-29: two Report-Only CSP `eval` violations from our own Zod chunk (`z.config({ jitless: true })` ran too late: Zod reads it when a schema is constructed, and the schemas chunk evaluated before `main.tsx`); fixed in code (`lib/zod-config.ts` first import + `vendor-zod` / `zod-config` chunks in `vite.config.ts`), ✅ re-measured after deploy 2026-10-29: `/fuel` mobile a11y 100, best practices **100**, SEO 100, console clean. The `deprecations` audit (FencedFrame, StorageType.persistent, Protected Audience) failed on the 77 run (best practices 77 on `/fuel`) and passed on the 100 run: it comes from (FencedFrame, StorageType.persistent, Protected Audience) from Cloudflare's injected `/cdn-cgi/challenge-platform/scripts/jsd/main.js` and is intermittent (not fixable in code, only by turning off the Cloudflare JS Detections injection). Only `llms-txt` and `ai-catalog.json` remain failing (agentic-browsing 50). ✅ `llms.txt` written 2026-10-29 (`apps/web/public/llms.txt`: H1, summary, links to the stable public pages; [ ] verify `https://carsua.app/llms.txt` is served as the file, not the SPA shell, and the `llms-txt` audit passes after deploy). ✅ ARD manifest written 2026-10-29 (`apps/web/public/.well-known/ard.json` + identical `ai-catalog.json`, the path Lighthouse probes; validated against Lighthouse's bundled schema) pointing at a curated public OpenAPI document `/.well-known/openapi.json` (`apps/api/src/openapi/public-doc.ts`, allowlist `PUBLIC_API_PATH_PREFIXES` = `/api/stats*`, `/api/wanted/stats`; Swagger UI stays off). ✅ Verified after deploy 2026-10-29: `llms.txt`, `ard.json`, `ai-catalog.json` and `openapi.json` all 200 with the right content type (no SPA shell), the openapi doc lists only `/api/stats*` + `/api/wanted/stats` (4 schemas, no tags), `/api/docs` stays the SPA shell; mobile Lighthouse on `/about`: agentic-browsing **98** (was 50), `llms-txt` passes, `ard-schema` valid. The remaining 0.9 is a Low note that `application/vnd.oai.openapi+json` is not one of Lighthouse's "standard discovery types" (left as is: it is the correct media type for an OpenAPI document).
  2. [x] Language chunk preload (2026-10-28): `preloadHints()` in `vite.config.ts` injects an inline script into `index.html` that `modulepreload`s the visitor's language chunk (+ `ua` fallback) using the hashed names; its language pick mirrors `initialLang()` in `src/i18n/index.ts` - keep them in step. Re-measure after deploy.
  3. [x] Brotli (2026-10-28): measured, browsers got **gzip** because Cloudflare passes a compressed origin response through. `infra/Caddyfile` now compresses only non-Cloudflare requests (`@direct`), so Cloudflare compresses to Brotli. ✅ Verified 2026-10-29: `content-encoding: br` on `/assets/*.js`.
     - [x] Re-checked 2026-11-18: br only went to clients that do not offer zstd; Chrome/Edge/Firefox send `zstd` and got it (34,481 B vs br 33,005 B on `index-*.js`, `docs/deploy.md` "HTTP/2, HTTP/3, compression, caching"). ✅ Fixed 2026-11-18: Cloudflare Compression Rule "Prefer Brotli over zstd" (all requests, Brotli and Gzip); Chrome DevTools shows `content-encoding: br` on `/assets/*.js`.
  4. [x] Short-TTL cache for the global rollups (`/api/stats/*` except `version`, `/api/fuel/stats|powertrains`, `/api/safety/stats`, `/api/wanted/stats`): `Cache-Control: public, max-age=300` (`common/cache.ts`, 2026-10-28). ✅ Cloudflare Cache Rule "Cache API rollups" created and verified 2026-10-29 (MISS then HIT on all five rollups, `/api/stats/version` stays DYNAMIC). ✅ vdb / rdw / wiki lookups send `Cache-Control` (`LOOKUP_CACHE` browser 1 h + edge 1 day, recalls 15 min / 1 h, `no-store` on `refresh=true`; 2026-10-29, `common/cache.ts`). ✅ Cloudflare Cache Rule "Cache model lookups" created and verified 2026-10-29 (MISS then HIT on vdb, vdb/stats, rdw, rdw/recalls, wiki, wiki/image; `refresh=true` DYNAMIC). The bare `/api/stats` was missing from "Cache API rollups" (prefix `/api/stats/`) and was added, MISS then HIT. Original note: a Cloudflare Cache Rule ("Eligible for cache", respect origin TTL, path `/api/stats*` etc.; Cloudflare does not cache JSON by default) and vdb / rdw / wiki lookups.
  5. [x] Entry graph trimmed (2026-10-28): `ResultCard` is now `lazy()` in `SearchRoute` (like `VinResult`), which was what pulled the whole result-card graph (specs, wiki, maps, auction, model360 helpers…) into the first load. Static graph from `index.html`: 100 modules / 349 kB gz → 58 modules / 260 kB gz; what is left is mostly vendors (react 79, index 49, query 33, schemas 26). Trade-off: a first plate search fetches the `ResultCard` chunk after the data arrives (could be prefetched on idle).
  6. [x] Hero: the same hook adds `<link rel=preload as=image type=image/avif fetchpriority=high>` for the first background photo (2026-10-28). Measured LCP element is a text badge, not the hero, so the gain is mainly paint of the background; wasted if the visitor turned the background off. ✅ Fonts checked 2026-10-29: no `@font-face`, no font requests (system fonts). ✅ `ResultCard` chunk is prefetched on idle from the home page (`SearchRoute.tsx`, `loadResultCard`), so the first plate search needs no extra round trip.
  7. [x] PostHog (and the recorder / surveys / dead-clicks / web-vitals scripts it loads) now starts on first interaction or browser idle (max 4 s); early `capture()` calls are queued (`lib/telemetry.ts`, 2026-10-28). Sentry still starts at once. Re-measure after deploy.
- HTTP/2 + HTTP/3 + Brotli + caching setup: [docs/deploy.md](docs/deploy.md) (origin publishes only 443/tcp behind Cloudflare, see origin lockdown H4)
- Prod `docker-compose` (as built): Caddy (Cloudflare origin cert; no per-IP rate limit, dropped 2026-10-31) · api-blue/api-green (also serve the SPA) · alpr · postgres ·
  ingest (cron, profile `jobs`). Redis (`redis:8.10.3-alpine`, throttler store since 2026-11-22, BullMQ mail queue since 2026-11-22; no RIA / VIN cache) is in the compose file; PgBouncer is not used.
- ✅ Deploy tooling written 2026-10-15 (api/alpr Dockerfiles, `infra/docker-compose.prod.yml` + Caddyfile + maintenance page, blue/green api deploy,
  web symlink releases, 3 path-filtered GitHub workflows, bootstrap + backup scripts, web maintenance banner) — ✅ **first real VPS deploy done 2026-10-27** (`docs/plan-done.md` "First VPS deploy"); ✅ R2 backups (nightly + full, restore-tested), SSH hardening and Turnstile done the same day; ✅ UptimeRobot on `/healthz` and ✅ Cloudflare settings + WAF rate-limit rule (2026-10-28); ✅ security gate (mostly), browser smoke test, Contabo snapshot and Telegram preview refresh (2026-10-28); what is left (account-deletion test, CSP enforce, Dependabot): [docs/deploy.md](docs/deploy.md) "Still open".
  Runbook, secrets list and what is still open: [docs/deploy.md](docs/deploy.md). ✅ Ingest cron live 2026-10-28 (`docs/plan-done.md` "Ingest cron"); still open: healthchecks.io checks + `HC_PING_*` secrets, Redis throttler store.
- ✅ CKAN plate ingest cron on the VPS, Tue + Fri (done 2026-10-28; no-op unless CKAN has something new, then backfill + stats + backups; docs/SCHEDULE.md)
- ✅ OG image endpoint — done 2026-10-01 (plate **and** VIN, `resvg-js` + bundled Noto Sans, never
  Puppeteer; see `docs/plan-done.md` "Link previews"). Still for deploy: set `PUBLIC_SITE_URL` to the real
  domain, make sure `fonts/` + `logos/` ship in `WEB_DIST_DIR`, and put a CDN/Caddy cache in front of `/og/`
- Telemetry switched on for real (env flags + keys)
- Full-history ingest of all 16 CKAN resources

### Bot protection, sitemap & SEO (2026-10-12)

✅ **Built in code:** `/sitemap.xml` + generated `/robots.txt` (`apps/api/src/spa/seo/seo.controller.ts`, from `PUBLIC_SITE_URL`; lists
every `STATIC_PAGES` route except `/history`, `/favorites`; plate/VIN pages stay `noindex`) · global `@nestjs/throttler` guard on
`/api/*` only (`common/throttle.ts`: 30/1s, 150/60s, 1500/1h per IP; `/api/plate/*` 100/60s, `/api/vin/*` 30/60s; `/api/auth/me`
skipped; recognize/auth/og keep their own tighter limits) · `TRUST_PROXY` env (`trustProxy` for the real client IP) · baseline
headers (`nosniff`, `referrer-policy`, `x-frame-options`) · 60 s `requestTimeout`.

⚠️ Per-IP only. Not done: tracker keyed on `userId` when authed (needs a session lookup per request), Redis throttler store (the
in-memory store resets on restart and isn't shared across instances), body-email limit on login (P5).

### Quality scan (SonarQube Cloud, 2026-11-26)

`quality.yml` + `sonar-project.properties` are written (docs/plan-done.md "Quality workflow"). Open (owner):

- [ ] Sonar: import `carplates-v2` with "With GitHub Actions" (Automatic Analysis off); the project key must equal `sonar.projectKey` in `sonar-project.properties` (guessed `carsua-v2_carplates-v2`).
- [ ] GitHub repo secret `SONAR_TOKEN` set (done 2026-11-26); remove it from `apps/api/.env` if it was put there.
- [ ] First scan green on a PR; note the real coverage and the quality-gate result here. The 2 failing `releases/latest.test.ts` tests (date order) fail the job until fixed.
- [ ] Optional: tune `sonar.exclusions` / coverage exclusions after the first report; consider a coverage threshold only once the baseline is known (about 37% lines).

### Deploy-time security checklist (do when setting up the VPS)

Security wiki (per-layer status, 33 numbered steps (20 done, rest open) with alternatives and CVE index, test inventory): [docs/security-wiki.md](docs/security-wiki.md). Owner-only open items (details in its step 32):

- [ ] Change the origin IP (H7) and test the IPv6 lockdown from outside; decide H11 (SSH over Tunnel or Tailscale).
- [x] Least-scope Cloudflare purge token and the referrer-restricted Maps embed key (`VITE_GOOGLE_MAPS_EMBED_KEY`), done 2026-11-26. Optional: cf-terraforming export.
- [x] 2FA verified 2026-11-26 on GitHub, Cloudflare (security key + TOTP + email; R2 is covered by the same account), Squarespace (via Google login, which has 2-Step Verification), Contabo (TOTP), Google Cloud (same Google account), Sentry, PostHog, Resend. Backup codes are kept in Google Drive and OneDrive. Squarespace "Account recovery" stays off (it needs a phone number and Ukrainian numbers are not supported); recovery is Google account recovery.
- [x] 2FA leftovers, done 2026-11-26: GitHub preferred method is the authenticator app and SMS is removed; Telegram (the personal account owns the bots, so BotFather is covered) has Two-Step Verification on and a passkey.
- [x] GitHub: branch protection on `main` (ruleset `production-rule`, 8 required checks), done 2026-11-26.
- [x] GitHub: required reviewer on the `production` environment (saved 2026-11-26); **removed 2026-12-13** (solo admin, approval per deploy job was too much).
- [x] GitHub: secret scanning, push protection, dependency graph, Dependabot alerts and security updates, done 2026-11-26.
- [x] GitHub: Dependabot malware alerts and private vulnerability reporting on (2026-11-26).
- ✅ Security images (`trivy image`, api/alpr/ingest) green after the first manual run found fixable HIGH CVEs (2026-11-29), see `docs/plan-done.md`.
- [ ] Drop the `apt-get upgrade` stopgap lines from `apps/api/Dockerfile`, `scripts/Dockerfile` and `services/alpr/Dockerfile` once a Dependabot digest bump brings libpam/libzstd fixes into the base images.
- [x] Cloudflare Email Routing: `security@carsua.app` → Gmail, test mail delivered 2026-11-26.
- [x] After deploy: `/.well-known/security.txt` is served as text, not rewritten to `index.html` (verified 2026-11-26).
- [x] After deploy (wiki steps 13-15, 2026-11-27): "Deploy API" on the VPS recreates caddy, postgres, redis, loki, vector with new networks and limits (brief Postgres restart: do it off-peak). Then `docker compose ps` all healthy; `docker compose exec alpr nc -z postgres 5432` fails (alpr has no network route to Postgres/Redis); `/healthz`, a plate lookup, a photo share (alpr) and the `/admin` Logs tab work; blue/green still switches on the next deploy; `docker inspect carsua-redis-1 | grep -i pass` prints nothing; `docker stats --no-stream` shows the memory limits; no `Operation not permitted` in `docker compose logs postgres`; delete the stale `/opt/carsua/env/redis.env`; Dependabot opens a `docker-compose` PR; re-run `docker-bench-security` (step 25) to compare. (verified 2026-12-11: api 574 MiB of 1.5 GiB)
- [x] ALPR model files: one pinned, hash-verified fetch (2026-12-14, built, awaiting deploy; `services/alpr/fetch_car_models.py`, `car_models.lock.json["alpr"]`, `alpr_weights.py`; details in `docs/features-reference.md` "Model files, one pinned fetch"): fast-alpr's detector + OCR weights were downloaded by `warmup.py` with no hash check; now the image build has one step that fetches the towers and those weights, verifies sha256 (a mismatch fails the build) and smoke-loads the service's ALPR. `warmup.py` removed. OCR loads from the pinned files; the detector still loads by name (open-image-models 0.6.0 cannot take a path). Local check: tampered hash fails the build, `pnpm alpr:test` passes, offline load as uid 10001 on a read-only root works.
  - [ ] After deploy (`deploy-alpr`, runs on any `services/alpr/**` push): the GitHub build step prints `ALPR smoke load ok`. If it fails with `sha256 mismatch`, upstream replaced a GitHub release asset: download the new file, `sha256sum` it, check it still reads plates (`pnpm alpr:test`, `eval.mjs`), then update the hash in `car_models.lock.json`. If it fails with `out of step with ...`, a pip bump moved the package's URL or cache path: update the lock the same way
  - [ ] After deploy, on the VPS: `docker compose ps alpr` is `healthy` and not restarting; `docker compose logs alpr --tail 60` has no `URLError ... Temporary failure in name resolution` (the open 2026-11-27 item below: this change makes every weight file come from the image, so the lines should stop; if they remain, the cause is elsewhere, e.g. RapidOCR). `docker compose exec alpr ls -la /opt/alpr-home/.cache` lists `open-image-models` and `fast-plate-ocr` (readable by uid 10001)
  - [ ] After deploy (owner): read one real plate photo on prod (plate search by photo) and one shared-photo create (needs the ALPR); both should behave as before. No env, secret, compose or Cloudflare change is needed
- [ ] After deploy (2026-11-27 incident, deploy of steps 13-15): Caddy crash-looped (`cap_drop: ALL` without `DAC_READ_SEARCH` could not read `env/certs`), so carsua.app returned Cloudflare 521 from ~17:40 to 17:56 UTC (UptimeRobot). Fixed by `DAC_READ_SEARCH` (wiki step 14); confirm `docker compose ps` shows caddy `Up` (not restarting). Next time: recreate Caddy first and check `docker compose logs caddy --tail 20` before the rest. **Still open:** the Logs tab showed `carsua-alpr-1 urllib.error.URLError: ... Temporary failure in name resolution` about once a minute, also after the fix. alpr is on the `internal: true` `alpr_net` (no DNS, no internet), so something in it still resolves a hostname at runtime (suspect fast-alpr / fast-plate-ocr / open-image-models checking or re-downloading models: the weights are baked under `HOME=/opt/alpr-home` (a former `warmup.py`, now `fetch_car_models.py`, runs as root at build, the Dockerfile sets the same HOME at run time); the 2026-12-14 pinned-fetch change may have fixed it, see the box above). On the VPS: `docker compose logs alpr --tail 60` (full traceback and restart count), `docker compose exec alpr python -c "import socket;print(socket.gethostbyname('huggingface.co'))"`; then either fix the cache path (set the cache env vars to a path baked into the image and readable by 10001) or give alpr egress; do not leave it crash-looping, photo shares need it.
- [ ] After deploy (wiki steps 16-17, 2026-11-27): `curl -sI https://carsua.app/` shows `strict-transport-security: max-age=31536000; includeSubDomains; preload`, `cross-origin-resource-policy: same-site` and no `server` header; a 4 MB photo upload (ALPR / share) still works and a 6 MB body gets 413; `docker compose logs caddy --tail 5` shows JSON access lines and none for `/healthz`; Vector masks plates and IPs in them (look in the `/admin` Logs tab, container `carsua-caddy-1`) and the Loki volume stays sane; `caddy reload` in the next deploy still passes.
- [x] After deploy (wiki step 19, 2026-11-28; done and checked on the VPS the same day): `bootstrap.sh` re-run as root via `docker run --rm --privileged --pid=host alpine nsenter -t 1 -m -u -n -i bash` (`deploy` has no sudo; root ssh is off). `sshd -T` shows `logingracetime 30`, `docker info` live restore true, `auditctl -l` lists the rules, containers all Up, line 2 of `authorized_keys` is `restrict,command="/usr/local/bin/carsua-ci-gate" …`. Deploy #6 (api, via the gate) green. **Lessons:** (1) pass REAL keys (`DEPLOY_PUBKEY` / `CI_PUBKEY`): placeholders from the docs overwrote `authorized_keys` once and locked `deploy` out (recovered through the still-open session); (2) the gate missed the `push_env` shape of `infra/ci/lib.sh` on the first forced deploy, now allowed by regex; a new ssh shape in a workflow must be added to the gate in `bootstrap.sh` and the bootstrap re-run (scp it to `/home/deploy/`, no deploy delivers it); (3) `VPS_SSH_KEY` was replaced with a new CI key pair. Web, ingest and alpr deploys proven through the gate too: a forced `components=all` (Deploy #10, 2026-11-29) was green for all four deploy jobs.
- [x] After deploy (wiki step 20, 2026-11-28; done and drilled 2026-11-29): `AGE_RECIPIENT` is now a GitHub variable (`production` Environment) that `deploy-api.yml` `emit`s into `backup.env`, so an api deploy keeps it; private key in the password manager + one offline copy; R2 bucket lock rules `nightly/` 14 d and `full/` 35 d (scope = the prefix, an empty scope would lock the whole bucket); `backup.sh nightly` uploads `*.dump.age`; decrypt-and-restore drill into a scratch `postgres:18.6` restored `registry.wanted_vehicles` (102031 rows). **Lessons:** (1) every upload to a locked prefix logs `NotImplemented` (501) on attempt 1 and succeeds on rclone's retry, the object lands intact, so it is noise; (2) the old plaintext `nightly-*.dump` stay unlocked until the 14-day retention removes them; (3) the dump holds tables only, so create schemas `app` and `registry` before `pg_restore`.
- [ ] After deploy (wiki step 18, 2026-11-28): the deploy copies the baseline `/opt/carsua/compose/cloudflare-ips.caddy` and Caddy still starts (`docker compose ps` caddy `Up`; the bind mount must be a file, not a directory); `caddy reload` passes; then on the VPS `bash /opt/carsua/compose/cf-firewall.sh apply` prints `ok:` and either `caddy trusted_proxies updated and reloaded` or nothing (ranges unchanged), and `head -3 /opt/carsua/compose/cloudflare-ips.caddy` shows the `Generated by` comment after the first change; per-client rate limits still see real client IPs (the `/admin` Logs tab shows non-Cloudflare IPs in the Caddy `client_ip`). Drift test: add a bogus range to the snippet, `apply`, it is replaced and Caddy reloads.
- [x] ESLint security rules + iframe sandbox (wiki steps 27-28, 2026-11-30): see `docs/plan-done.md`; all six embeds walked by hand on localhost.
- [x] Opt-in "clear this device" on sign-out (wiki step 29, 2026-11-30, release v2.1601): see `docs/plan-done.md`.
- [ ] After deploy (wiki step 29): tick the box, sign out, confirm in DevTools > Application > IndexedDB that the four `carplates.*` databases are gone, then sign in and see favorites and history return.
- [ ] After deploy (wiki step 28): on carsua.app open the YouTube, 3D, 360, nearby-map, region-map and Relax background (stream + map) embeds once; no new `csp` or iframe errors in Sentry or the console. A broken embed gets its missing `allow-*` flag in `lib/iframe-sandbox.ts`.
- [x] Release integrity (wiki step 26, deploy #18 / PR #301, 2026-11-29): `build-image` pushes `:<sha>` only, signed provenance + SBOM attestations; `gh attestation verify` on `carsua-api` succeeded. Old `:latest` tags left in GHCR on purpose.
- [x] After deploy (wiki step 26, 2026-11-30): SBOM check `gh attestation verify oci://ghcr.io/krak86/carsua-api:<40-hex commit SHA of the main merge> --repo Krak86/carplates-v2 --predicate-type https://spdx.dev/Document/v2.3` succeeded (the tag is the commit SHA of the `main` deploy run, not the `stage` commit); the scheduled "Security images" run #4 (2026-11-30) passed, so the SHA-tag lookup works.
- [x] After deploy (wiki step 26, 2026-11-30): `verify-release.yml` on `main`, manual run #1 with an empty `tag` green: `carsua-api` (Deploy #19 commit `757809c`), `carsua-alpr` and `carsua-ingest` (still the deploy #18 build `368f836`, #19 did not rebuild them) pass provenance + SBOM.
- [ ] After deploy (wiki step 26): the first scheduled Monday 04:43 UTC run of `verify-release.yml` is green.
- [x] Host audit baseline (wiki step 25, 2026-11-29): `enable` + first `run` done on the VPS, Hardening Index 67, waivers recorded in the wiki.
- [ ] Host audit (wiki step 25), still open (healthchecks.io check + `HC_PING_AUDIT`; the second `run` diff line was verified 2026-11-29): script `infra/vps/host-audit.sh` written 2026-11-29. After the api deploy on the VPS, in a root shell (`docker run --rm -it --privileged --pid=host alpine nsenter -t 1 -m -u -n -i bash`, no sudo password): `bash /opt/carsua/compose/host-audit.sh enable`, then `run` twice (baseline, then the diff line); healthchecks.io check `HC_PING_AUDIT` in `/opt/carsua/env/audit.env`; triage findings, record waivers in the wiki.
- [x] ZAP + pentest automation (wiki steps 24, 24b, done 2026-11-29): `infra/ci/zap-scan.mjs` + `.zap/rules.tsv` + `zap-baseline.yml` (weekly + dispatch), `pnpm pentest` one-command local run (11 scripted probes + ZAP active, throwaway DB, localhost only); verified locally, details in `docs/security-wiki.md` steps 24/24b.
- [x] Logic-bug integration tests (wiki step 24c: IDOR, auth, sudo, cookie flags): `apps/api/src/auth/access-control.int.test.ts`, 26 tests, done 2026-11-29.
- [x] After deploy: first run of the CI `integration` job green in 1m 2s, deploy builds waited for it (deploy #15, PR #298, 2026-11-29).
- [x] After deploy (wiki step 24, 2026-11-29): `zap-baseline.yml` dispatched once per mode on `main`, both green (baseline 2m 44s, active 7m 25s); the `zap-reports` artifact downloads with `.html/.json/.md`. Both reports: 0 High, same 11 alerts (4 CSP medium, 3 low header, 4 info), all expected because the scan hits the API without Caddy (rules 10038/10055/10063/90004 ignored in the console summary, not in the report files); COEP is left unset on purpose (breaks embeds, docs/deploy.md).
- [ ] ZAP coverage gap (wiki step 24, found 2026-11-29): the active scan only reached 121 URLs (89% JS assets, all GET; API only `/api/` and `/api/catalog/`), so `/api/plate`, `/api/vin`, auth and account routes were not attacked. Feed ZAP an OpenAPI import (the API already has Swagger decorators) in `infra/ci/zap-scan.mjs`.

Code-level audit findings and the full pre-deploy gate: [docs/security-checklist.md](docs/security-checklist.md) (re-verified 2026-11-05; §1b has the infra settings status, finding #2 the CSP report-sink design). Local pentest runbook (never against production): [docs/pentest-lab.md](docs/pentest-lab.md).

- [x] `TRUST_PROXY=true` is set in `infra/docker-compose.prod.yml` (Caddy + Cloudflare in front; Caddy trusts `CF-Connecting-IP` only from Cloudflare's ranges). Set only when the API port is not publicly reachable, else `X-Forwarded-For` is spoofable.
- [x] Firewall (note 2026-11-16: ufw accepts 80/443 from any source; Cloudflare-only lockdown is the open item "Origin lockdown" below): ✅ verified 2026-10-31 from outside (`Test-NetConnection`, IPv4): 22/80/443 open; 3000 (api), 5432 (Postgres), 6379 (Redis) closed. ✅ SSH key-only (verified 2026-10-27). ✅ IPv6 + Docker verified on the VPS 2026-10-31 (`ss -tln`, `docker ps`): nothing listens on 3000/5432/6379; only Caddy publishes 80/443 (tcp, IPv4 + IPv6) and 443/udp (HTTP/3); api, alpr and Postgres are internal-only; Caddy admin 2019 unpublished; public IPv6 `2a02:c207:2370:1852::1`. fail2ban is installed and enabled by `infra/vps/bootstrap.sh` (on top of key-only SSH). Optional, skipped by choice: Caddy IP allowlist for `/api/admin/*` (use Cloudflare Access instead if wanted).
- [x] ~~Caddy edge limits~~ **Dropped 2026-10-31:** Caddy `rate_limit` needs a custom build; covered by the Cloudflare WAF rule + the Nest throttler (`docs/deploy.md` "Longer term"). The "Rate-limit policy" numbers below are now reference only.
- [x] Cloudflare (free tier) in front: ✅ Bot Fight Mode, WAF rate-limit rule on `/api/plate*` and `/api/vin*` (30/10 s per IP), HTTP/3, Always Use HTTPS (2026-10-28,
      `docs/deploy.md` step 4). "Under Attack" stays a manual incident toggle. Trust only Cloudflare's IP ranges / `CF-Connecting-IP` (Caddyfile; re-check the ranges occasionally).
- [x] Cloudflare Turnstile on sign-in "send code" (keys set in production 2026-10-27) and on the feedback/contact submit (`contact.controller.ts`). Discuss is Disqus (own spam protection), so no Turnstile there. Optional: camera recognize — never on plain search.
- [ ] **Origin lockdown (2026-11-16, plan: [docs/origin-hardening-plan.md](docs/origin-hardening-plan.md)).** Finding: ufw accepts 22/80/443 tcp + 443/udp from any source, so a leaked VPS IP bypasses the Cloudflare WAF, cache and DDoS filtering (the Caddy `trusted_proxies` list only governs the client-IP header). Steps, in order:
  - [x] H0 baseline 2026-11-17: direct `curl -skI --resolve carsua.app:443:<VPS-IP> https://carsua.app/` returns 200 (F1 confirmed); DNS audited: A, AAAA and `www` proxied, grey records are only Resend mail CNAMEs/TXT (no VPS IP). Repeat the baseline over IPv6 (`curl -6`) after H2/H3; the firewall step must cover `ip6tables` too
  - [x] H1 pin SSL/TLS to **Full (Strict)** instead of Automatic SSL/TLS (done 2026-11-17)
  - [x] H2 (done 2026-11-17, direct hit now fails the handshake, site fine via Cloudflare; IPv6 verified from the VPS; open: AOP cert renewal before 2036-11-14) Authenticated Origin Pulls (mTLS, per-zone cert) + Caddy `client_auth`, roll out with `verify_if_given` first; or H3 Cloudflare-range allowlist in the `DOCKER-USER` chain
  - [x] H3 (done 2026-11-17) Cloudflare-range firewall (`infra/vps/cf-firewall.sh`, ipset + `DOCKER-USER`) applied and flag set; direct hit over IPv4 now times out, site, UptimeRobot and Deploy API fine, rules survive Docker restarts and a reboot. Open: IPv6 filter not probed from outside (no IPv6 test source); on this VPS the systemd unit and cron were installed by hand because `bootstrap.sh` only runs on a fresh host
  - [ ] Next session (evening 2026-11-19, or before 04:00 CET 2026-11-20): H4 is on `stage`, not merged; the first counter test was void (daily cron 04:17 CET flushes `CF-ORIGIN`), rules re-added 2026-11-19 ~09:45 CET; read the "Update 2026-11-19" paragraph in the handoff first (counter result, then merge to `main` in a quiet hour, then post-deploy checks). General start: [origin-hardening-plan.md](docs/origin-hardening-plan.md) section 3a "Manual runbook" (root shell without sudo, outside checks, IPv6 probe, handoff); the agent suggests the commands, the owner runs them. `cf-firewall.sh enable` is the one-command setup for a new VPS (untested on a fresh host)
  - [x] H4 done and verified 2026-11-19 (Deploy API #160, PR #205): compose publishes only 443/tcp, ufw 80/tcp and 443/udp deleted, root `ss -lntu` shows only 443/tcp (v4 + v6), direct curl to the VPS IP times out, site still h3, UptimeRobot green. Counter test beforehand: udp 443 and tcp 80 stayed at 0 packets while cf4 RETURN grew 2509 to 3339. IPv6 outside probe deferred (not a blocker)
  - [x] H5 decided 2026-11-18: keep SSH key-only + fail2ban (GitHub runner IPs rule out an allowlist); H8 closed as moot (direct hits never reach the API)
  - [x] SSH live check 2026-12-15 (root and password login off, sshd jail active), fail2ban jail.d tightened and btop installed on the host, monthly audit records both (`docs/origin-hardening-plan.md` H11)
  - [x] H6 Cloudflare Tunnel decided skip 2026-11-19 (mTLS + allowlist + 443/tcp only is enough); revisit only for several origin hosts, no stable public IP or if H2/H3 prove insufficient; [ ] H7 ask Contabo for a new IPv4 after H4 (coordinate with H10)
  - [ ] Decisions recorded (no work): no PgBouncer until `pg_stat_activity` nears `max_connections` or `too many clients` appears; Redis only for the throttler store / shared caches / the BullMQ queue (item below; order: "Build order")
- [ ] Headers at Caddy: ✅ `Strict-Transport-Security` and a Report-Only CSP are in `infra/Caddyfile`. Open: ✅ 2026-11-05 `frame-src` now lists carshow360.net, stock.winner.ua, maps.google.com, travic.app, phoboslab.org (the 360 viewer was reported as blocked; deployed and verified live 2026-11-05 in a clean browser context: carshow360, Sketchfab and the Google map embeds load, no frame-src violation; open: a nested Google frame still reports `frame-ancestors` on the 360 page, `travic.app` was link-out only and is dropped from `frame-src` (next `deploy-api`), Winner 360 (Ford Kuga, Alt. interior) and the Wipeout modal on `/play` verified 2026-11-05, no violation; a stale service-worker shell keeps the old headers until updated); **enforce CSP** after ~1 week of clean reports (recheck Lighthouse `inspector-issues` first); verify `Permissions-Policy` (camera/geolocation for self only).
- [ ] Local pentest (2026-11-09, results in `docs/pentest-lab.md` "Run log"): ✅ headers, XSS-meta, CSRF, SQLi, open redirect, path traversal, CSP sink, SSRF (11 bypass payloads, all 400), rate-limit burst (plate, csp-report), `pnpm audit --prod` (0 high/critical); ✅ fixed 500 on malformed bodies (`AllExceptionsFilter`). ✅ IDOR (shares, two users), file upload, admin routes as a normal user, stored-XSS carrier, `esc()` now escapes `'`. Priority of what is open (ranked list in `docs/pentest-lab.md`): CSP enforcement first, then `gitleaks` / `trivy` / ZAP baseline, Postgres least-privilege roles, origin header fallback. Also open: local email sign-in 500 (check the API log / mail transport), auth throttle, low: `/api/market/go/:id` host allowlist (needs the real CarAPIs source hosts). Deployed 2026-11-09 (PR #167 merged, Deploy Web + Deploy API green, no migration or env var); still to confirm: a bad `/api/csp-report` body returns 400 on production (or no new Sentry 500s from that route).
- [x] CSP report sink (before enforcing), code done 2026-11-08: `POST /api/csp-report` (`apps/api/src/csp/`: throttled, Zod, noise-filtered, forwards to Sentry, 204, `no-store`, exempt from `OriginGuard`) + `report-uri /api/csp-report` in `infra/Caddyfile` (still Report-Only); design in `docs/security-checklist.md` finding #2, write-up in `docs/plan-done.md` "CSP report sink".
  - [x] After deploy (owner, CSP report sink; deployed and checked 2026-11-08, header live with `report-uri`): deploy the api (no migration, no new env var) **and** the Caddyfile (reload Caddy; `curl -sI https://carsua.app/` shows `report-uri /api/csp-report` in the Report-Only header). Not a Cloudflare Cache Rule path (POST, never cached).
  - [x] Probes 2026-11-08: both formats answer 204 `no-store` through Cloudflare (DYNAMIC, throttle header 60/min); Sentry grouped them without the query string; real browser reports arrive. Not yet seen: the `chrome-extension://` probe (expect 204, no issue) and `{bad` (expect 400); resolve the `probe.example` / `probe2.example` / old fixed-host issues in Sentry.
  - [x] Policy fixes deployed 2026-11-08 (found by the sink): connect-src + api.bsky.app, api.stackexchange.com, lemmy.world, *.wikimedia.org, *.disqus.com; style-src + accounts.google.com. *.liadm.com stays blocked on purpose (sink drops it, `IGNORED_BLOCKED_HOSTS`). After the last deploy (liadm filter + Model360Modal `accelerometer; gyroscope`): confirm no new `CSP …` Sentry issues except eval.
  - [ ] Telegram login widget under enforcement: ✅ code 2026-11-08 hosts it in an isolated same-origin frame (`/telegram-frame.html`, per-path CSP with `unsafe-eval`, app policy stays eval-free). Deployed; verified on prod (Report-Only) 2026-11-08: sign-in, sign-out, button returns (after the `frame-src` space and SW denylist fixes, plan-done "CSP report sink"). Open: link, re-auth, share photo, then the enforced view (override with the frame policy under its own entry).
  - [ ] Enforced-view walk (DevTools header override, see plan-done "CSP report sink"): passed 2026-11-08 for Google sign-in, Turnstile, Disqus, Maps, YouTube, Sketchfab, carshow360, market modal, PDF, plate card. Still to check enforced: email sign-in, Winner 360, Wipeout modal on /play, image export, share flow, phone width, Firefox/Safari. Remove the override (`.headers` in carsapp_assets/carsua.app) afterwards.
  - ✅ PostHog data (2026-11-17): cookieless tracking was off in the EU project (every event discarded after a 200) + landing `$pageview` was never sent (late init); both fixed, admin card now also shows browser / device / OS breakdowns. `docs/plan-done.md` "PostHog data finally arrives". Check Activity > Event ingestion warnings after any PostHog project change.
  - ✅ Origin lockdown H0-H4 code, Brotli-over-zstd rule, race tilt camera, `/features` "What's next", Twelve-Factor audit (2026-11-16 → 18): write-up in `docs/plan-done.md`
  - [ ] Strict `script-src` phase 1 (code and deploy 2026-11-17; still to verify on prod, see below): no inline scripts left (`public/theme-init.js`, emitted `assets/lang-preload-<hash>.js` from `preloadHints()`), `'unsafe-inline'` dropped from `script-src` in `infra/Caddyfile` (still Report-Only; `style-src` keeps it). After deploy (web + Caddy reload): no flash of the wrong theme in dark mode, no new `script-src-elem` Sentry issues over the week. Later, optional: hash + `'strict-dynamic'` loader (nonce is not possible, HTML is edge-cached and precached).
    - Checked on prod 2026-11-17: header has no `'unsafe-inline'` in `script-src`; new HTML served; offline reload and plate page offline work; dark theme set; CSP Evaluator only flags host allowlists (+ optional Trusted Types hint). **Bug found and fixed in code (not deployed):** photo EXIF date and GPS were missing because `exifr` lite `parse(file, { pick })` throws and `readPhotoMeta` swallowed it (`photo-meta.ts`, v2.1358).
    - [x] After deploy (web, api, Caddy reload): upload `20261010_163702.jpg` (has GPS) on `/`: the 📅 taken date and 📍 coordinates line shows under the photo; a screenshot (no EXIF) shows neither. (Header `'report-sample'` confirmed on prod 2026-11-17; upload verified on prod 2026-11-17 (📅 + 📍 shown).)
    - Cloudflare JS Detections (inline `jsd` snippet, hash changes per request, cannot be allow-listed): toggle not found in the dashboard, left on (decision 2026-11-17). Sink now has `'report-sample'` + `isNoise` drops it (`apps/api/src/csp/helpers.ts`, two sample prefixes since the second-stage `window.__CF$cv$params` script, see below). `CARSUA-2A` (`script-src-elem blocked inline`) must stop growing; other inline reports still arrive.
    - [x] **Before enforcing, `script-src` needs `'wasm-unsafe-eval'`** (added to the site policy in `infra/Caddyfile` 2026-11-17, needs Caddy reload; check `curl -sI` and that CARSUA-2B stops) (Sentry `CARSUA-2B` `wasm-eval`, 3 users): the plate detector worker (`plate-detector.worker.ts`, onnxruntime-web) and local translation (`local-translate.ts`, transformers.js) run WebAssembly. Site policy only (JS `eval` stays blocked).
    - [x] **Deployed and verified on prod 2026-11-17** (nl→uk translation works, runtime from carsua.app, no jsdelivr / `blob:` / connect-src violation; `apps/web/src/lib/ort-wasm-paths.ts` + `local-translate.ts`: exact-pinned alias dep `onnxruntime-web-dev`, self-hosted `?url` glue + wasm, `env.useWasmCache = false` so no `blob:` script; Safari < 26 gets the non-asyncify pair; not precached). Sentry `CARSUA-2P/2Q/2R` events seen 2026-11-17 are from the pre-deploy test run; they must get no event newer than the deploy. `CARSUA-2P` traced 2026-11-17 (DevTools on prod): `transformers.web-*.js` (OPUS-MT translation) loads its onnxruntime-web `ort-wasm-simd-threaded.asyncify.mjs` / `.wasm` from `cdn.jsdelivr.net` (default `wasmPaths`) and runs the glue as a `blob:` script. Not yet fixed. Preferred: self-host both next to the app (transformers pins `onnxruntime-web@1.31.0-dev…`, the app direct dep is 1.31.1: add an exact-pinned alias dependency, import `…asyncify.wasm?url` / `.mjs?url`, set `env.backends.onnx.wasm.wasmPaths`, keep them out of the precache) so `script-src`/`connect-src` need neither jsdelivr nor `blob:`. Fallback: allow `cdn.jsdelivr.net` in `connect-src` + `blob:` in `script-src`.
    - [x] Translation model downloads (found in the same run): `connect-src` lacked `https://huggingface.co` and the LFS CDN (`https://*.hf.co`, e.g. `us.aws.cdn.hf.co`); added to the site policy in `infra/Caddyfile` (needs Caddy reload). Under enforcement this would have broken on-device OPUS-MT translation. Also: `CARSUA-29` is the Cloudflare beacon auto-injected into `/telegram-frame.html` (frame policy has no analytics host): dropped in `isNoise` (API deploy). The `data:,` / `Fetch API` errors in the console come from the Cloudflare challenge iframe's own CSP, not ours.
    - [x] Triaged 2026-11-17: `CARSUA-27` (`http://i.infocar.ua` news thumbnail; the host redirects to https) is fixed by upgrading the URL in `NewsService` `toRow` (API deploy); `CARSUA-28` is the JSD snippet's own same-origin `/cdn-cgi/challenge-platform/.../oneshot` POST (title varies per request): dropped in `isNoise` (API deploy); `CARSUA-29` (`beacon.min.js`, host is allow-listed, no violation in DevTools) still grew 2026-11-17 before the API/Caddy deploy: re-check after it; `CARSUA-24` ignored.
    - [x] Follow-ups found by the prod run (2026-11-17, API + Caddy deploy): `.wasm` is served as `application/wasm` (`spa.controller.ts` MIME map; the old `octet-stream` made streaming compile fail and the 27 MB runtime download twice); `/api/vin/:vin` returns the registry rows when NHTSA vPIC is down (was a 502 even for a VIN in our registry; `vin.service.ts`, not cached, no test file exists for it); `/telegram-frame.html` `connect-src` += `'self'` (the injected Cloudflare beacon posts to `/cdn-cgi/rum`, `CARSUA-28`); `CARSUA-2A` was a second Cloudflare script, `window.__CF$cv$params={r:...`, that the JSD snippet writes into its hidden `about:blank` iframe: `CLOUDFLARE_JSD_SAMPLES` in `csp/helpers.ts` now has both prefixes (+ test; API deploy). Console errors with source `normal?lang=uk` (`data:,`, WOFF, `challenges.cloudflare.com` blob / challenge-platform) are the Turnstile iframe's own CSP: ignore.
    - [ ] **Checks, within a day of the 2A deploy** (Sentry search `csp`, sort by last seen): no event newer than the deploy on `CARSUA-2A/27/28/29/2P/2Q/2R`; `2B` stays at 3. Whatever still arrives is a real signal (read its `csp.sample` / `document` / `source` in Contexts). Re-run `curl -sI https://carsua.app/telegram-frame.html` (`connect-src 'self'`) and `/api/vin/KNDPMCAC7H7153233` (200 with registry rows even while NHTSA is down).
    - [ ] **Checks, this week:** resolve `CARSUA-1N/1P/1Q/1R/1S/1T` if quiet; owner enforced-view walk (email sign-in, Winner 360, Wipeout on /play, image export, share, phone width, Firefox/Safari, Telegram link / re-auth / share photo) with a translation, an AR scan and `/play` in the same session; then the rename in the item below.
    - [x] **Verified 2026-11-19 evening (agent, chrome-devtools MCP, isolated session on `/KA5433HB`; PR #208 deployed: Deploy API #163, Deploy Web #131, CI #424 green):** `curl -sI` on `/` and `/telegram-frame.html` shows one COOP `same-origin-allow-popups`, `origin-agent-cluster: ?1`, `x-permitted-cross-domain-policies: none`, no `upgrade-insecure-requests` in either Report-Only; console on a plate page, the 360 + 3D modals and the sign-in popover has no GSI_LOGGER / accelerometer / upgrade-insecure-requests message. Remaining console noise there: Cloudflare JSD inline script (hash per request, the 2 `script-src` violations, plus its blank-iframe Quirks Mode issue, already decided "leave on"). Sentry (owner screenshot): CARSUA-28/29/2Q/2R/27 last seen 2 days ago, `CARSUA-A` 1 event 2 days ago (`routeTitleKey` is imported in `App.tsx:9`, old-deploy bug, resolve when quiet); `CARSUA-2A` still shows 27 events, last seen ~1 h before the check.
    - [ ] **After deploy (Caddy reload only; code done 2026-11-19 evening):** `csp_frame_script_src` += `https://static.cloudflareinsights.com` in `infra/Caddyfile` (owner's console showed `telegram-frame.html` loading `static.cloudflareinsights.com/beacon.min.js` against `script-src 'self' 'unsafe-eval' 'report-sample' https://telegram.org`; likely the real `CARSUA-2A/29` source, the earlier "JSD snippet" guess did not move the count). Check: `curl -sI https://carsua.app/telegram-frame.html` lists the host; open a sign-in popover with Telegram and confirm no beacon violation; `CARSUA-2A/29` get no event newer than the reload, then resolve. If 2A keeps growing the source is something else, read its `csp.sample` / `blockedUri`. New guard test `apps/api/src/csp/caddyfile-headers.test.ts` (rows used and defined, no `upgrade-insecure-requests` in Report-Only, frame-ancestors `'self'`, COOP set once, API never sets the Caddy-only headers).
    - [ ] **Cloudflare JSD decision (2026-11-19): keep it, enable Bot Fight Mode (owner, dashboard Security > Settings > Bot traffic).** Strict `script-src` stays without `'unsafe-inline'`; once enforced the browser blocks the JSD inline script (bot detection loses the JS signal, other signals still work). Its reports are already dropped by `isCloudflareJsd` in `apps/api/src/csp/helpers.ts` (no code change). After enabling: check `/api/csp-report`, Telegram callbacks and health checks are not challenged (free plan has no per-path exceptions).
    - [x] **Owner incognito walk 2026-11-19 (Chrome, Bot Fight Mode on):** Telegram popup login + account menu + sign out, Google sign-in (admin menu), 360 modal (CarShow360 images + pannellum), Save as picture, Telegram link preview and Meta Tags Toolkit preview, phone width: all work, no violation from our policy. Console noise is not ours: Turnstile iframe own CSP (`data:,` connect-src, source `normal?lang=en`), Google FedCM in incognito (`GSI_LOGGER FedCM get() rejects`, `Provider accounts list is empty`, `Prompt dismissed`). Still open: Wipeout on /play, Firefox/Safari, Telegram re-auth.
    - [x] **Owner walk 2026-11-19, part 2:** Telegram re-auth (Chrome), Firefox (plate page, 360 modal incl. Interior, WipEout modal on /play loads the PhobosLab menu, no new violation), Chrome /discuss (Disqus). Only Report-Only noise: the Cloudflare JSD inline scripts (2 `script-src-elem` at the end of the HTML, filtered by `isCloudflareJsd`), Disqus LiveIntent `liadm.com` (script, connect, frame; ignored by `IGNORED_BLOCKED_HOSTS`), Google frames own policy, Chrome `unload` Permissions-Policy error from Disqus bundles (not ours, our header only sets camera/geolocation/microphone), Firefox ignoring `accelerometer`/`gyroscope` in iframe `allow`. CarShow360 404 `ii-fl2023-gt-ii-11993` is the known dead URL. Still open: Safari.
    - [x] (done, see "Verified 2026-11-19 evening" above) Caddy drops `upgrade-insecure-requests` from Report-Only (console should lose the 17 red errors); web: Sketchfab `allow` += `accelerometer; gyroscope` (`Model3dModal.tsx`, the `accelerometer is not allowed` violation), redundant `allowFullScreen` removed where `allow` has `fullscreen` (`Model360Modal`, `Model3dModal`, `ExternalGameModal`), Google `initialize()` runs once (`initGoogleIdentity` in `lib/google-identity.ts`, the `[GSI_LOGGER] ... called multiple times` warning). Check the console on a plate page, the 3D modal and the sign-in popover.
    - [x] (2026-11-21: Sentry search `ancestors` / `frame-ancestors`, 14d, no events; treated as an extension frame in the owner browser) **Find the `frame-ancestors` source before enforcing:** `Framing 'https://www.google.com/' violates ... frame-ancestors 'self'` (Report-Only, ~5 per session, seen after opening the 360 / 3D / YouTube modals). A carsua.app document is being framed by google.com; open DevTools > Issues for the document URL or search Sentry `csp_directive:frame-ancestors`. Enforcing would block that frame. **Not reproduced 2026-11-19 (agent, MCP, fresh session):** opening the 360 modal, the 3D modal and the sign-in popover produced no `frame-ancestors` console message or Issue and no `www.google.com` frame from a carsua.app document. Google frames did load, but only inside the carshow360.net iframe (its own AdSense: `googleads.g.doubleclick.net`, `sodar/runner.html`, `recaptcha/api2/aframe`), and that page returned 404 for `ii-fl2023-gt-ii-11993` (dead URL, item below). The owner's own browser still logs it (extensions can add frames): read DevTools > Issues there, or Sentry `csp_directive:frame-ancestors`, then try YouTube, Winner 360, Disqus and Maps modals. Do not enforce until the source is named.
    - [ ] CarShow360 dead links: some `car_models_360` URLs 404 on carshow360.net itself (`/en/mazda/cx-3/i-9789`, Mazda 3 I generation, Passat Variant Elegance B9 2024), so the modal shows their 404 page. Check each URL when the table is scraped / exported and hide the ones that fail (their own `TimeoutError: Transition was aborted` console error is theirs).
    - Owner walk in incognito, 2026-11-19: email code and Telegram sign-in, Maps, YouTube, Sketchfab, carshow360 modal OK; Cloudflare Turnstile iframe `data:,` errors ignored (its own CSP). Still to walk at that time: Google sign-in, Winner 360, Wipeout on /play, image export, share, phone width, Firefox / Safari, Telegram link / re-auth / share photo (walked later that night in Chrome incognito + Firefox, see `docs/plan-done.md`: everything except Winner 360 and Safari). `CARSUA-2A` stayed at 27 events after the Telegram-frame `'report-sample'` deploy.
- [x] Offline home page (2026-11-17, web deploy): the top-stats and weight panels are hidden offline when no stats data is loaded (`stats` is online-only, ~14 MB; `SearchRoute.tsx`); the `/logos/` workbox route answers 404 via `handlerDidError` instead of a thrown `no-response` (`vite.config.ts`). Fuel / safety sections still show offline from their cached groups.
  - [x] (2026-11-21: header renamed in `infra/Caddyfile`, see below) ~1 week of real use (plate / VIN lookup, Google / Telegram / email sign-in, Turnstile, YouTube / Sketchfab / Maps / carshow360 / Winner embeds, Disqus, PostHog, share): watch the Sentry issues tagged `csp_directive`; add every legitimate host to the policy, ignore the rest. When clean: rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy` in `infra/Caddyfile`, re-walk the flows, update `security-checklist.md` §7 + finding #2. Do not enforce before then.
- [ ] Contabo security incident (notice emailed 2026-11-17: unauthorized access to Contabo systems on 2026-11-14, stopped; they reset all VNC passwords, rotated internal credentials, say no sign of personal data leaked; updates daily on their incident page, open it from the Contabo account, not the email link). Our VPS is a Contabo Cloud VPS 6, so check it:
  - [ ] Look for access around 2026-11-14 on the VPS: `last -a | head -30`, `lastb | head`, `journalctl -u ssh --since "2026-11-13"`; `authorized_keys` (root + deploy user) has no unknown key; `crontab -l` and `/etc/cron*`; `systemctl list-units --type=service` and `docker ps` show nothing unknown.
  - [ ] Contabo account: change the password and enable 2FA; re-set the VNC password in my.contabo.com if one was ever set (theirs was reset).
  - [ ] Rotate secrets: always `AUTH_SECRET` and the R2 / Cloudflare tokens (cheap); the rest (`POSTGRES_PASSWORD`, API keys, SSH keys) if the logs show anything odd. Keep the new values in the password manager (see "Recovery hardening (b)").
  - [ ] Watch Sentry, Cloudflare analytics and the healthchecks.io `backup` check for anything unexpected; rebuild + restore from R2 only if the log check finds something suspicious.
  - [ ] Revisit H5 (restrict SSH to our IP) and H6 (Cloudflare Tunnel) above in light of this.
- [x] HSTS `includeSubDomains; preload` in `infra/Caddyfile` (wiki step 17, deployed 2026-11-27). [ ] Submit carsua.app at hstspreload.org after ~2026-12-27 (a month of stable running; preload is hard to undo).
- [ ] Helmet header review (2026-11-17, research only, nothing changed; no `@fastify/helmet` dependency, it would duplicate Caddy + the `onSend` hook). Already covered: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` (better than Helmet's blanket `no-referrer`: share links override it), `Permissions-Policy`, HSTS (partial), CSP (Report-Only).
  - [x] `script-src-attr 'none'` is in the Report-Only CSP (deployed 2026-11-19, no new inline reports seen). `upgrade-insecure-requests` is left out of the Report-Only header on purpose (browsers ignore it there and log a console error per frame, 17 in one session): [ ] add it to `csp_site_*` in `infra/Caddyfile` when renaming the header to `Content-Security-Policy`.
  - [x] **CSP ENFORCED, deployed and curl-verified 2026-11-21; owner walked everything in Chrome except Safari (open: Safari desktop + iPhone, Sentry 2A/29 quiet check then resolve the old CSP issues)** — **CSP ENFORCED in code 2026-11-21 (`infra/Caddyfile`: both headers renamed to `Content-Security-Policy`, `upgrade-insecure-requests` added to the site policy via `csp_site_upgrade_insecure`; guard test flipped; all 2685 tests pass). After deploy (Caddy reload only):** `curl -sI https://carsua.app/ | grep -i content-security` shows an enforced header with `upgrade-insecure-requests`, same for `/telegram-frame.html`; walk (browser console, no blocked request): plate + VIN lookup, email / Google / Telegram sign-in, Turnstile, Maps / YouTube / Sketchfab / carshow360 / Winner 360, Disqus, translation download, Wipeout on /play, image export, share, phone width, Firefox / Safari. **Rollback:** rename the header back to `Content-Security-Policy-Report-Only` (drop `csp_site_upgrade_insecure`) and reload Caddy. Then update `docs/security-checklist.md` §7 + finding #2.
    - [ ] Safari (desktop + iPhone) walk under the enforced CSP (sign-in popups, 360 / 3D / YouTube modals, Maps, Disqus); then resolve CARSUA-2A/29/1S/27/28/2B/2P/2Q/2R in Sentry once nothing new arrives for a day.
  - [x] `Cross-Origin-Opener-Policy: same-origin-allow-popups` deployed 2026-11-19 (Caddy only; one value, an `onSend` copy sent it twice, which is invalid, and was reverted). Sign-in walked in incognito: email code and Telegram OK. [x] Google sign-in popup walked the same night in incognito Chrome and Firefox (see `docs/plan-done.md` "Helmet-style headers"). [ ] Safari (desktop + iPhone): Google and Telegram popup sign-in still to walk; a normal (non-incognito) Chrome profile and a real phone are not recorded either.
  - [x] `Origin-Agent-Cluster: ?1` and `X-Permitted-Cross-Domain-Policies: none` deployed 2026-11-19 (nothing in `apps/web` sets `document.domain`).
  - [x] No `X-Powered-By` (checked 2026-11-19).
  - [ ] Optional: `Cross-Origin-Resource-Policy: same-site` / `cross-origin` per route only, never site-wide (OG images and previews are fetched by other sites).
  - Skip: COEP `require-corp` (breaks the YouTube / Sketchfab / Maps / Disqus embeds), `X-XSS-Protection` (ignored by browsers), `X-DNS-Prefetch-Control`, `X-Download-Options` (legacy IE only).
- [x] Origin-level header fallback in `apps/api/src/main.ts` `onSend`: closed as not needed (2026-11-19). Authenticated Origin Pulls already rejects a direct-origin hit at the TLS handshake, and a copy of the new headers in `onSend` doubled Caddy's values (an invalid COOP), so it was reverted. Revisit only with Caddy `?` set-if-absent + `defer`.
- [ ] Postgres least-privilege roles (API user must not own schemas/DDL; separate migration role). Redis throttler: see the line below.
- [x] **Built 2026-11-22, awaiting deploy (section "Redis throttler store"; write-up in `docs/plan-done.md`; owner boxes there).** Redis-backed throttler storage (shared counters, survives restarts, covers the blue/green overlap). Original item text follows: **Step 2 of "Build order" (after the Twelve-Factor P2/P3 items, before any broker); also the prerequisite of the BullMQ mail queue** in the microservices section, so no longer "low priority". Use `noeviction` + `appendonly yes`; a cache needs `allkeys-lru`, so use a separate DB/instance if both are added. Global daily counter for paid third-party keys (Plate Recognizer budget is already capped; only needed if a RIA key is added). **Decision (2026-11-18):** self-hosted pinned container (Redis 8 or Valkey, BSD), not an external free tier: Redis Cloud free is 30 MB / ~100 ops/s, Upstash free is 500K commands/month (~8K throttled requests/day), and both add a network hop per request. Coarse per-IP limits can go to a Cloudflare rate limiting rule instead.
- [x] Swagger is off in production (`swaggerEnabled`: `ENABLE_SWAGGER` or non-production; `/api/docs` serves the SPA shell). [x] `/api/admin/*` verified 2026-10-31: all three admin controllers (`features/admin`, `digest`, `usage-admin`) carry a class-level `@UseGuards(AdminGuard)` (session + `role = 'admin'`, else 401/403); the dev-only `/api/dev/emails` controller is not registered in production. Optional: IP-allowlist at Caddy.
- [x] Secrets: production `AUTH_SECRET` / `POSTGRES_PASSWORD` differ from dev. Rotation **skipped by choice 2026-10-28**; rotate `POSTHOG_PERSONAL_API_KEY` and any other key shown in chat/screenshots if you consider it exposed.
- [ ] `robots.txt`/sitemap: verify `PUBLIC_SITE_URL` is the real origin, submit `sitemap.xml` in Google Search Console and Bing Webmaster.
- [ ] Licence decision, and a consent platform (TCF) only if ads go live. ✅ Cookie/consent done 2026-11-13: cookieless PostHog EU, no banner, click-to-load embeds, 14-day backup cap, legal pages ([docs/privacy-compliance.md](docs/privacy-compliance.md), [docs/legal-and-monetization.md](docs/legal-and-monetization.md)).
- [ ] Monitoring: ✅ UptimeRobot on `/healthz` + home (2026-10-28). Open: server Sentry is fully wired in code (`instrument.ts`, `deploy-api.yml`) and the GitHub secret `SENTRY_DSN` + variable `ENABLE_TELEMETRY=true` are set in the `production` environment (seen 2026-10-31). Open: confirm server events actually reach Sentry (re-run `deploy-api` if it ran before they were set; the DSN must be the Node project's), then a Sentry alert on 429 spikes; healthchecks.io checks + `HC_PING_*` secrets for the ingest crons; log retention/rotation.

- [ ] Recovery hardening (2026-11-07, see deploy.md "Recovery cases"): (a) on the VPS `rclone lsf R2:carsua-backups/full` and `…/archive` are non-empty after the 2026-10-28 ingest (else run `backup.sh archive` + `full`); (b) copy every `production` secret value (R2/Cloudflare tokens, `AUTH_SECRET`, `POSTGRES_PASSWORD`, SSH keys, API keys) into a password manager; (c) healthchecks.io `backup` check is green. Contabo Auto Backup deliberately not enabled.

### Backup policy (Phase 4)

**Current state (2026-11):** nightly `pg_dump` of `app.*` + the irreplaceable registry tables (14 days, R2), `full` dumps after each ingest **without** `app.*` (keeps 2), `archive` for the source ZIPs; see docs/deploy.md "Backups" and "Restore from R2". Purged accounts are re-deleted after a restore via the R2 deletion ledger. The original Phase 4 text below is kept for history.

The DB is fully derived and read-only — every row rebuildable by re-running
`ingest.ts`. Recovery is _re-ingest_, not _restore_.

- **Primary:** archive each downloaded source ZIP to R2/B2 at ingest time (~1.2
  GB now, +~110 MB/year). data.gov.ua replaces the current-year resource in
  place — this is the only guard against the portal altering/removing data.
  Already needed once in Phase 1 (see "2026 plate removal" above), so
  `ingest.ts --archive <dir>` exists from Phase 1 on, writing to a local dir
  until this graduates to R2/B2 here.
- **Secondary:** `pg_dump -Fc` once after each successful monthly ingest, keep 2-3.
- **No nightly job.**
- ⚠️ **The first user-writable table (Phase 5) flips this to nightly `pg_dump
--schema=app` + WAL archiving / PITR immediately.**

### Rate-limit policy (Phase 4/5, starting points — tune from PostHog)

Threat: a scraper enumerating plates to dump the registry; login brute-force;
blowing the rate-limited RIA key.

**Edge — Caddy `rate_limit`, per IP, `429` + `Retry-After`:** all paths 120/60s;
`/api/*` 60/60s **and** 1000/1h; `/og/*` 300/60s.

**App — `@nestjs/throttler`, tracker keyed on `userId` when authed:** global
`short` 10/1s, `medium` 60/60s, `long` 600/1h; `/api/plate/:plate` 100/60s;
`/api/vin/:vin` 30/60s; `/healthz` + `/api/auth/me` skip; `/og/*` skip (Caddy
owns it). (P2) `/api/ria/similar` 20/60s per IP **+ a global 5000/day Redis
counter** protecting the shared key. (P5) `/api/auth/login|register` **5/15min
keyed on the body email** + 20/15min per IP.

## Result page load order and skeletons ✅ 2026-11-19, deployed

✅ Hero never waits for the photo list, always-on photo strip with 250 px lazy thumbnails, hero / card / search-button skeletons, chips collapse on every viewport. Write-up `docs/plan-done.md` "Result page load order and skeletons"; conventions in `docs/features-reference.md` (wiki photo colour filter, "load order").

- [ ] **After deploy (web only, no migration, no env, no API change):** open a plate page on a phone (390 px) and on desktop with DevTools throttled to Slow 4G and cache disabled: hero skeleton + 3 thumbnail placeholders + card skeleton appear first, the real hero and card replace them with no visible jump, the footer is not visible while loading, the four search buttons are there from the first paint; chips show 3 rows + "Show more" on desktop too. Re-run Lighthouse in incognito (mobile) on `/BC6743PH` and compare with 42 / LCP 21.6 s / CLS 0.112.
- [x] Lighthouse after deploy of the skeletons (2026-11-19, /BC6743PH, mobile, Slow 4G, NOT clean incognito: IndexedDB banner): perf 44 (baseline 42), LCP 14.6 s (21.6), CLS 0.006 (0.112), FCP 7.8 s, TBT 520 ms, SI 7.8 s; /KA5433HB gave 45 / 14.4 s. CLS fixed; LCP and FCP still bad. Network list (clean profile, Slow 4G, 4x CPU): hero is a 206 KB Commons 1280 px thumb (not the heavy part); ~95 `modulepreload` chunks in the HTML (probable FCP / long-task cost); `preloadHints()` preloads the background avif with fetchpriority=high, competing with the hero; CF challenge script 302. Image rows (2.7 MB delivery, 3 MB cache lifetimes, total 4.6 MB) still without URLs.
- [x] Trace after deploy of the hero preload + avif priority drop (2026-11-19, clean isolated profile, mobile, Slow 4G, 4x CPU): hero preload works (starts 0.65 s, reused). FCP 9.7 s, LCP 10.2 s (a 10 px credit text; the hero `<img>` paints at 11.5 s), CLS 0. Dropping `fetchpriority=high` from the avif changed nothing (both images still end ~9.1-9.3 s). **Critical path = the `ua` dictionary chunk (178 KB gz / 668 KB decoded):** requested only at 3.2 s (after the async `lang-preload` script, low priority) and done at 9.0 s, gating the first render; main thread idle until ~6 s. Fix (v2.1417): `ua` is now a static `<link rel=modulepreload>` from `preloadHints()` (the script only adds ru/en).
- [x] Re-trace after v2.1417 (2026-11-19, same setup): `ua-*.js` now starts at 0.67 s (was 3.2 s) but still ends at 8.7 s; FCP 9.4 s (9.7), LCP 11.1 s (10.2; the LCP element is now the hero IMG, as intended), CLS 0.01. Not a win on its own: the page is **bandwidth-bound**. ~1.05 MB (brotli, all CF HIT) is transferred before 9.3 s on the emulated 1.6 Mbps link: 104 chunks 273 KB + `ua` 178 KB + background avif 212 KB + hero 201 KB + CSS 21 KB + entry 33 KB; the two image preloads take ~40% of the pipe while the render-gating JS waits.
- [x] Lever 1 built (2026-11-20, API only, no web bump): `injectMeta` now removes the background-avif `<link rel=preload>` when the meta block carries the hero preload (backdrop checked on mobile: only a dim blur behind header/card, loads later from CSS).
- [x] Re-trace after lever 1 (2026-11-20, same setup): **no change**, FCP 9.66 s, LCP 11.13 s (hero IMG; TTFB 0.56, load delay 0.87, load 7.66, render delay 2.04). The avif no longer preloads (starts 9.1 s from CSS, was an HTTP-cache hit in this profile, so it was likely never the big pipe hog). ~977 KB on the wire before 9.7 s. New finding: **`esm-*.js` = Sentry core (147 KB) starts 7.4 s and ends 9.55 s, right at FCP** - `initTelemetry()` imported it immediately from `main.tsx`.
- [x] Lever 1b deployed (v2.1420, web): Sentry (and so PostHog) wait for first-contentful-paint (`afterFirstPaint()` in `lib/telemetry.ts`, 15 s fallback). Re-trace (2026-11-20, same setup): **FCP 8.15 s (9.66), FCP-paint 4.86 s, LCP 10.03 s (11.13; TTFB 0.56, load delay 0.10, load 6.86, render delay 2.51), CLS 0.01**. `esm-*` (Sentry) now starts at 8.19 s, after FCP; Sentry envelope sent at 11.0 s and PostHog at 11.2 s, so both still start. ~876 KB on the wire before FCP (977). `ua` ends 7.37 s, `en` 3.17-6.97 s, `vendor-react` ends 5.85 s. Still bandwidth-bound. TODO: confirm an error thrown after load shows up in the Sentry dashboard (the envelope POST is proof that it sends).
- [x] Dictionary split rejected (2026-11-20): by brotli size the route-only prefixes (about, compare, roadSafety, install) are ~20 KB of 137 KB `ua` (~0.1 s on Slow 4G); `legal` / `read` / `alarms` keys are used by the shell and result card (raw-id flash risk). Preloaded JS is 452 KB brotli, `ua` 182 KB of it; the hero (201 KB, `fetchpriority=high` preload from 0.65 s) shares the pipe with it.
- [x] Lever 2 deployed and verified (2026-11-20, API only, no web bump): the server hero `<link rel=preload>` is now `fetchpriority="low"` (`renderHeroPreload` in `meta.ts`); `WikiHeroImage` `<img fetchPriority="high">` upgrades the in-flight request once the app mounts. **After deploy:** re-trace; expect FCP earlier than 8.15 s with LCP about the same (10.03 s). If LCP gets clearly worse (> 11 s) revert to `high`. **Re-trace result (/BC6743PH, 412x823x1.75, Slow 4G, CPU 4x, ignoreCache):** FCP 8.00 s (was 8.15), LCP 9.51 s (was 10.03; TTFB 0.56, load delay 0.10, load 6.85, render delay 1.99), CLS 0.01, ~871 KB on the wire before FCP (117 resources). Kept `low`. Still bandwidth-bound: ua 178 KB lands at 7.4 s, hero 201 KB at 7.5 s, en 130 KB at 7.0 s (en loads for the English browser too). Sentry envelope POST at 10.3 s. Next: lever 3, cut what is fetched before FCP (non-first-render modulepreloads, en chunk).
- [x] Lever 3 deployed and traced (2026-11-20, v2.1425, web): the `ua` fallback dictionary no longer gates the first render of en/ru visitors. `loadLang(lang, deferFallback)` awaits only the visitor's own dictionary for the starting language and loads `ua` after the window `load` event (i18next `bindI18nStore: 'added'` re-renders when it lands); a language switch still awaits both. `preloadHints()` no longer emits the static `ua` modulepreload; the `lang-preload` script is now a classic (non-async) script in `head-prepend` and preloads the visitor's own dictionary, `ua` included. en misses 516 of 5682 `ua` keys (`vin.var.*`, plural forms, `uaAuctions.group.count_*`). **After deploy:** re-trace `/BC6743PH` (en browser: expect ua 182 KB gone before FCP, FCP/LCP about 0.9 s earlier) and again with `?lang=ua` (ua visitors must not regress: the ua preload now starts after the sync script, not from the HTML). Check no raw keys flash on the plate page in en, and a ru visit. If ua visitors regress, put the static ua hint back and only skip the en/ru fallback. **Re-trace (clean isolated contexts, same setup):** en-US: FCP 6.86 s (was 8.00), LCP 8.96 s (was 9.51), wire before FCP 692 KB (was 871), ua no longer fetched before FCP; no raw keys in the page text. `?lang=ua`: FCP 6.33 s, LCP 7.19 s, 562 KB before FCP, no regression visible (no clean pre-change ua baseline; the old en trace was 8.00 / 9.51). Caveats: the service worker installed during the first load serves some chunks (ua showed 3 ms), so absolute numbers are optimistic; a second navigation in the same context is NOT a cold load (TTFB 2 ms), always use a fresh isolated context. The sync `lang-preload` script took 1.3 s to arrive on the ua run (it now gates the ua request start at about 1.9 s, was 0.66 s): watch this, a possible follow-up is moving the language pick to a tiny sync script served inline-free earlier or to the API HTML. ru not traced.
- [x] Releases split by month (2026-11-20, v2.1427, web, built not deployed): `packages/shared/src/releases/<yyyy-mm>.ts` per month + `releases/core.ts` (types, `item`, `RELEASE_MONTHS`); the barrel `releases.ts` stays for the API digest. Web loads months via `routes/releases/months.ts` (`releaseMonthQuery`, `latestReleaseItemsQuery`): /releases fetches the newest month (30 KB gzip; was ~71 KB for all, 3 months: 3.5 / 30 / 38 KB), others on open (all under a tag filter, hover prefetch), the bell only the newest. Not on the plate page critical path, so no FCP/LCP change expected. Language split not needed (month chunks are small).
- [x] (verified on prod 2026-11-20, v2.1428) After deploy (releases split): open /releases on a cold profile, Network shows one `2026-11-*.js` chunk; expanding October fetches `2026-10-*.js`; a tag filter loads all three; the bell dropdown shows the 5 newest items.
- [x] Lever 1 (lazy-load the small preloaded chunks) rejected (2026-11-20, measured on the built `index.html`): 104 modulepreloads, the 5 big vendor chunks + `dist` are ~187 KB gzip of ~250; the long tail is tiny (largest `UaAuctionCheck` 5.5 KB gzip, then `queries` 6.2, `api` 4.9, `helpers` 4.8, everything else 0.8-3 KB). Lazifying every candidate (UaAuctionCheck, PhotoZoomDialog, ShareQrButton, FavoriteLabelsButton, WantedRecentList, export-verify, bluesky, community) saves ~15-20 KB gzip, ~0.1 s on Slow 4G, and needs a Suspense fallback per spot (layout-shift risk on the plate card). Not worth it; the remaining FCP cost is the vendor chunks and the HTML/hero, not the tail.
- [x] Sentry issues triaged (2026-11-20, 7d feed, code in v2.1428 web + API): `CARSUA-3` (Vite HMR import error from localhost:5173) - web Sentry no longer starts on localhost / 127.0.0.1 (`telemetry.ts`, test); `CARSUA-2S` (`NHTSA decode failed: status 503`) - API `ignoreErrors` for NHTSA 5xx / fetch failed (`instrument.ts`; the web already shows a retry state). No code change, resolve in Sentry: `2T` (`WikiService is not defined`) and `A` (`routeTitleKey is not defined`) are one-off dev-reload errors (both imports exist), `1D/1E/1F/2G/2H/2E` (`Failed query` on tables/columns that migrations 0026/0028/0067/0085 create, 7 days old, 1 user, 2-4 events: a DB without the migrations, i.e. a deploy before `db:migrate` or a dev DB), `2A/2Q/28` (CSP: noise filters + the Caddy `huggingface.co` rule are deployed; last seen before the deploy; `/cdn-cgi/rum` is deliberately still reported).
- [x] Sentry 24h check (2026-12-17, feed screenshot, nothing queried live): `CARSUA-32/33/3A/3B` (`NHTSA request failed` / `NHTSA safety ratings request failed`, 502 on `/api/nhtsa/recalls|complaints`, `/api/safety`, 40 events) are NHTSA upstream failures that the old `ignoreErrors` regex (`NHTSA decode failed`) no longer matched; `instrument.ts` now ignores both fixed messages. Left as is: `3E` (`POST /api/contact`, `Could not deliver the message`, 1 event: the mail provider failed, check Resend), `3D` (`ThrottlerException` on `/api/csp-report`, 1 event: `AppThrottlerGuard` already maps it to 429, likely a flood probe or an old build), `3C` (`x.test/a.png` CSP probe), `4` (`EADDRINUSE :3000`, dev double start), `22` (pg `terminating connection due to administrator command` = a Postgres restart), `39` (`Failed query` on `/auctions/prices`, check the migration is applied on prod), `38` (`AudioContext is closed`, `/race`), `36` (devtools extension). `2A` (`script-src-elem blocked inline`) was still seen 4 h ago (22 events, 21 users): the check below stays open.
- [ ] After deploy (Sentry): resolve `CARSUA-32/33/3A/3B` and the one-offs above; resolve the issues listed above; if `1D/1E/1F/2G/2H/2E` or `2A/2Q/28` show a new event after the deploy, they are real, check the environment tag and `docs/deploy.md` migration order.
- [ ] Next levers (pick by measuring each, one per deploy): (1) ~~skip the background-avif preload~~ done, see above; (2) split the flat 668 KB `ua.json` (5682 keys; by prefix: about 68 KB, vin 58, read 50, section 36, rdw 33, safety 26) so `about.*` / `legal.*` / `read.*` load lazily (needs a per-namespace loader in `i18n/index.ts`; missing keys would flash raw ids, so only for routes that do not render them first); (3) coarser chunks (104 modulepreloads) / drop modulepreload of chunks not used on the first paint; (4) CF beacon + `/cdn-cgi/rum` chain (7.1 s, probably non-blocking) and Sentry (~12 s) are off the critical path.
- [ ] Lighthouse follow-ups (remaining: Early Hints decision; hero Wikimedia image size/preload (it is the LCP element, ~6 s load on Slow 4G); thumbnail fix verified on prod 2026-11-20: all strip requests on /BC6743PH are 250px- files, the first hero request is the only one with visible transfer, ~206 KB; the rest are cross-origin so transferSize reads 0). Re-trace after the fix (/BC6743PH, mobile, Slow 4G, CPU 4x, fresh context): en FCP 7.0 s, LCP 7.9 s (was 6.9 / 9.0); ?lang=ua FCP 7.6 s, LCP 8.4 s (was 6.3 / 7.2). Within run noise: the LCP element is the hero Wikimedia thumb (load duration 5.8-6.1 s of the LCP), not the strip, so the strip fix saves bytes but not LCP. lang-preload took 1.7 s and ua-*.js finished at 4.3 s. Image rows traced 2026-11-20 via network list (`lighthouse_audit` has no performance category): the 2.7 MB / 3 MB were the Kia strip - 9 Wikimedia photos at 1280 px (~2.4 MB) because `commonsThumbUrl` only matched `upload.wikimedia.org` URLs with no query, while the API returns `thumb.wikimedia.org/...?utm_source=...`; FIXED (regex accepts both hosts + query, v2.1431; verify after deploy the strip requests `250px-` files). The "cache lifetime" bytes are the same third-party Wikimedia images (no `Cache-Control` we control); our own assets are `max-age=31536000, immutable`. Server-side preload of the plate page's hero image (done 2026-11-19: `heroPreload` in `spa.controller.ts` adds `<link rel=preload as=image crossorigin>` from `WikiService.peekImage`, storage only; verify after deploy that the request starts before the JS and is reused, no "preloaded but not used" warning); decide on Cloudflare Early Hints; explicit `width` / `height` on images (checked 2026-11-20, REJECTED: 54 `<img>` tags lack the attributes, but the plate-page ones sit in slots sized by CSS - `aspect-video` in `VehiclePhotos`, `h-full w-full` in the `WikiHeroImage` / `StripThumb` skeleton slots, fixed `h-4 w-5` flags and logos - so they cannot shift; the only free-sized one is the user photo in `PhotoThumbnail` (`max-h-64`), whose size is unknown before load and is not on the load path; the Lighthouse row is cosmetic here); touch-target sizes; an `/api/summary` aggregate only if a trace shows the ~15 model-keyed requests on the critical path.
- [x] Hero 960 px verified on prod (2026-11-20, trace `trace-en-960.json`, v2.1435 deployed): the hero is ONE `960px-` request from the preload (start 0.67 s, done 5.98 s; load duration 5.3 s vs 5.8-6.1 s), FCP 6.8 s, LCP 8.9 s (render delay 2.9 s, worse than 1.4-1.7 s: noise or the late 1280 px request below). Found: the ambient background override (`use-car-hero-image-actions.ts`) re-downloaded the same photo at 1280 px from CSS at 9.0 s (583 ms, competing at the tail); fixed in v2.1437 (same 960 URL). DEPLOYED and re-traced on prod (2026-11-20, PR #221, fresh isolated context each, mobile 412x915@1.75, Slow 4G, CPU 4x, `C:\tmp\trace-{en,ua}-1437.json`): NO `1280px-` request in either (en and ua list one `960px-` hero from the preload plus a second `960px-` request, the ambient CSS background with the same URL; 250 px for the strip). en: TTFB 0.56 s, hero load duration 5.3 s, LCP 8.4 s, render delay 2.4 s (was 2.9 s); ua: LCP 8.6 s, render delay 2.6 s. The LCP is hero-download bound (5.3 s) and the remaining render delay is main-thread/JS work after the image arrives, so there is no further image lever; the next LCP lever is the dictionary shrink below. (A repeat trace in the SAME context is served by the service worker, TTFB 2 ms - always open a new isolated context per trace.)
- [x] Hero photo 1280 -> 960 px (2026-11-20, v2.1435, deployed and verified, see the trace line above): the hero `<img>` and the API `<link rel=preload>` (`spa.controller.ts` `heroPreload`) now both use `commonsThumbUrl(url, HERO_THUMB_WIDTH)` (moved to `packages/shared/src/commons-thumb.ts`; 960 is a standard step, ~720 device px needed on a 412 px phone at 1.75x; zoom dialog and recolor keep the stored 1280 URL). Preload and `src` must stay the same URL or the preload is wasted. After deploy: re-trace `/BC6743PH` en and `?lang=ua` (fresh isolatedContext), check the hero request is `960px-` and reused from the preload (one request), record FCP/LCP and the hero load duration (was 5.8-6.1 s).
- [ ] Hero `preconnect` (2026-11-20, API only, no web version bump): checked the hero request path. The hero `<img>` already has `fetchPriority="high"` and the image decode/download are off the main thread (a worker fetch would lose the preload and the LCP candidate, rejected). The API preload is deliberately `fetchpriority="low"` (JS + dictionary win the slow link first), and there was NO `preconnect` to the photo host, so the Wikimedia DNS/TCP/TLS handshake started late. `renderHeroPreload` (`apps/api/src/spa/meta.ts`) now emits `<link rel="preconnect" href="<photo origin>" crossorigin>` before the preload (test in `spa.controller.test.ts`). After deploy: re-trace `/BC6743PH` en in a fresh isolated context and compare the hero request start / load duration (was start 0.67 s, load 5.3 s) and LCP (8.4 s). If no gain, keep it (harmless) and the next lever is the same-origin hero proxy (Cloudflare-cached, fixes the 128 KB "cache lifetime" flag; needs license/attribution and Wikimedia bot-rule care).
- [ ] Shrink the language dictionaries (2026-11-20, research done, no code; supersedes lever (2) above). Facts: `ua` 685 KB raw / 181 gz / 137 br (5691 keys), `en` 419 KB / 135 gz / 109 br (5175 keys), `ru` 698 KB; top prefixes in `ua`: about 68 KB, vin 58, read 50, section 36, rdw 33, safety 26 (116 prefixes, ~40% in the top six); non-ua starts also download the FULL `ua` as fallback after `load` although `en` lacks only ~516 keys (~9%). 421 `t(\`...\`)`template calls, so keys cannot be extracted statically: packs are owned by prefix. Plan, in order: (0) measure which keys the result page uses on first paint (one-off script wrapping`i18n.t`in a cold`/BC6743PH`load, en and ua) to size the core pack; (1) build-time DELTA fallback (only keys the language lacks vs`ua`, replaces the 137 KB fallback download for en/ru; cheapest, biggest win); (2) keep ONE source JSON per language and split at build by prefix (Vite plugin/script) into a core pack + per-feature packs, loaded with the route/`LazySection`chunk in parallel (no raw-key flash), whole-route content pages first (about, legal, read, install, stats, roadSafety, wanted, compare), then vin/rdw/safety sections. Guards: dev/Sentry missing-key handler, a test that each file's`t('prefix.`usage is covered by its declared packs, test helper that loads packs, packs stay in the SW precache (check an offline route),`meta.ts`preloads the core chunk (and the route's pack). Expected: first-view lang payload ~40-50 KB br instead of 137 (about 0.5 s of shared bandwidth on Slow 4G, LCP stays hero-bound); the real value is that growth toward 6000 keys stops costing first load. Update`docs/features-reference.md`(i18n) and the`CLAUDE.md` i18n convention when done.
- [x] Dictionary research steps 0-2 measured/designed (2026-11-20, no code). Step 0 (dev server, cold `/BC6743PH`, wrapped `i18n.t` + `changeLanguage` re-render, mounted components only): en and ua both use 250 distinct keys = ~21.5 KB raw, ~10 KB gzip (about 4% of 5691 keys; top prefixes field 36, verification 31, result 19, summary 19, rdw 10, plate 9, nav 8, search 8). Below-the-fold `LazySection` keys and other routes' layout keys are not in it, so a real core pack is ~30-40 KB raw, ~12-15 KB br. Step 1 facts (offline, flat JSON): `ru` lacks 0 keys vs `ua` (full copy, needs NO fallback), `en` lacks 516 (309 `vin.val.*`, 142 `vin.var.*`, 11 `vin.vv.*`, plurals), delta = 26.6 KB raw / 8.6 KB br vs the 137 KB br full `ua` fallback; neither has keys `ua` lacks.
- [x] Dictionary step 1: delta fallback (~1 h + deploy; do first, saves ~128 KB br for en, 137 KB br for ru). A build script/Vite plugin writes `en.fallback.json` (keys of `ua` missing in `en`) from the source JSONs; `loadLang(lang, true)` loads the language, then (deferred to window `load` as today) the delta only for en, nothing for ru; `FALLBACK_LANG` stays `ua` for `ua` itself. `lang-preload` / `meta.ts` unchanged (the delta stays deferred). Test: delta + `en` = every `ua` key. Update the loader comment in `i18n/index.ts`, `docs/features-reference.md` (i18n). After deploy: re-trace `/BC6743PH` en and `?lang=ua`, confirm no full `ua-*.js` download on en/ru. Done 2026-11-20: `apps/web/i18n-fallback-plugin.ts` (virtual `<lang>.fallback.json`), `FALLBACKS` in `i18n/index.ts`, `i18n/fallback.test.ts`.
  - [x] After deploy (Dictionary step 1): re-trace `/BC6743PH` en and `?lang=ua` (and ru) in a fresh isolated context per trace; confirm no full `ua-*.js` download on en/ru (en fetches only the small `_i18n_en-core-delta-*.js` after `load`; since step 2a slice 1 the chunks are `_i18n_<lang>-core-*.js` + route packs like `_i18n_<lang>-about-*.js`).
- [x] Dictionary step 2a, slice 1 (2026-11-20, v2.1441): mechanism + route-exclusive packs `about`, `admin`, `profile`, `settings`, `sitemap`, `alternatives`, `discuss`, `relax` (`ua` core 595 KB raw / 120 KB br instead of 685 / 137; en core 363 KB / 95 br; About alone was 42 KB of it). See `docs/features-reference.md` "Language dictionaries".
  - [x] After deploy (2a slice 1): open `/about`, `/settings`, `/profile` in en/ru/ua (fresh context): the pack chunk loads with the route chunk, no raw keys, switching language on `/about` shows translated text; offline (SW) `/about` works. Checked on prod 2026-11-20 (v2.1442, same-origin iframes per route/lang, one browser context): pack chunks load with the route (about, settings, profile, install, legal, alarms+roadSafety, road-safety, read/safety) in en/ru/ua, no raw keys, no full `ua` on en/ru, `/BC6743PH` clean. Not checked: offline SW `/about`, language switch on `/about`, `/settings` and `/profile` bodies (they redirect for a signed-out visitor).
- [x] Dictionary step 2a, slice 2 (2026-11-20, v2.1442): `PackDef.keep` (core exceptions for shared users) + packs `install`, `legal`, `alarms`, `roadSafety` (multi-owner, loaded by road-safety / alarms / read-safety routes). Deploy check: /install, /privacy, /alarms, /road-safety, /read/safety in en/ru/ua, no raw keys, AlarmBackground labels on home.
- [x] Dictionary step 2a, slice 3 (2026-11-20, v2.1443): packs `compare`, `stats`, `read`, `size` (`size` tabs via `lazyWithPacks`), see `docs/features-reference.md` "Language dictionaries". `wanted` deliberately stays core (only ~2 KB route-only).
  - [x] After deploy (2026-11-20, prod trace done): trace /compare, /stats, /read, /read/sizes, /read/body-types, /read/generations, /read/safety, /read/vin and a catalog model page (size tabs: open all four, compare chip/tray, example plates) in en/ru/ua: no raw keys, no full ua chunk on en/ru, pack chunks load with their routes.
- [x] Dictionary step 2b (2026-11-20, v2.1448): packs `safety` and `vin` (loaders: SearchRoute/VinResult importers, catalog ModelSections, read routes, export action). `rdw` stays core on purpose (eager `RdwSpecs.helpers` builds its labels; see `docs/features-reference.md` "Language dictionaries"). Left optional: a dev/Sentry missing-key handler.
  - [x] After deploy (step 2b, traced 2026-11-20 on v2.1450): trace a plate page (e.g. `/BC6743PH`), a VIN page, a catalog model page, `/safety` and `/read/safety` in en/ru/ua (isolated context + same-origin iframes): no raw keys, `_i18n_<lang>-vin-*` / `-safety-*` chunks load with them, no full ua chunk on en/ru, export (copy all info) still has its texts, offline result card still renders.
  - [x] After deploy (v2.1450, stats keys): `/` and `/read/extremes` clean in en/ru/ua; copy-all-info export keeps its texts; offline reload of a cached plate renders the card with no raw keys. Found and fixed on the way: home stats panels (`stats.top.` / `stats.weight.` kept in core) and `/read/extremes` (loads the `stats` pack).

## Phase 5 — accounts (login + favorites + search history), conditional

Additive to the Nest + Postgres stack; no rewrite.

### Stage A — Google sign-in + paid-feature opt-ins ✅ BUILT (2026-10-06)

Full write-up (flow, DB, API, web, tests) in `docs/plan-done.md` ("Accounts, stage A"). Resume points only:

- **Setup:** Cloud Console → Credentials → OAuth client, type Web → Authorized JavaScript origins `http://localhost:5173`, `http://localhost:3000` (+ the prod domain; redirect URIs are not used) → `GOOGLE_CLIENT_ID` in
  `apps/api/.env`. Unset = the popover says "not configured". Consent screen in Testing mode only admits listed test users.
- **Admin = DB only:** `UPDATE app.users SET role='admin' WHERE email='you@gmail.com';` (the user must have signed in once).
- **Add a paid feature:** extend `PAID_FEATURES` (`packages/shared/src/account.ts`) + `paid.<id>.*` i18n + `PAID_FEATURE_ICON` + `APPLIES_TO` in `PaidFeatureSections`.
- **Since 2026-10-08 the site shows no "paid" wording:** nav/page title say "Features", `AVAILABLE_PAID_FEATURES` is empty, so the opt-in toggles, Save button and result-card placeholder are hidden until a feature is built ("Similar ads on AUTO.RIA" is listed under "Under consideration").
- **⚠ Route clash:** `/features` is the feature-toggle page today, but [docs/FEATURES_PLAN.md](docs/FEATURES_PLAN.md) (planned, not started) wants `/features` for the **feature guide** (+ `/features/changelog`). Decide
  before building the guide: rename the toggles to e.g. `/plan` or `/account/features` (cheap now — it is only `App.tsx`, the sidebar/menu links, `ROUTE_TITLE_KEYS`, the two redirects' source files and the `nav.features` string) or
  rename the guide. The guide also wants a header bell next to the layers/login buttons — mind the right-hand header order (layers · login).
- Flip the backup policy to nightly `pg_dump --schema=app` the day this ships to prod.

### Stage B — what to unlock behind the opt-ins (research, 2026-10-06)

Ship each as its own small slice, cheapest/most-certain first, each gated by its `PAID_FEATURES` flag and allow-listed to
specific users (admin + testers) before opening up:

1. **RIA average price** (`ria_avg_price`) — `developers.ria.com` `average_price` endpoint (same key as Phase 2). Needs the
   brand/model/year→RIA id matrices (Phase 2 `ria_marks` table). Cache per (make, model, year) for 24 h — the average barely moves.
2. **RIA similar ads** (`ria_ads`) — Phase 2 `GET /api/ria/similar`; per-user throttle + global daily counter on the shared key.
3. **Platesmania** (`platesmania`) — only if a token is affordable (~5000 RUB/month and rising with requests per the owner);
   cache by plate aggressively, since per-request pricing makes repeats the cost driver.
4. **Foreign auction history by VIN** (`auction_history`) — no official API exists; resellers (e.g. auction-api.app quote:
   history API $100/mo for 30k requests … $450/mo for 500k; VIN decoder $0.75 full; window sticker $6) front scraped
   Copart/IAAI data. Treat as **unverified-source risk**: get a trial key, spot-check 20 known VINs against the
   `bid.cars`/Copart pages before buying, keep the provider behind an interface so it can be swapped, never block the
   free result on it.

**Pricing model (recommendation):** monthly subscription with one bundle, not per-feature billing and not pay-once.
Costs are recurring per-request fees, so one-off payment loses money on heavy users; weekly adds churn/support for no
gain. Concretely: free tier = today's app; **Plus** (monthly, UAH, via monobank/WayForPay recurring) = RIA price + ads
(cheap, shared key); **Pro** = adds auction history with a monthly VIN quota (the only feature with hard marginal cost).
Keep the checkbox UI for _opt-in/consent_, but let the plan decide what is allowed server-side (`user_features` becomes
"requested", plus an `entitlements` check). WayForPay ~2.0% / LiqPay ~2.75% / monobank recurring all support tokenised
card-on-file subscriptions; revisit with real quotes.

### Stage C — AUTH backlog (deliberately skipped in Stage A, in rough order)

- **Cloud sync** of favorites + search history — ✅ built (2026-10-07, `app.user_saved_entries`, migration 0035; see
  `docs/plan-done.md` "Accounts, stage A+"). Other Google-login perks: per-user saved vehicles with notes, plate watch
  alerts (re-check on ingest, notify by email), export of all personal data, "my lookups" analytics.
- **Favorite labels — built** (no longer "coming soon"): ≤ 10 labels per user in `userSettings.labels` (managed on
  `/settings` → Labels, colors auto-assigned from the `--label-N` HDR palette), label ids on each favorite
  (`app.user_saved_entries.tags`, migration 0037), tagged from the result card / favorites list. Still open: filter chips on
  `/favorites`; unique (case-insensitive) label names; a server-side cap on `labels` beyond the Zod `.max(10)`.
- **Background settings** — ✅ built (2026-10-07: `/settings`, `app.user_settings`, migration 0036; ≤ 5 presets, default
  layer, saved streams). Original brief: per-user control of the page background — which layers are on (live layer
  vs. photos) and photo adjustments (brightness, blur, …). Today's background mode lives in Zustand/localStorage
  (`background-store.ts`, `live-background-store.ts`, `BackgroundDevPanel`): build the UI against those stores first (works
  signed out), then sync the chosen values to `app.user_settings (user_id, jsonb)` so they follow the account.
- **Profile page `/profile`** (the menu then shrinks to name · Paid features · Profile · Sign out; account deletion
  moves here, out of the dropdown). Sections: **Identity** (avatar/name/email from Google, read-only; role; member
  since) · **Sign-in methods** (Google linked; later "set a password" / change password / link another provider / change
  email) · **Devices** (active sessions with user-agent + last seen, revoke one, "sign out everywhere" — `app.sessions`
  already has the data) · **Plan & paid features** (today's `/features` toggles, later subscription + billing history)
  · **My data** (cloud-sync switches, labels, background settings, **export as JSON**) · **Notifications** (email opt-in for
  plate alerts) · **Danger zone** (delete account). Security-sensitive actions — change email, set/change password,
  link/unlink a provider, delete — need a **recent re-login** ("sudo mode", e.g. sign-in < 10 min old) and live only
  here, never in the dropdown. Deletion today = the confirmation dialog (`DeleteAccountDialog`); on `/profile` add a
  re-auth step (password if the account has one, else a fresh Google sign-in) and a **14–30-day grace period**
  (soft-delete flag, sessions revoked at once, "undo" link by email, hard-delete by a scheduled job).
- ✅ **Email sign-in (passwordless code + link), `/profile`, sudo mode, devices, new-device mail, deletion grace built (2026-10-13)** — conventions in
  `docs/features-reference.md` "Accounts", write-up in `docs/plan-done.md`. Still open: notification opt-out for the new-device mail, filter/notify
  settings on /profile, optional password on top (below), passkeys.
- **Email + password (not planned any more — passwordless chosen):** `credentials` table (argon2id), email confirmation, forgot/reset password (single-use hashed
  tokens, 1 h TTL), change password, session list/revoke, login throttle 5/15 min per email + 20/15 min per IP (see
  rate-limit section). Needs a transactional email provider (Resend/Postmark/Brevo free tiers; Brevo or SES if cost
  matters), SPF/DKIM on the domain, and email templates (ua/ru/en). Prefer Better Auth over hand-rolling this part.
  **Not built yet** (checked 2026-10-13: Google + Telegram sign-in exist; no password/email login). Consider a
  passwordless **email magic link / one-time code** first (no password storage, same mail provider, single-use hashed
  token, 15 min TTL, same throttles) and add the password on top only if wanted.
- ✅ **Telegram login built (2026-10-13)** — see `docs/features-reference.md` "Accounts"; write-up in `docs/plan-done.md`. Still open: "add email" on `/profile` for linking/recovery. Original plan: (best fit for the UA audience, free, no review): Login Widget → `POST /api/auth/telegram`
  verifies the payload (HMAC-SHA256 keyed with SHA256(bot token) over the sorted `data-check-string`, `auth_date` ≤ 1 day
  old). Keys: bot token (from @BotFather, **secret**, env `TELEGRAM_BOT_TOKEN`) + bot username (`TELEGRAM_BOT_USERNAME`,
  public), domain set via `/setdomain` (needs https, so test through a tunnel). Telegram gives **no email** → identity
  `(telegram, <numeric id>)` only; `users.email` is nullable or a placeholder, so decide this before the migration, and
  offer "add email" on `/profile` to enable linking/recovery. Also needs `auth_identities` linking by provider subject
  (never by unverified email).
- ✅ **Header What's-new bell + lazy-panel skeletons (2026-10-27):** unread dot from a localStorage seen-date, latest-5 dropdown linking to `/releases`; skeletons for the bell and layers panels — see `docs/plan-done.md`.
- ✅ **Read guides `/read` (2026-10-16):** hub + "Body types" and "Sizes" articles with live examples, size explorer and plate-card links (`stats_size_models`, migration 0071) — conventions in `docs/features-reference.md` "Read guides"; write-up in `docs/plan-done.md`. ✅ `/read/fleet` (colours/fuel/registration years). ✅ `/read/plates` (anatomy, region codes, region-less series). ✅ `/read/generations` (size growth per generation from RDW year-medians, no migration). ✅ `/read/electric` (EVs by model year/region/model + plug guide; `stats_ev`, migration 0072). ✅ `/read/imports` (imports vs dealer by year, models, VIN build country; `stats_imports`, migration 0073). ✅ `/read/safety` (crash tests, reads `/api/safety/stats`). ✅ `/read/fuel` (fuel mix, CO₂ by band/year/model, reads `/api/fuel/stats`). ✅ `/read/vin` (VIN anatomy, type-a-VIN breakdown, year codes, where to find it; static). ✅ `/read/extremes` (heaviest/lightest + power/size records; reuses the `/stats` panels, no new API). Twelfth: `/read/recalls` (recalls vs common faults; model picker over the existing RDW/NHTSA/CA/MOT endpoints, no new API). ✅ Blog-style guide covers/date/copy-link, card → guide links, mass-schema GVM/TBM/GTM/ATM/GCM relations.
- ✅ **Plates guide: old / special / order sections (2026-10-29):** Soviet-era plate photos, plate types with HSC samples, how to order a custom plate, available-plates check, and a not-found hint for old-style plates — see `docs/features-reference.md` "Read guides".
- ✅ **VIN guide: history, where to find it (photos), old numbers, errors, in-app search (2026-10-29)** — see `docs/features-reference.md` "Read guides".
- ✅ **Plates colours/services/history, fleet colour + fuel facts with law links, imports guide, About sources for the guides (2026-10-29)** — see `docs/features-reference.md` "Read guides" and `docs/plan-done.md` "Day digest 2026-10-29 (second sync)".
- ✅ **Card → guide cross-links (2026-10-16):** `ReadGuideLink` pill with a right arrow at the foot of each card / VIN section, pointing to its /read guide; `GUIDE_META` in `read/links.ts` — see `docs/features-reference.md` "Read guides".
- ✅ **Vehicle origin (2026-10-26):** flags chip + `?section=origin` timeline (brand country, ownership, assembly, Ukraine) from Wikidata + NHTSA WMI, legacy countries by year; curated model plants and stats breakdown deferred — see `docs/plan-done.md`.
- ✅ **Docs/About sync (2026-10-28):** release log + About features for RHD chip, race tilt/offline/mini-map, OPUS translate, US base price; see `docs/plan-done.md`.
- ✅ **Monthly digest mail (2026-10-28):** opt-in on /profile, sent on the 1st for the previous month from the release log (only if it had a `new` item), one-click unsubscribe, admin test send; migration 0078, `DIGEST_ENABLED=true` on prod; first real send 2026-11-01, check it then — see `docs/plan-done.md`.
- ✅ **Racer / flags / verification polish (2026-10-25):** region backdrops, smoke + wreck, 10 km end, flag preview, OTK + licence links, glossary, RIA copy-first modal; About sources MVS HSC + flag-icons — see `docs/plan-done.md`.
- ✅ **About sources (2026-10-14):** 8 auction link-out sites added as logo-less tiles (no logo licence found), Telegram Login logo added — see `docs/plan-done.md`.
- ✅ **Contact page + footer copyright (2026-10-31):** `/contact` (who we are, order an app, Resend-backed form with throttle + Turnstile + honeypot, `CONTACT_TO` secret) and `© year carsua.app` in every footer — see `docs/plan-done.md`.
- ✅ **Road crash statistics page `/road-safety` (2026-11-01):** regions (deaths and per 100k registered cars, map), state roads, causes and types, hour and weekday, year picker, footnotes; Patrol Police + Infrastructure Restoration Agency sources; plate-card region crash chip; `dtp-patrol` / `dtp-hazards` cron jobs — see `docs/plan-done.md`.
- ✅ **Source strip + related pages on all statistics pages (2026-11-01):** `PageSources` "Source data" card and `RelatedPages` cross links on `/stats`, `/wanted`, `/auctions`, `/fuel`, `/safety`, `/road-safety` — see `docs/plan-done.md`.
- ✅ **Prozorro.Sale vehicle auctions (2026-11-01):** second auction source with grouped lots, merged vehicle facts, photos straight from Prozorro (a resizer was tried and dropped: its Cloudflare blocks server fetches) and `/auctions` source filters; backfilled and loaded on the VPS (14 431 rows); future-dated finished lots fixed, stats delta is a median — see `docs/plan-done.md`.
- ✅ **SETAM lot reason (2026-11-04):** debt category, issuing court and bailiff office per lot from the Unified Register of Debtors (weekly job, no debtor data stored) plus a title-based reason; ARMA register checked and rejected (no VIN/plate) - see `docs/plan-done.md`.
  - [x] **After deploy (2026-11-04, loaded on the VPS: 1 309 of 3 982 proceedings, job ok):** migration 0095 is applied by the API deploy; `deploy-ingest` installs the Sunday 02:10 cron; run once on the VPS `bash /opt/carsua/compose/run-ingest.sh auction-proceedings` (as the deploy user; the bare `docker compose run` fails outside the compose dir) (~800 MB temp ZIP, check free disk); optional secret `HC_PING_AUCTION_PROCEEDINGS`; then open a SETAM lot of a confiscation case and check the "Type of enforcement" rows.
- ✅ **Road-safety context in `/read/safety` (2026-11-01):** "On the road" (national totals, deaths by year, pedestrian/child share) and "Tests and crashes" (crash types and causes, peak time, what each programme tests) sections reading the `/road-safety` queries - see `docs/plan-done.md`.
- ✅ **Hazard map on OSM, customs currency + VIN prefill, native Share (2026-11-03):** Leaflet map with Street View links and "Near me", `/customs?cur=`, `navigator.share` for photo links. Write-up: `docs/plan-done.md`.
- **Other providers (researched 2026-10-12, not planned yet):** GitHub (client id + secret, code flow), Microsoft
  (client id, OIDC), Facebook/Meta (app id + secret, needs privacy URL + data-deletion URL + Live app), Apple (Services
  ID + Team ID + Key ID + `.p8`, $99/yr, secret JWT rotates ≤ 6 months — skip unless a store app ships).
- **Account deletion with grace period** + data export (JSON); admin-side: list/search users, revoke sessions, disable
  account, per-user feature allow-list for the paid-pilot.
- **Admin Statistics** — ✅ built (2026-10-07, `app.usage_events`, migration 0038, PostHog HogQL proxy). Open: retention
  purge of `usage_events`, per-day chart.
- **Telemetry:** PostHog `identify()` with the user id once consented. Not possible in the current cookieless mode (`identify` and replay are off); needs a consent banner first.

- **DB:** new `app` schema — `users`, `sessions`, `favorites (user_id, plate,
created_at)`, `search_history (user_id, query, kind, found, created_at)`. Same
  instance; split to its own DB only if user data becomes commercially critical.
- **API:** `AuthModule` (argon2 + httpOnly session cookie; Google OAuth via
  Passport later, matching v1), `FavoritesModule`, `HistoryModule`, session
  `CanActivate` guard, `@nestjs/throttler` on login (account-keyed).
- **Web:** login/register forms, `useSession()` query, protected `/favorites` +
  `/history`, favorite toggle on the result card (v1 had the UI + a 50-item cap).
  Auth is server state, not Zustand.
- **Knock-ons:** backup policy flips (above); PostHog `identify()` becomes real
  (drop anonymous-only); EU cookie-consent surface; account deletion + data export.
- **Cheaper interim:** recent searches in `localStorage` (no account), like v1.

## cars.ua listing status — **blocked on permission (letter sent 2026-11-01)**

Show "for sale / sold on CARS.UA" for a car, matched **by VIN only** (ads carry a VIN, never a plate; plate → VIN via our DB).
Outreach: Ukrainian letter sent to support@cars.ua (Cars.ua, ФОП Магунов Д.І.); the dealer route (Autocars, Uman) is the fallback.

- **Why blocked:** cars.ua has no API/feed/widget; `/terms/` says listing content belongs to its posters and bans unfair-competition and
  disruptive use via third parties; `/public/` bans personal-data databases and copying where owners forbid it. **No scraping without written permission.**
- **Asked for:** free minimal data (VIN, active/sold, date, listing URL, optional price) via API / CSV-JSON export / rate-limited fetch; paid terms open for later.
- **Data we keep:** VIN, status, `first_seen` / `last_seen` / `sold_at`, URL. **Never** phones or names, **no** photos. We keep our own record because
  cars.ua deletes private-seller archived ads after 12 months.
- **Build (after approval):** migration `registry.listings` (`vin`, `source`, `status`, dates, `url`) · ingest script in `scripts/` · read in
  `vin.service.ts` / `plate.service.ts` · own contract file `listings.ts` (new fields `.nullable().optional()`) · status block with link ·
  history event ("listed" / "sold") + chip (for sale / was for sale / sold) · About `FEATURES` + `SOURCES` (ua/ru/en) · release note.
- **Copy:** dates are "first/last seen", not a sale date; "sold" ≠ ownership change.
- **Phase 2 (separate agreement):** similar cars by make/model/year and images. Not part of the first release.
- **Until a reply:** no code; optional fallback = a "search on cars.ua" link built from the VIN.
- **Next:** on reply, update this section; if silent for a few weeks, send the Autocars dealer letter.

## Market offers in "Cars in stock" (CarAPIS) ✅ built 2026-11-03, awaiting deploy

Write-up: `docs/plan-done.md` "Market offers (CarAPIS)"; conventions: `docs/features-reference.md` "Market offers"; plan and facts: [docs/market-plan.md](docs/market-plan.md).

- ✅ Cars for sale block on top of `StockSection` (UA first, EU fallback), detail modal, redirect link, budget counter, admin Server tile, `/data-status` row, About, release note
- ✅ Large view modal (grid / rows / table, sort), USD / EUR / UAH price chip, block skeleton, CarAPIS admin Dashboards link (2026-11-03)
- [ ] After deploy: compare our "requests used" counter with the usage page at my.carapis.com; confirm the real daily limit (assumed 100) and the reset time (assumed 00:00 UTC), adjust `DAILY_LIMIT` in `market.service.ts` if they differ
- [x] (secret added 2026-11-05; stock listings already live on prod) After deploy: set the `CARAPIS_API_KEY` GitHub secret (optional vars `MARKET_UA_ENABLED`, `MARKET_SHOW_BUDGET`) ⏳
- [x] Air-raid alerts, step 1 deployed and verified on prod 2026-11-04: `ALARM_API_KEY` secret set, `/api/alarms` returns live regions, Cloudflare Cache Rule includes `/api/alarms` (MISS then HIT)
- [x] Air-raid alerts: Stfalcon replied 2026-11-06: limit 2 requests/min per key, history storage allowed, webhook available, attribution as is. Poll default now 40 s (min 30)
- [ ] Air-raid alerts: after deploy set/clear `ALARM_POLL_SECONDS` if a repo variable overrides it; check the API log for `alarm poll paused` (should be none)
- [x] Air-raid alerts: local dev must not poll with the prod key (2/min is per key; seen as `alarm poll paused` on dev): `ALARM_MOCK=true` in `apps/api/.env`, checked 2026-12-11 (local `/alarms` shows the 3 fake oblasts, prod shows the live feed). A dev/stage key from Stfalcon is only needed if a real feed is wanted in dev
- [ ] Air-raid alerts, step 6 (deferred 2026-12-11, build only on the triggers in `docs/alarm-plan.md`): webhook instead of polling. Send them the endpoint (swagger `POST /webhook`), verify their signature (`webhook-signature-validation` page), share state between blue/green instances, keep polling as fallback ⏳
- [ ] **After deploy** (air-raid steps 2-5): ✅ 2026-11-05 `/api/alarms/history` (+ `/stats`, `/api/losses*`) in the live Cloudflare Cache Rule, MISS then HIT; history table loaded (endpoint answers 200). ✅ history section on `/alarms` checked on prod 2026-11-05. ✅ plate chip (Kharkiv plate) and `/relax?layout=alarm` checked on prod 2026-11-05
- [x] (stats card verified on prod 2026-11-05: 431 alerts today, by hour and by region) **After deploy** (air-raid list + stats): migration 0099 (`registry.alarm_events`) applies on deploy; ✅ 2026-11-05 `/api/alarms/stats` is in the live Cloudflare Cache Rule (MISS then HIT); after a few alarms check the stats card and the list start times on `/alarms` (counts only cover the time since the recorder started)
- [ ] **After deploy** (`/stats?logos=1` map shows no brand logos on prod, found 2026-11-05): `/api/stats/region-brands` answers `{"regions":[]}` because `registry.stats_region_brand` is empty on the VPS (only a `plates` run fills it). New manual job `region-brand` (`scripts/src/jobs.ts`, `run-ingest.sh`, note in `docs/deploy.md`).
  - [x] Run `bash /opt/carsua/compose/run-ingest.sh region-brand` on the VPS (done 2026-11-05, `ok`; also `region-facet` and `seed-if-empty` `ok`).
  - [x] (done 2026-11-05: 27 regions, MISS then HIT) Purge `https://carsua.app/api/stats/region-brands` at Cloudflare (the empty answer is edge-cached 6 h), then `curl -s https://carsua.app/api/stats/region-brands` returns 27 regions.
  - [x] (verified 2026-11-05: 27 logos, console clean) Open `/stats?tab=registry&dim=region&metric=totalRows&view=map&logos=1` (hard reload): a logo in every region with "Топ марка", no Zod errors.
  - [x] (verified 2026-11-05: model, origin 27 markers; fuel and EV are text badges; `region-facets` has 27 regions) Switch the other map modes in the dropdown (model, fuel, origin, EV): markers appear; if not, `stats_region_facet` is empty too, run `run-ingest.sh region-facet` and purge `/api/stats/region-facets`.
- [ ] After deploy: check "requests used" on the admin Server tab after a day (cache hits vs UA / EU), rotate the dev key
- [x] (verified 2026-11-05: plate page, `?section=stock`, catalog `/cars/bmw/3series` clean; `/api/market/go/:id` answers 302 to the Auto.ria listing, a bad id 400; BMW X5 and Camry return 50 Ukrainian listings; the over-budget 204 path is still untested) After deploy: open a plate page, a catalog page and `?section=stock` in production; confirm `go/:id` opens the listing (the 204 path, over budget, is untested in a browser)
- [ ] Owner emails Auto.ria (draft in the plan) after seeing it live; if they object, set `MARKET_UA_ENABLED=false`
- [ ] Optional: localize CarAPIS region names (cards show the English ones, e.g. "Kyiv") and a few raw values ("manufacturer warranty")

## 3DTuning "Customize in 3D" links ✅ 2026-11-04

✅ Sitemap ingest, `registry.tuning_links` (0096), body-aware matcher, `/api/tuning`, "Customize in 3D" chip: **48.2% of cars get a link**, never a guess. Write-up: `docs/plan-done.md` "3DTuning", conventions: `docs/features-reference.md` "3DTuning link-out", plan: [docs/tuning-3d-plan.md](docs/tuning-3d-plan.md).

- [ ] **After deploy:** migration 0096 is applied by the API deploy; the table is loaded by `seed-if-empty` (see "One-off seed tables" below; the old `docker compose run … ingest:3dtuning:csv` cannot work, the seed file was not in the ingest image); (Cloudflare Cache Rule for `/api/tuning` done 2026-11-04, MISS then HIT); open a car with a known link (e.g. a BMW 3 Series sedan 2007) and a car without one.
- [ ] Optional: grow `MODEL_ALIASES` from `pnpm ingest:3dtuning --match-report`; re-run `pnpm ingest:3dtuning` and `export:3dtuning:csv` now and then (their sitemap changes); ask 3DTuning via `/b2b` about an affiliate link

## One-off seed tables + `/data-status` "Every minute" ✅ built 2026-11-05, awaiting deploy

- [ ] **MOT seed auto-load (2026-11-06), After deploy:** the deploy-ingest run log shows `mot: seed is newer than the loaded years, loaded` (not `warn: seed-if-empty failed`); then a Ford Focus (ВК2861ІХ) "Common faults" on prod shows 5,928,887 tests and years 2019 + 2021–25; purge `/api/mot` at Cloudflare if the edge still serves the old numbers. Run `SELECT years FROM registry.mot_meta` first (expected 2021–25 before, 2019 + 2021–25 after).

✅ `run-ingest.sh seed-if-empty` (`scripts/src/seed-if-empty.ts`) loads the 3dtuning / oem-links / alarm-history seed CSVs only into EMPTY tables; runs by itself (non-fatal) after the migration in `deploy-api.sh` and at the end of `deploy-ingest.yml`. The three seed files are let into the ingest image (`.dockerignore`). `/data-status` gained the `minutely` cadence (Ukraine Alarm) and rows for 3DTuning, OEM links, siren history, OCHA outlines; `/stats` prints "Updated <date>". Conventions: `docs/features-reference.md` "Data freshness".

- [ ] **After deploy** (order: `deploy-api`, `deploy-ingest`; either order works, the second one loads whatever the first could not): read both deploy logs for `seed-if-empty: … empty, loading …` / `already there, skipped` and no `warn: seed-if-empty failed`.
- [ ] **On the VPS**, if a log shows the warning or a table is still empty: `bash /opt/carsua/compose/run-ingest.sh seed-if-empty` (safe to repeat), then check the counts:
      `docker compose -f /opt/carsua/compose/docker-compose.prod.yml exec -T postgres sh -c 'psql -U $POSTGRES_USER $POSTGRES_DB -tAc "SELECT (SELECT count(*) FROM registry.tuning_links), (SELECT count(*) FROM registry.oem_links), (SELECT count(*) FROM registry.alarm_history_daily)"'` (expect 2462 / 29 / thousands, none 0).
- [ ] Confirm the run was logged: `bash /opt/carsua/compose/ingest-status.sh` lists `seed-if-empty` as `ok`.
- [ ] If `docker compose pull ingest` ran before the image was rebuilt, `seed-if-empty` fails with a missing seed file: re-run `deploy-ingest` (workflow_dispatch) and repeat the step above.
- [ ] ✅ (verified 2026-11-05 in prod: `/data-status` new rows, `/showroom` Customize 1500 / Official 17, `/alarms` history table, `/stats` coverage line, Customize in 3D on a BMW 530XD 2006 plate page; an old service-worker build shows none of it until Update) Browser checks: `/data-status` shows the "Every minute" group first (Ukraine Alarm, status Live) and the new rows (3DTuning, OEM links, siren history, OCHA outlines); `/stats` coverage line shows "Оновлено <date> Актуальність даних"; a car with a known 3DTuning link (BMW 3 Series sedan 2007) shows "Customize in 3D"; `/showroom` lists the `oem` entries; the history section on `/alarms` has data.
- [ ] Optional: a cron / job that folds finished days of `alarm_events` into `alarm_history_daily` (the history CSVs are static); re-run `export:*:csv` + bump `refreshedOn` in `datasets.ts` after any real refresh of these three.

## Virtual showroom (`/showroom`) ✅ built 2026-11-04, awaiting deploy

✅ One searchable page for all 360° / 3D / 3DTuning cars, opened in the existing modals; AR/XR teaser card; linked from the sidebar and home quick links. Write-up: `docs/plan-done.md` "Virtual showroom", conventions: `docs/features-reference.md` "Virtual showroom".

- [x] (done 2026-11-04: `/api/showroom`, `/api/showroom/detail` and `/api/tuning` added to the Cloudflare Cache Rule "Cache model lookups"; MISS then HIT on all, `refresh` stays DYNAMIC) **After deploy:** Cloudflare rule.
- [x] (verified 2026-11-05: search, 3D and Customize on BMW 3 Series, 360 on BMW X1) **After deploy:** open `/showroom`, search "bmw", open a 360, a 3D and a Customize entry.
- ✅ Showroom kind `oem` (official configurator / model-page links: Morgan, Lucid, Koenigsegg, Aston Martin, Lamborghini; 29 links). Write-up: `docs/plan-done.md` "Official OEM links".
- [ ] **After deploy:** `oem_links` is loaded by `seed-if-empty` (see "One-off seed tables" below); more makes (BMW, Kia, VW, Hyundai, Skoda) need a browser-based probe first (their configurators are per-market apps).
- ✅ (2026-11-04) Release note (`releases.ts`), `AboutRoute.tsx` feature + OEM source entry.
- [ ] Own AR/XR views later.
- ✅ ZAKON typeface fetched by `pnpm fetch:zakon-font` (gitignored, not committed); sidebar regrouped into six groups with footer links (`sidebar-groups.ts`). Write-up: `docs/plan-done.md` "Sidebar groups and ZAKON font".
- [x] (verified 2026-11-05 after `deploy-web`: both .otf files are real fonts (OTTO), served as `application/octet-stream`, both `Zakon` faces `loaded`, body font `Zakon, ui-serif…`, no console errors) **After deploy:** ZAKON font (found missing on prod 2026-11-05: `/fonts/zakon/*.otf` returned the SPA shell). The web app is built in GitHub Actions, not on the VPS, so `deploy-web.yml` now runs `node scripts/src/fetch-zakon-font.ts` before the build. Open: run `deploy-web`, then `curl -sI https://carsua.app/fonts/zakon/Zakon-Regular.otf` must not be text/html (it is octet-stream, which browsers accept).

## UI polish, faster war-loss sync, data-status notes ✅ 2026-11-06, awaiting deploy

✅ Two-line home "new lots" rows, hover-only "+" hint, flatter /read covers on phones, compact auction sums with "?", losses chart skeleton, losses poll 30 min + `LOSSES_CACHE`, `noteKey` on /data-status. Write-up `docs/plan-done.md` "UI polish round…".

- [ ] **After deploy:** `curl -sI https://carsua.app/api/losses | grep -i cache` shows `s-maxage=1800`; if Cloudflare keeps an older `s-maxage`, edit the Cache Rule to respect the origin header. Next morning check /alarms shows the new day within ~1 h of the General Staff post.

## Data status counts + history, history search, small UI ✅ 2026-11-06, awaiting deploy

✅ /data-status record counts, update-history timeline with chips, live groups first; history search; "Other engines" fold; fullscreen alert map shows the whole country; "+" tooltip removed. Write-up `docs/plan-done.md` "Data status counts + run history".

- [ ] **After deploy:** `/data-status` shows "Records in our database" on every row and the history card lists real runs; click a chip and a row (smooth scroll + flash).
- [ ] Browser-check on a phone: fullscreen alert map, history search box, "Other engines" group on a Kia Ceed page.

## Wiki photo colour filter + extra photos (planned 2026-11-06)

Plan in 9 steps, [docs/wiki-recolor-plan.md](docs/wiki-recolor-plan.md); prototype and findings in `docs/wiki-recolor/`. Recolour the hero photo to the registry colour (toggle top-right, swatch, "colour filter" text, skip when the colour already matches), then candidate photos per model and a thumbnail row under the hero.

- [x] Steps 1-2 (2026-11-06): shared colour model (`paintColor.ts`), paint scan core + CLI (`wiki-paint-core.ts`, `wiki-paint.ts`), gates tuned on 3 random samples of 50
- [x] Phase A rest (2026-11-06): migration 0101 + schema + CLI upsert (3), API (4), web filter (5, browser-checked on real scanned rows), docs (6)
- [ ] Phase B: candidate photos + bottom strip (steps 7-8)
  - [x] Step 7 data + API (2026-11-09): migration 0104 (`wiki_image_candidate`, `wiki_image_candidate_scan`, no masks stored), `pnpm ingest:wiki-candidates` (`wiki-candidates.ts` + `-core.ts`, shared `wiki-paint-image.ts`), `GET /api/wiki/photos?brand&model&year&color` (colour match, then generation, then quality). Checked on kia ceed locally (30 qualified, 8 analysed, 6 ok)
  - [x] Step 7 rest (2026-11-09): hero uses the first `colorMatch` photo (`useWikiPhotos`, `wikiPhotosQuery`; no filter, credit "another car", falls to the next match / stored hero on a load error), `wiki-candidates` job (80 models, 01:45 cron) + `/data-status` row `wikiCandidates`, `/api/wiki/photos` in the deploy.md Cloudflare expression, controller test (incl. the Zod query pipe), root `ingest:wiki-candidates` script
  - [x] Step 8 (2026-11-09, reworked 2026-11-12): small thumbnails under the hero that swap it (was `WikiPhotoStrip.tsx`, a big grid with show more, removed), tests in `WikiHeroImage.test.tsx`
  - [x] Review of the 100-model dry run (2026-11-09, 61 min): found + fixed the `toy` title filter rejecting every Toyota (now `toys?`, test added), and the job now searches / analyses once per search term (registry has `daewoo  lanos` next to `daewoo`; was about 40 % wasted scans). Rest healthy: 5-39 qualified, 40-95 % ok, 2-6 colours; ok photos are 51 % white, 44 % gray (dark paint is gated out, so black cars keep the stored hero + filter). Real scan of 10 models + browser check done (matched hero, strip, zoom, show more, no-match fallback)
  - [ ] Follow-ups (optional): Cyrillic brands without an alias (`заз lanos`, `заз 110307`) find 0 photos, add `wikiSearchName` aliases; undated matched photos may be another generation (hero for a 2011 Octavia was an Octavia IV, strip started with the 1959 Octavia), consider ranking dated in-generation photos above undated colour matches
  - [ ] After deploy (owner): apply migration 0104 on the VPS; add `/api/wiki/photos` to the Cloudflare "Cache model lookups" expression (docs/deploy.md), check MISS then HIT; the nightly `wiki-candidates` run (00:30 wiki-paint, 01:45 candidates) downloads nothing new but shares the SegFormer cache; optional healthchecks.io secret
  - [ ] After deploy, first week (owner): `wiki_image_candidate` has `ok` rows (`SELECT count(*) FROM registry.wiki_image_candidate WHERE status = 'ok'`), about 80 models per night in `/data-status`, open a Skoda Octavia / VW Passat plate in production (matched hero, strip, zoom, no-match fallback); then decide the two follow-ups above (generation ranking, `заз` aliases)
  - [x] About page (2026-11-09): `about.feature.media` + `about.source.wikimedia` (ua/ru/en) mention the matched hero, the strip and the nightly Commons search
- [x] Phase C code (2026-11-06): `wiki-paint` job + cron (00:30) + `/data-status` row + orphan cleanup + popularity order + review contact sheets
- [ ] After deploy (owner): apply migration 0101 on the VPS; Cloudflare Cache Rule `/api/wiki/recolor` + `starts_with /api/wiki/paint/` (docs/deploy.md); optional healthchecks.io check + secret `HC_PING_WIKI_PAINT` (daily, 1 d + 3 h grace); the first night run downloads the model (check `registry.job_runs` + `/data-status` a day later)
- [x] Gallery review of the 100-photo sample (2026-11-06, 47 ok / 53 skip; `scripts/.data/wiki-paint/review-2026-11-06/sheet-*.jpg`): 12 of 47 ok are bad tints (wrong bucket on dark / teal, livery, neighbour spill, rust), about 16 of 53 skips are wrong (details: plan "R1 findings")
- [x] Gate tuning R2 round 1 (2026-11-06, uncommitted, `PAINT_ALGO` bumped to 2 on 2026-11-07): saturated-cluster re-pick, hue match, `two_tone` skip, looser share / dark_body chroma; 53 ok of the same 100 (+5 fixed, 5 mis-tints now skipped, 20 good kept); sheets `scripts/.data/wiki-paint/review-2026-11-06-algo2/`
- [x] Owner agreed ("continue", 2026-11-07); `PAINT_ALGO` = 2; fresh random 100 dry run (49 ok, 17 two_tone, 14 dark_body) in `scripts/.data/wiki-paint/review-algo2-fresh/`
- [x] Owner approved the fresh sheets (2026-11-07): gates final at `PAINT_ALGO` = 2, no R2d; mask edge quality is known to be imperfect (accepted)
- [x] Hero: second slide with the original photo (arrows + swipe) when the colour filter applies (`WikiHeroImage.tsx`, test added); browser check: plates АХ9705КР (red), АІ8956МЕ (green), КА1507МН (blue) = ВАЗ 21213 2003 with a stored mask
- [x] Lot-photo carousel: model photo slides get the colour filter too (repainted + pill, then original); source order stays attached photo, auction photos, model photo (filter, original), kind placeholder
- [x] Deployed 2026-11-07: migration 0101 applied, Cloudflare Cache Rule edited (live check: `/api/wiki/recolor` MISS then HIT, mask webp MISS then HIT, immutable); first nightly `wiki-paint` run ok (job_runs 00:30, finished 01:02)
- [x] Fix: `GET /api/wiki/paint/:file` returned a 500 for an unknown id (Fastify refuses the JSON error body under the `@Header('Content-Type', 'image/webp')` decorator) and the `@Header` immutable cache-control rode along, so the edge kept the 500 for a year; now `StreamableFile({ type })` + `lookupCacheInterceptor(MASK_CACHE)` (success only), controller test
- [x] API fix deployed (9f9dc88, merged via #144); with a cache-busting query the origin answers 400 (`zzz.webp`) and 404 (`000...0.webp`), no immutable header
- [x] Cloudflare purge done (owner, 2026-11-07): `zzz.webp` answers 400, `000...0.webp` 404, BYPASS, no `immutable`
- [x] `wiki-paint.ts --model X` (repeatable, with `--brand`) to scan one model; helper `wiki-paint-scope.ts` + test
- [x] Touareg single-model scan skipped by the owner (covered by the full scan)
- [x] Full local scan done (2026-11-08): 22,296 of 22,300 files (13,339 ok, 8,957 skip, 381 MB of masks); the last 4 photos answer HTTP 404 upstream
- [x] Step C done (2026-11-08): `pg_dump -Fc --data-only -t registry.wiki_image_paint` inside the container (437 MB), `scp`, loaded into a staging table on the VPS, merged with `ON CONFLICT (image_url) DO UPDATE ... WHERE algo < excluded.algo`; VPS now 22,299 rows at algo 2 (13,342 ok, 8,957 skip); staging table and dump files removed
- [ ] The 4 dead-URL photos (404) are retried by every scan / nightly run: mark them failed in `wiki_image` or have `wiki-paint.ts` store a skip row for a 404 (optional)
- [ ] Browser check on carsua.app with a real mask plate (00002ХВ Passat): pill, filter, credit
- [ ] Check the wiki-paint row on `/data-status` and the `job_runs` batch size over the next nights (now only new / algo-bumped photos, so batches are small)

## Brand pronunciation (planned 2026-11-06; live on prod 2026-11-08, only the owner sound check is open)

Speaker icon beside the brand name on catalog pages; lazy popup with ua / ru / en transcription (parsed from Wikipedia lead wikitext; Wikidata has none) and an on-demand play button for origin-language audio (Commons `.ogg`, then Piper TTS). Plan and research: [docs/brand-pronounce-plan.md](docs/brand-pronounce-plan.md). About 8.5 working days; text-only slice about 4.5.

- [x] Step 1: coverage probe `brand-pronounce-probe.ts` (en/uk/ru leads of the ~110 catalog makes, no DB writes): 46% of makes have a form in any language (en 35%, uk 17%, ru 14%), audio file named for 13%; skip Piper at first, overrides CSV of ~110 rows is the main source (see docs/brand-pronounce-plan.md "Probe results")
- [x] Step 2: parser + tests (`{{IPA}}`, `{{IPAc-en}}`, `{{lang-uk}}`, `МФА:`): `scripts/src/brand-pronounce-parse.ts`; on the 104/87/89 cached en/uk/ru leads it yields IPA for 28/4/14, respelling for 0/11/2, audio for 14/1/0
- [x] Step 3: migration 0103 (`brand_pronunciation`, `brand_pronunciation_audio`) + schema + `ingest:brand-pronounce` (job `brand-pronounce`, monthly cron) + seed CSV (105 rows, 46 of 109 makes) + `/data-status` row; overrides CSV file exists (`scripts/src/brand-pronounce-overrides.csv`) but is header-only
- [x] Step 3b: overrides CSV drafted (ua + ru respelling for all 109 makes, en IPA/respelling for the ones Wikipedia lacks or got wrong); ingest + seed re-run: 302 rows, 109 of 109 makes. **Owner review of the respellings pending** (`scripts/src/brand-pronounce-overrides.csv`)
- [x] Step 4: Commons audio finder in `ingest:brand-pronounce` (lead-named file, else strict Commons title search; free licence + origin-language match only; author + licence stored): 26 of 109 makes, seed `brand-pronunciation-audio.csv.gz`; web: `BrandAudio` play button + credit line in the popover (`use-brand-pronounce-actions`)
- [ ] Step 5: Piper TTS for brands without audio (decide after the probe; skippable)
- [x] Step 6: `GET /api/brands/:slug/pronunciation` (`apps/api/src/brands/`, contract `packages/shared/src/brandPronunciation.ts`, `LOOKUP_CACHE`, `CATALOG_THROTTLE`, 404 for a make with no rows, `audio` null until step 4) + `hasPronunciation` (`.nullable().optional()`) on the catalog make summary/detail
- [x] Step 7 (text slice): `BrandPronounce` speaker button (`components/BrandPronounce.tsx`, lazy body in `components/brand-pronounce/`) on the make page `/cars/:make` when `hasPronunciation`, `brandPronunciationQuery` (offline group `brand-pronunciation`), i18n ua/ru/en, tests. also on the plate / VIN-registry card header (`BrandPronounceChip`, make slug from `pronounce` in `/api/catalog/lookup`). (step c adds `VinResult` and model pages)
- [x] Step 8: docs (features-reference, plan-done, releases 2026-11-07, About feature + brief)
- [x] Step c (UI follow-ups, done 2026-11-07; icon look unchanged): speaker button on the decode-only VIN card (`VinResult`) and on model pages (`/cars/:make/:model`); consider a larger or labelled icon
- [ ] After deploy (owner, brand pronunciation; stage -> main PR of 2026-11-07, 5 commits):
  - [x] Migration `0103_brand_pronunciation` applied on the VPS (blue/green safe, two new tables); the API `pronunciation` endpoint answers 200 for `/api/brands/skoda/pronunciation` (404 before data is loaded). (done 2026-11-08)
  - [x] Load the data once, either the live job `bash /opt/carsua/compose/run-ingest.sh brand-pronounce` (about 6 min, fills both tables) or the committed seeds (`ingest:brand-pronounce:csv`, loads `brand-pronunciation.csv.gz` + `brand-pronunciation-audio.csv.gz`); expect 302 text rows and 26 audio rows (`SELECT count(*)` on `registry.brand_pronunciation` and `..._audio`). Done 2026-11-08 with the live job: 302 rows, 109/109 makes, 26 clips.
  - [x] Cloudflare Cache Rule: extend "Cache model lookups" with `or starts_with(http.request.uri.path, "/api/brands/")` (`docs/deploy.md`), verify MISS then HIT; purge the `<host>/api/brands/` prefix after the load. Done 2026-11-08 (MISS then HIT verified; the `/api/catalog/lookup` entries needed a Purge Everything, a prefix purge is not available on the free plan).
  - [x] `hasPronunciation` shows after the catalog reload. Checked 2026-11-08 on prod (English, dark): make page `/cars/skoda`, model page `/cars/skoda/octavia`, plate card `020072`, decode-only VIN card (`3VWFE21C04M000001`, VW Beetle; popover shows IPA, "Listen (German)", Commons credit). Not checked: ua / ru, phone width, light theme. A VIN NHTSA cannot decode (e.g. a Skoda) has no brand + model, so no button there by design.
  - [x] Play one Commons clip on prod and confirm no CSP `media-src` violation in the console (`media-src https:`); the credit line (author, licence) is visible. Checked 2026-11-08 on `/cars/skoda`: the clip request returns 206, no `media-src` violation (audio itself not heard by Claude).
  - [x] `/data-status` returns `brandPronounce: 302` (2026-11-08).
  - [x] The monthly `brand-pronounce` cron line (7th, 06:30) is installed on the VPS (`crontab -l`, 2026-11-08; installed by `deploy-ingest`).
  - [x] 2026-11-08 follow-up (English respelling for all 109 makes, speechSynthesis fallback, gap line): ingest re-run on the VPS (327 rows, no WARNING), `/data-status` `gaps.brandPronounce = 0`, Cloudflare `/api/brands/` purged, origin returns `KEE-ah`; headless Chrome: Listen button + synthetic note, `speechSynthesis.speak` called with the plain respelling
  - [ ] Owner, after the `brandPronunciationQuery` key bump (`v2`, staleTime 1 day) is deployed: on the phone open Kia (`Кі́а` + `KEE-ah`), press Listen on a make without a clip (synthetic voice) and check the Ukrainian voice exists
  - [ ] Owner: press play on a clip once with sound (headless Chrome fetched `De-Volkswagen.ogg` with no console error, audio not heard).

- [x] ✅ 2026-11-14: combined crash-test stars chip, CO2 vs human breathing, data-status history lists every source, install page without PWA best practices, About "privacy" entry (write-up: `docs/plan-done.md` "Crash-test stars chip, CO2 vs breathing...").

## Deploy plumbing shared across workflows ✅ 2026-11-12, deployed; one VPS check left

`build-image` / `cf-purge` actions, `infra/ci/lib.sh`, `infra/vps/lib.sh`, `deploy-ingest.sh`, `deploy-alpr.sh` (write-up: `docs/plan-done.md`).

- [x] Deploy API, Web, ingest and ALPR green on the merge commit; api blue/green, migration and `seed-if-empty` ran through `lib.sh`; both api purges and the web purge returned `"success":true` (checked in the run logs 2026-11-12).
- [x] **Deploy ingest** (#87, 1m 14s) and **Deploy ALPR** (#11, 57s) run by hand ("Run workflow", no path change): the `lib.sh` sync and the new scripts work without a path trigger. Ingest log: `ingest image … ready; crontab installed`, `seed-if-empty: ok`, no warn; ALPR log: `alpr healthy` (checked in the run logs 2026-11-13).
- [ ] One SSH on the VPS: `/opt/carsua/compose/lib.sh` exists; `compose/.env` has `GH_OWNER`, `API_TAG_*`, `INGEST_TAG`, `ALPR_TAG` once each; `stat -c '%a' /opt/carsua/env/*.env` is `600`; `crontab -l` still lists the ingest jobs.
- [ ] Optional: `sync_only` dispatch of Deploy API (fresh-VPS path, only matters for a rebuild).

## One ordered deploy (`deploy.yml`) - built and first run green 2026-11-28, a few checks left

Before: a push could start api, web and ingest deploys in parallel (3 CI runs); an api failure still let the new web go live, and ingest could run before the api migration. Now `deploy.yml` is the only trigger: `changes` -> CI once -> build all in parallel -> deploy api -> ingest -> alpr -> web, stop at the first failure (`docs/deploy.md` "Deploy order"). The four `deploy-*.yml` became reusable (`phase: build|deploy`), so env-var edits, `caddyfile-headers.test.ts` and the docs that name `deploy-api.yml` still hold. Web build -> artifact -> deploy (pins: `upload-artifact` v7.0.2, `download-artifact` v8.0.2).

- [x] First push (PR #287, run #1) failed at startup: "nested job 'build' is requesting 'packages: write', but is only allowed 'packages: none'". GitHub checks nested job permissions before the run starts, even for jobs `if:` skips, so the deploy-api / -ingest / -alpr callers got `packages: write` too (their `deploy` jobs stay `contents: read`). Nothing was deployed.
- [x] Run #2 (PR #288, 16m 2s) green: one CI (3m), four builds in parallel, then deploy api -> ingest -> alpr -> web in order; the `changes` job deployed all four (no successful push run to diff against yet, as designed); the `production` environment secrets and vars reached the reusable workflows through `secrets: inherit` (the api env step passed). The `⊘` boxes in the graph are the skipped half of each called workflow (`phase`), not a problem.
- [ ] On the VPS: the web release came from the artifact (`ls -a /opt/carsua/web/releases/<sha>/` has `.well-known/`, `current` points at it).
- [ ] Failure drill: dispatch with `image_tag` = a valid-looking SHA not in GHCR -> `deploy-api` fails, `deploy-web` shows skipped, the old api keeps serving.
- [ ] A docs-only commit starts nothing; a `packages/shared` commit builds api + ingest + web and skips alpr; the next push after a failed run redeploys what failed (diff against the last successful push run).
- [ ] Chain atomicity (proposals in `docs/deploy.md` "Whole-chain atomicity", 2026-11-29; today a failure after `deploy-api` leaves the api new and later components old): (1) a final `if: failure()` rollback job that restores the previous api colour, web release and ingest / alpr tags (each `deploy-*.sh` records what it replaces); (2) optional: split each deploy into prepare (side by side, health-checked) and a short commit step that flips traffic. Database migrations stay expand/contract either way.
- [x] Optional: removed required reviewers from the `production` environment (2026-12-13); deploys run unattended, the PR checks gate `main`, the `main`-only branch limit stays.

## CI log cleanup - lint warnings + noisy test output (found in Deploy Web #111 logs, 2026-11-13)

Deploy Web #111 is green (349 test files, 2581 tests); nothing blocks a deploy. `pnpm lint` ends with warnings only (the "Annotations" box on the run page shows the first 10), and `pnpm test` prints expected error logs. Fix in the order below.

- [x] **P3 (quick win, ~2 min): delete `apps/api/_union-check.ts`.** Tracked scratch script (3 × `console-rules/no-raw-console`, lines 11/15/19) that dumps `unionLots` counts via `createDb()`; it has no importer. Delete it, or move it to `scripts/src/` and add it to the `no-raw-console: 'off'` override block in `eslint.config.mjs` (~line 175) if the query is worth keeping.
- [x] **P3: `@typescript-eslint/explicit-function-return-type` (~40+ warnings, all in `apps/api`).** Seen in `alarm/alarm.module.ts:25`, `auctions/auctions.service.ts:34`, `auctions/auctions-stats.service.ts:107`, and in tests: `auctions*.test.ts`, `vehicle-merge.test.ts`, `brands.service.test.ts`, `card.service.test.ts`, `catalog.service.test.ts`, `common/all-exceptions.filter.test.ts`, `common/cache.test.ts`, … (get the full list with `pnpm lint 2>&1 | grep -B1 "return type"`).
  - Prod files (3): add the explicit return type (a `useFactory` arrow in `alarm.module.ts`, two helpers in the auctions services). Do this first, it is real signal.
  - Test files (the bulk): mock factories and `vi.fn(() => …)` helpers. Cheapest fix is not to annotate hundreds of mocks but to turn the rule off for tests in `eslint.config.mjs`: add `'@typescript-eslint/explicit-function-return-type': 'off'` to the existing `**/*.test.ts(x)` override. Prefer this over annotating.
  - Do **not** escalate the rule to `error` until the count is 0, or the lint step starts failing deploys.
- [ ] **P4 (optional): quiet the expected error logs in the API tests.** Tests that exercise failure paths print Nest `ERROR` / `WARN` lines into the CI log (`Invalid JSON` in `csp-parsers`, `FST_INVALID_MULTIPART_CONTENT_TYPE` in `shares.controller`, `db password in here` / `Error: x` / `boom` in `all-exceptions.filter.test.ts`, `Plate Recognizer rejected the API token`, `r2 down`, `db down`, Wikimedia 429/503). They are intentional, but they look like failures when scanning a log and hide a real one. Fix: in those specs `vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})` (or `app.useLogger(false)` / `Test.createTestingModule(...).setLogger(false)`), and assert on the spy where the log is the behaviour under test. Not a deploy concern.
- [ ] **P4 (optional): slow test.** `shares/helpers.test.ts` takes 5.9 s (`downscaleForShare` "steps the quality down…" 5.3 s, image work). If the CI test step (4m 11s total job) needs trimming, shrink the fixture image or raise parallelism; otherwise leave.

## Build order: Twelve-Factor quick items → Redis → microservices subset (decided 2026-11-19)

1. ✅ **Built 2026-11-21, awaiting deploy (owner "After deploy" boxes in the section below).** **Twelve-Factor P2/P3 items first** (section below, about half a day): they edit `infra/docker-compose.prod.yml`, the deploy workflow and
   `main.ts`, which Redis and every new service then reuse (pinned tags, `stop_grace_period`, JSON logs, rollback by tag).
2. ✅ **Built and deployed 2026-11-22; owner VPS checks still open (section "Redis throttler store" below).** **Redis** (item "Redis-backed throttler storage" in the deploy-time security list): throttler store first, also the base for BullMQ.
3. **Microservices, a subset only**: ✅ BullMQ mail queue (built and deployed 2026-11-22; section "BullMQ mail queue" below). **Verdict 2026-11-23: stop here.** The BullMQ mail queue + Redis are the only queue the app needs; RabbitMQ `mail-service`, Kafka `alarm-service`, ALPR over a queue, `watch-service`, gRPC, npm package and SMTP relay are skipped until a real need appears (they stay documented in `docs/microservices-plan.md` as optional learning); `apps/worker` only at 2+ API replicas (else an advisory lock).
   New services must follow the Twelve-Factor items (exact tags, `stop_grace_period`, JSON logs, `infra/vps/deploy-<svc>.sh`).

## Redis throttler store (step 2 of "Build order", built and deployed 2026-11-22)

Shared throttler counters in a self-hosted `redis:8.10.3-alpine` (internal network, password, AOF + `noeviction`, `/opt/carsua/redisdata`), so a restart no longer resets them and blue/green count together. **Redis down = fail open into per-process memory** (never a 5xx, one WARN a minute). `REDIS_URL` unset = in-memory (dev, tests). `contact-limiter.ts` stays in memory on purpose. BullMQ is not built; it reuses this Redis (same `noeviction`/AOF instance, separate key prefix). Write-up: `docs/plan-done.md` "Redis throttler store"; operations: `docs/deploy.md` "Redis".

- [x] Built: storage class + tests, shared by the three `ThrottlerModule.forRoot` calls, compose service, deploy script/workflow, dev compose, docs, version pin.
- [x] **Before the deploy (owner), done:** add the Environment `production` secret `REDIS_PASSWORD` (`openssl rand -hex 24`; hex only). "Deploy API" fails on purpose without it.
- [ ] **After deploy (owner, on the VPS in `/opt/carsua/compose`, after `. ./lib.sh`; a check fails or something is missing: `docs/deploy.md` "If an After deploy check fails"):**
  - [ ] `docker compose ps redis` is `healthy`; `ss -tln | grep 6379` prints nothing (no published port); `ls -ld /opt/carsua/redisdata` is owned by `deploy`; `grep REDIS_UID .env` is set.
  - [ ] `docker compose logs redis --tail 5` shows startup lines and `Ready to accept connections`; `docker compose exec redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli config get maxmemory-policy'` prints `noeviction` and `... get appendonly` prints `yes`.
  - [ ] Counters are shared: hit any `/api/*` route a few times, then `docker compose exec redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli --scan --pattern "thr:*" | head'` lists keys (and `docker compose logs api-<colour> | grep -c "Redis unavailable"` is 0).
  - [ ] Counters survive a restart: `docker compose restart redis`, then the same `--scan` still lists keys (AOF).
  - [ ] Fail-open drill: `docker compose stop redis`, `curl -s -o /dev/null -w '%{http_code}\n' https://carsua.app/api/stats/top` is still 200, the api log shows one `Redis unavailable` WARN; `docker compose start redis` and it recovers without an api restart.
  - [ ] Overnight: `docker stats --no-stream redis` is far below the 384 MB limit.

## BullMQ mail queue (step 3a of "Build order", built and deployed 2026-11-22, owner checks done; the 503 for the admin view awaits the next deploy)

Sign-in codes, notices and contact mail go through a BullMQ queue (`mq:mail:*`) on the shared Redis, worker inside the api process (no new container; `apps/worker` only at 2+ replicas). Digest stays direct. Redis down at enqueue = direct send (codes never lost); the admin view answers 503. Write-up: `docs/plan-done.md` "BullMQ mail queue"; operations: `docs/deploy.md` "Mail queue". RabbitMQ `mail-service` is the next, optional step on the same `mailSendSchema`.

- [x] Built: `packages/shared/src/events.ts` (`mailSendSchema`), `mail/mail-queue.service.ts`, `MailService.send(mail, kind?, key?)`, admin `GET /api/admin/mail-queue`, `MAIL_QUEUE` env (env.ts, deploy-api.yml, deploy.md), `bullmq` pin, tests (also run once against real `redis:8.10.3-alpine`: retry, idempotent job id, keys).
- [x] **After deploy (owner), verified 2026-11-22:**
  - [x] Deploy with `MAIL_QUEUE` unset first (behaviour unchanged), then set the repo variable `MAIL_QUEUE=true` and run "Deploy API" again.
  - [x] Request an email sign-in code on carsua.app: the mail arrives; `docker compose exec redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli --scan --pattern "mq:mail:*" | head'` lists keys; `thr:*` keys are unaffected.
  - [x] As admin open `/api/admin/mail-queue`: `enabled: true`, `failed` is empty.
  - [x] Drill: `docker compose stop redis`, request a code: it still arrives (direct send) and the api log shows a `Mail queue:` WARN; `docker compose start redis`.

## Twelve-Factor audit (2026-11-18) - 4 small gaps, the rest compliant (step 1 of "Build order")

Checked against https://12factor.net. Already compliant: one repo / many deploys (I), Zod env + `assertProductionEnv` fail-fast in
`apps/api/src/env.ts` (III), every backing service by URL (IV), SHA-tagged images + env file + blue/green, immutable web releases (V),
`PORT` binding (VII), ingest as its own process type with `pg_try_advisory_lock` (VIII), `enableShutdownHooks` + exec-form `CMD` +
healthcheck (IX), same Postgres 18.6 in dev and prod (X), stdout logs + rotated json-file + Sentry (XI), migrations / `seed-if-empty` /
ingest as one-off `docker compose run --rm` with the release image (XII). Following every factor to the letter is not worth it for one VPS
and one API instance; the items below are the cheap ones.

- [x] **Done 2026-11-21 (built, awaiting deploy; write-up in `docs/plan-done.md`):** rollback by `image_tag` in "Deploy API" + `docs/deploy.md` "Rollback"; no `latest` in prod compose, `caddy:2.11.9` pinned; `stop_grace_period: 30s`; JSON api logs in production.
- [ ] **After deploy** (owner, items above; a check fails or something is missing: `docs/deploy.md` "If an After deploy check fails"):
  - [ ] On the VPS `cd /opt/carsua/compose && cat .env` shows the four tags (`API_TAG_BLUE`, `API_TAG_GREEN`, `ALPR_TAG`, `INGEST_TAG`; a missing one is seeded as `unset`), `docker compose config -q` passes, `docker compose ps` shows caddy on `caddy:2.11.9` (`docker compose exec caddy caddy version`).
  - [ ] `docker inspect --format '{{.HostConfig.StopTimeout}}' <live api container>` prints `30` (the colour switch recreates only the new colour; the old one gets it on its next deploy).
  - [ ] `docker compose logs api-<colour> --tail 5` shows JSON lines (`{"level":"log",…}`), and the admin Server tab still works.
  - [ ] Rollback drill: run "Deploy API" by hand with the previous SHA as `image_tag` (CI and build are skipped), `/healthz` green and the running image tag (`docker compose ps`) is that SHA, then run it again with an empty `image_tag`.
  - [ ] Caddy 2.11.9 behaves as before: `curl -sI https://carsua.app/` still has the enforced CSP header.

Not worth it now, revisit only at 2+ API replicas:

- Runtime-injected SPA config instead of build-time `VITE_*` (only matters with a real stage env promoting the same bundle).
- In-API timers (alarm poller, losses refresh, account purge, shares cleanup, server stats) would run once per replica: move to a
  `worker` process (microservices idea 6, "Optional later" below) or guard with an advisory lock (the cheap option). Digest is already safe (claim row in `app.digest_sends`), purge is an idempotent DELETE.
- `contact/contact-limiter.ts` is in memory (per process) on purpose, see "Redis throttler store"; the `ThrottlerModule` counters moved to Redis (2026-11-22).
- Log shipping / aggregation (Loki or similar): Sentry + `docker compose logs` is enough at this size.

## Assistant + embeddable widget (idea 2026-11-08, to discuss)

Rule-based (no AI, no MCP) Q&A assistant for a plate / VIN built on our own API, one custom element with chat / search / badge views, a floating launcher in the app and an iframe-only embed for other sites (open data + link-out). Plan, local-test recipe and parked ideas: [docs/assistant-plan.md](docs/assistant-plan.md).

- [ ] Discuss and approve the plan (embed scope, data shown on other sites, phasing)

## MCP server for AI agents (plan 2026-12-08, phase 1 built 2026-12-11: endpoint + 7 tools; registry submission open)

Remote MCP endpoint (`/api/mcp`, Streamable HTTP, anonymous, per-IP limits) so Claude / ChatGPT users can add carsua.app as a connector. Phase 1 = public stats + `search_knowledge` / `similar_models` reusing the Phase A vectors (no Gemini, no new tables). npm stdio package and WebMCP rejected / deferred. Comparison with 10 existing servers, risks and steps: [docs/mcp-plan.md](docs/mcp-plan.md).

- [ ] Owner decision: phase 2 plate / VIN tools (registry-only fields, tighter cap) or stats + knowledge only
- [x] Phase 1a (2026-12-11): `apps/api/src/mcp/` (controller + service, stateless web-standard transport), `MCP_THROTTLE`, `MCP_ENABLED`, tools `search_knowledge` + `similar_models`, unit test, curl check
- [x] Phase 1b (2026-12-11): `registry_stats` (8 topics), `wanted_stats` (aggregates only, no vehicle lists), `auction_stats`, `catalog_makes`, `catalog_model`; each result carries a carsua.app URL, tests. `growth` is not in `PUBLIC_API_PATH_PREFIXES`, so it is not exposed
- [x] Phase 1c (2026-12-11): `mcp.controller.test.ts` (429, 404, 405), inspector CLI lists 7 tools, curl calls verified locally
- [x] Local `claude mcp add` check (2026-12-11): `registry_stats` answered through Claude Code against the dev server (found the 3.3 MB overview; now capped at 50 brands / bodies, 21 KB, `MAX_RESULT_CHARS` guard)
- [x] Discovery (2026-12-11): `ard.json` + `ai-catalog.json` entry (`application/mcp-server-card+json`, url = the endpoint), `llms.txt`, `/about` note (ua/ru/en)
- [x] MCP Registry submission (2026-12-11): `app.carsua/carsua@1.0.0` published and listed (`curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=carsua"` shows status active); `infra/mcp/server.json`, DNS TXT proof on Cloudflare (the first record held the private key by mistake: deleted, key regenerated). Re-publish with a bumped `version` when the tool list changes (notes in docs/mcp-plan.md "MCP Registry submission")
- [x] After deploy (2026-12-11): `https://carsua.app/api/mcp` added as a custom connector in Claude.ai, 7 tools listed, "most common brands in Lviv region" answered via `registry_stats` `regions`; curl `initialize` / `tools/list` through Cloudflare gave 200, no challenge
- [x] Guide page `/mcp` (2026-12-11): connect steps and copy-ready snippets for Claude, Claude Code, ChatGPT, Cursor, VS Code, curl; tools, example questions, limits; sidebar, sitemap, footer, `/about` link, `llms.txt`, `STATIC_PAGES` (ua/ru/en)
- [ ] After deploy: `https://carsua.app/mcp` renders, appears in `/sitemap-pages.xml` (owner check)
- [ ] After deploy: Sentry stayed quiet around the connector test (owner check)
- [x] Docs: checklists "new endpoint", features-reference section, commands-reference

## AI chat: RAG + pgvector + Gemini free tier, SSE (plan 2026-11-14)

In-app chat that answers from a vector index (app help + Ukrainian registration law), the current plate / VIN and registry tools (Gemini function-calling), streamed over SSE. Supersedes the in-app chat of the assistant plan above (the embed widget stays rule-based). Plan: [docs/ai-chat-plan.md](docs/ai-chat-plan.md).

Reordered 2026-11-18: **Phase A (no LLM, local embeddings, semantic search UI) first**, then Phase B (Gemini + SSE chat). Embeddings are local (`multilingual-e5-small`, 384 dims); Gemini only generates.

Scope + UX decided 2026-12-03 (`docs/ai-chat-plan.md` "Phase A scope and UX decisions"): one search input (plate / VIN first, other text = semantic fallback, placeholder "Plate, VIN, car model or topic"), results as cards on the search page linking to existing routes, similar models + recall search as model-page sections, admin-only "Vectors" debug tab, new `app.search_misses` table. No `/smart-search` page, no `/ai` hub. One box = one session (max ~30 files).

- [x] A1-A3b, A5a, A5c-A5j, A5f-1 (2026-12-04 .. 2026-12-09): closed items archived verbatim in `docs/plan-done.md` "AI chat Phase A: closed items"; only open items and the "After deploy" boxes stay below
- [ ] A2c follow-up (optional): run `ingest:*-recalls:translate` slices to grow recall coverage (only 290 texts translated; the `mot` provider and the `mot_reasons` translation are done, A5b / A5f-1), then `pnpm ai:index` here and `run-ingest.sh ai-index` on the VPS. **Raised in priority 2026-12-09:** few indexed Golf recalls is one cause of the A4b-fix below
- [x] A4b-fix (found on prod 2026-12-09, UI part done 2026-12-10; the real cause is translation coverage, see A2c): diagnosis on the dev DB 2026-12-10: 30 RDW campaigns cover the Golf (0 CA) but only 3 are indexed (3 chunks x ua / ru / en); `rdw_recall_texts` has 290 texts per language for 5319 RDW campaigns (105 indexed), and `rdwBodies` correctly skips a campaign with any untranslated field. The 3 docs are the whole candidate pool and `miss: true` is right, so the 0.152 cutoff was **not** changed. Done: recall hits of a `forModel` search link to `/cars/<forModel>?section=recalls` (`scopeRecallLinks`, `helpers.ts`); "Show in list" waits for the row to exist and stop moving (`use-recall-focus.ts` retry, was a fixed 350 ms: first click missed)
  - [x] After deploy: on `/cars/volkswagen/golf` one click on "Show in list" scrolls to and highlights the row (needs a model with 2+ indexed recalls, e.g. Octavia) (verified 2026-12-11 on `/cars/skoda/octavia`, en, dark: "airbag" gives 8 hits, one click opens and highlights the row; Golf has too few indexed recalls, "airbag" alone is a miss there, "airbag recall" matches)
- [ ] Recall search scope note (optional, found 2026-12-10): until translation coverage grows, a model's search covers only its translated campaigns and says "No matching recalls found" for the rest. Show "searches N of M recalls" (needs the indexed count from the API) or hide the box below ~5 indexed recalls
- [ ] Dutch recall text in search (decided 2026-12-10, **later**, nothing built): leave the translation gap as is for now. Option 1: when the semantic search misses, run an ILIKE keyword search over the Dutch `rdw_recalls` text of the model and show the Dutch snippet with `GoogleTranslateLink` (the existing on-device "Translate here"); works for Dutch terms only ("airbag", "remmen"), no embeddings. Option 2 (B1): Gemini reads the Dutch text through a per-model recall tool (about 30 short texts) and answers in the user's language; Gemini as a batch translator instead of local NLLB is also possible (B0 terms first: free-tier data use). Indexing Dutch as a 4th language is not planned (cross-language retrieval is unreliable)
- [x] API JSON 404 (found 2026-12-09, fixed 2026-12-10; **prerequisite of B2**, done): an unknown `/api/*` path (e.g. `/api/chat/status`) returns the SPA HTML with HTTP 200; the SPA catch-all in `spa.controller.ts` should skip `/api/` and answer a JSON 404 (test + checklist "new endpoint")
  - [x] After deploy: `curl -i https://carsua.app/api/chat/status` returns 404 with a JSON body (not the SPA HTML) (verified 2026-12-11: unknown `/api/*` path answers 404 JSON `NOT_FOUND`; `/api/chat/status` itself is now a real 200 route)
- [x] Semantic throttle + one call (done 2026-12-10: option A, limit raised to 40/min, 429 shows "wait about 30 s" via `isRateLimited`, reuse it for the chat `rate` error; merge into one call not built; found 2026-12-09): `SEMANTIC_SEARCH_THROTTLE` is 20 / min per IP and one home search makes 2 calls (default + `source=mot`), so 8-10 searches a minute give 429, counted before the edge cache; the UI shows a generic "Request failed". Merge into one call or raise the limit, and show a "wait about 30 s" message. Use the same pattern for the chat `rate` error
- [x] A3c (2026-12-08) Admin "Vectors" tab (`/admin?tab=vectors`): `GET /api/admin/vectors` + `/misses` (AdminGuard, no-store, `ADMIN_VECTORS_THROTTLE`), contract `shared/src/adminVectors.ts`, web `routes/admin/vectors/`, `admin.vectors.*`. Details: `docs/features-reference.md` "Semantic search"
  - [x] After deploy: check the tab as an admin on prod (a11y by hand; only the unit axe test and the 401 guard were checked locally) (2026-12-11: tab loads, Misses list renders 18 rows, query field focus ring visible, signed-out `/admin?tab=vectors` redirects to the home page; full Tab walk through selects / table not reported)
- [x] A3d (code done 2026-12-08; prod check open below) Search quality fixes (found 2026-12-08 in the Vectors tab: "what does the AA prefix mean" [help] = false miss at 0.1912 vs cutoff 0.185; "how do I check a VIN" [all sources] = 8 recalls at 0.171-0.184, reported as a confident match, the help "How to search" chunk not in the top 8). Causes: one global cutoff on e5-small's narrow distance band, ~6000 catalog / recall chunks vs ~60 help chunks in one shared top-N, no VIN how-to text
  - [x] 1. (2026-12-08) All-sources search takes the nearest chunks **per source** and merges them (`SemanticSearchService.nearestChunks`), ranked by `rankedDistance` = distance minus `SEMANTIC_SOURCE_BONUS` (help 0.03, others 0; `shared/semanticSearch.ts`). The miss check uses the same score; hits keep the raw distance; admin hits carry an optional `score` and the table marks "past cutoff" by it. Unit tests in `helpers.test.ts`. **Retested 2026-12-08 in the Vectors tab (en): AA prefix, VIN, "Golf", "Volkswagen Golf airbag recall" right, "pizza recipe" still a miss but thin (best help 0.2213 raw = 0.1913 scored vs 0.185). ua / ru not retested; 0.03 kept, tune on the golden set (4)**
  - [x] 2. (2026-12-08) VIN how-to sections "How to check a VIN" + "Where to find the VIN" in `scripts/seed-data/ai-corpus/help/{ua,ru,en}/search.md`
    - [x] (2026-12-08) dev `pnpm ai:index`: embed 6 (2 sections x 3 languages), rest unchanged. en retest: "how do I check a VIN" best 0.0904 (new chunk, was a help chunk missing from the top 8), "where is the VIN" best 0.1060, both a match
    - [x] (2026-12-08) ua "як перевірити VIN" best 0.0776, ru "как проверить VIN" best 0.0725, both the new chunk first, both a match ("де знайти" / "где найти" not run, same section ranks 2nd in both)
  - [x] 3. (2026-12-08) Per-source miss cutoff `SEMANTIC_MISS_DISTANCE_BY_SOURCE` (help 0.195, catalog / recall 0.152, law 0.185) on the raw distance, `isSemanticMiss` / `isWithinCutoff` in `shared/semanticSearch.ts`; API `isMiss(rows)`, admin `wouldMiss`, Vectors table per-source "past cutoff". Gap check not needed. Bands are thin (help 0.1912 vs 0.2000, catalog 0.1451 vs 0.1579), see features-reference
  - [x] 4. (2026-12-08) Golden set: `scripts/src/ai-golden-set.ts` (34 queries), `ai-golden-eval.ts`, `pnpm ai:golden`; 34/34 on dev with the cutoffs above. Optional follow-up: add real queries from prod `app.search_misses`
  - [x] 5. (2026-12-09) Vectors summary line prints the cutoff of the best hit's source (`summaryCutoff` in `admin/vectors/helpers.ts`, from `SEMANTIC_MISS_DISTANCE_BY_SOURCE`; `-` with no hit) instead of the global 0.185; the API `missDistance` field is unchanged. Tests in `AdminVectorsTab.test.tsx`
  - [ ] After deploy, all of A3d on the VPS at once (A3d.2 + A3d.3 are code / corpus changes):
    - [x] (2026-12-08) `bash /opt/carsua/compose/run-ingest.sh ai-index`: embed 6, unchanged 6002 (help 66, catalog 5394, recall 548)
    - [x] (2026-12-08) Vectors tab on prod: "what does the AA prefix mean" en = match but **thin** (help plate-regions 0.1933 vs cutoff 0.195), "how do I check a VIN" en 0.0904 and "як перевірити VIN" ua 0.0776 = help chunk first, "pizza recipe" (run in ua) = miss, "Volkswagen Golf" ua = match, per-source "past cutoff" marks right. Not run on prod: ru VIN, "рецепт борщу"
    - [x] Follow-up: the Vectors summary line prints the cutoff of the best hit's source (done as A3d.5, 2026-12-09)
    - [ ] Optional: phrase a plate-prefix question into `help/*/plate-format.md` so the AA question has more margin (prod 2026-12-09: best hit `help/data-sources` 0.193 vs cutoff 0.195, `help/plate-regions` 0.197)
    - [ ] Optional: copy a few real queries from the Misses list into `ai-golden-set.ts` and run `pnpm ai:golden` against a dev DB indexed from the same corpus
- [x] A4a (2026-12-08) "Similar models" LazySection on the model page: `GET /api/search/semantic/similar?make=&model=&lang=[&limit=]` (contract `shared/src/similarModels.ts`, `SimilarModelsService` reuses `nearestChunks` with `source: catalog`, query vector = the model's own stored chunk, no embedding run), web `components/catalog/SimilarModels.tsx`, keys `catalog.similar.*`. Details: `docs/features-reference.md` "Semantic search"
  - [x] Cloudflare Cache Rule "Cache API rollups": path list now ends with `/api/dream/summary` `/api/search/semantic` `/api/search/semantic/similar` (saved 2026-12-08, `docs/deploy.md`)
  - [ ] After deploy, prod check (A4a + the rule fix):
    - [x] `/api/search/semantic/similar?make=volkswagen&model=golf&lang=en` returns ~6 models, none is `volkswagen/golf`; an empty `models` = prod has no catalog chunks, run `pnpm ai:index` against prod
    - [x] (2026-12-08, mount live; the plain run had 0 chunks to embed, so a write to the cache happens only when the corpus changes) Fix `run-ingest.sh ai-index` on the VPS: the ingest container (deploy uid) cannot create `/repo/scripts/.cache` (EACCES) for the embedder weights. Prod index was built 2026-12-08 with a manual `docker compose run -v /opt/carsua/ingest-cache:/repo/scripts/.cache ingest tsx src/run-job.ts ai-index`; add that bind mount (or an `AI_MODEL_CACHE_DIR` env) to the `ingest` service in `infra/docker-compose.prod.yml` so the plain job works
    - [x] `curl -sI` the same URL twice: 2nd `cf-cache-status: HIT`, `cache-control: public, max-age=300, s-maxage=3600`; same for `/api/search/semantic?q=brake%20recall&lang=en` and `/api/dream/summary`
    - [x] `/cars/volkswagen/golf` in ua / ru / en: "Similar models" card between "Other models of the make" and the advanced-search note, chips open the neighbour pages, no layout jump
    - [x] Edge cases: unknown slug = no empty card, offline = no card and no error, keyboard Tab reaches the chips (visible focus)
    - [x] (2026-12-08, gap confirmed in the browser) After deploying the model page spacing fix (`CatalogModelRoute.tsx`: `space-y-4` -> `flex flex-col gap-4`, the `display: contents` LazySection wrapper had no margin): hard refresh `/cars/volkswagen/golf`, the gap above and below "Similar models" matches the other cards, and the rest of the page spacing is unchanged
    - [ ] Optional: more than 60 requests/min with different slugs gives 429
- [x] A4b (2026-12-08) "Search recalls" field in the model page recall section
  - Decided 2026-12-08: field above the recall list, semantic search scoped to this model, no plain-text fallback, helper text "EU (RDW) and Canada recalls" (NHTSA is not in the corpus), field only when the model has indexed recalls
  - [x] (2026-12-08) 1. Migration 0109 `app.ai_chunks.models text[]` + GIN (a recall doc links only its top model by `url`, so `url` cannot scope a model); `recallDocs` sets every covered `<make>/<model>`; `planIndex` retitles (no embedding) when the list changes
  - [x] (2026-12-08) 2. API: `forModel=<make>/<model>` on `GET /api/search/semantic`, needs `source=recall` (Zod refine), `arrayContains(aiChunks.models, ...)` in `nearestInSource`; no miss row (a source filter already skips it)
  - [x] 3. Web: `RecallSearch` above the recall lists (3a-3d done 2026-12-08, sub-steps below). Design (proposed 2026-12-08, ask the owner "go" before step 3c): `RdwRecalls` gets raw brand / model strings, not slugs, and is also mounted by `ResultCard` and `VinTypicalData`, so it gets an optional `modelKey` (`<makeSlug>/<modelSlug>`) passed `ModelVariants` -> `ModelSections` -> `RdwRecalls`; no `modelKey` = no field. The field shows only when the RDW or CA match exists (proxy for "has indexed recalls"; NHTSA is not in the corpus). A campaign `<li>` has no id and its `<details>` is closed and uncontrolled; the market groups are closed `VinToggleSection`s, each list shows `RECALLS_PREVIEW` (3) rows, the RDW list is capped, and the CA list is per model-year without US twins, so a hit may be absent from the lists
    - [x] (2026-12-08) 3a. Query layer: `getSemanticSearch(q, lang, signal, { source, forModel })` in `lib/api.ts`; `recallSearchQuery(q, lang, modelKey)` in `lib/queries.ts` (`queryOptions`, key `['semantic', 'recall', lang, modelKey, q]`, online-only, not in `lib/offline-cache.ts`, same retry rule as `semanticSearchQuery`); pure helper `recallHitTarget(docId)` -> `{ market: 'rdw' | 'ca', code } | null` (+ test); first verify that `recall.code` equals the docId id (RDW `referenceCode`, CA `recallNumber`)
    - [x] (2026-12-08) 3b. Jump plumbing without UI: `id="recall-<market>-<code>"` on the RDW / CA `<li>`; `RdwRecalls` holds `focusTarget { market, code, nonce }`; the matching `VinToggleSection` opens via `openSignal`; `RdwRecalls` / `CaRecallList` take controlled `expanded` + `openCode` (past the preview, `<details>` open), then `scrollElementIntoView` and a temporary highlight ring (clear with a `setTimeout` effect that returns `clearTimeout`; no setState in effect bodies); `NhtsaRecallList` untouched; tests
    - [x] (2026-12-08) 3c. (3b left for 3c: `RdwRecalls` calls `useRecallFocus()` and destructures only `focus` / `highlightedId`; 3c also takes `show` and passes it to `RecallSearch`; "is the code in the loaded lists" = `match.recalls` / `ca.recalls` codes, computed in `RdwRecalls`; `modelKey` plumbing `ModelVariants` -> `ModelSections` -> `RdwRecalls` also lands here) `RecallSearch.tsx` (default export, `Props`, debounced input min 3 chars, helper text "Searches EU (RDW) and Canada recalls"): result cards (flag, title, snippet) with a "Show in list" button only when `recallHitTarget` finds the code in the loaded lists; empty state "No matching recalls found. The full list is below." (an `isSemanticMiss` answer counts as empty, hits are not shown); loading / offline / 503 get a quiet line; announce through `LiveAnnouncer`; i18n `vin.recallSearch.*` (key renamed: the vin pack matches the first key segment only; `RecallSearch.tsx` added to its owners) ua / ru / en in the `vin` pack (read features-reference "Language dictionaries" first; "-" not an em dash); colocated tests (empty, miss, jump)
    - [x] (2026-12-08) 3d. Docs: the matching `.claude/skills/` checklist "new endpoint/route" + "docs after a feature"; features-reference "Scoped recall search" bullet (drop "UI not built yet", describe the field, `modelKey`, the jump; built in 3c: `RecallSearch.tsx`, keys `vin.recallSearch.*` in the vin pack, hits hidden on `miss`, "Show in list" only for codes in the loaded lists, online-only; also add `RecallSearch.tsx` to the vin pack owners list if the "Language dictionaries" text names owners); tick the A4b box; release notes only if the checklist asks
  - [ ] After deploy, on the VPS: the migration runs, then `bash /opt/carsua/compose/run-ingest.sh ai-index` = embed 0, retitle about 548 (recall rows), then a second run = retitle 0
  - [x] After deploy: `/api/search/semantic?q=airbag&lang=en&source=recall&forModel=volkswagen/golf` returns only recalls that list the Golf (also ones whose url points at another model); `forModel` without `source=recall` = 400; check the recall miss cutoff 0.152 on 5 to 10 real model-scoped queries (verified 2026-12-11 on prod: 3 hits, all mention Golf; `forModel` without `source` answers 400 `forModel needs source=recall or mot`)
  - [ ] After deploy, browser (A4b UI, not yet checked in a real browser): `/cars/volkswagen/golf` recall section, open it, type "airbag" in "Search recalls" (ua / ru / en, light + dark, mobile width): hit cards show flag / title / snippet; "Show in list" opens the market group, expands the row, scrolls and highlights it; a nonsense query shows "No matching recalls found. The full list is below."; offline shows the quiet line; Tab order and screen-reader announcement OK **2026-12-11 seen: en dark desktop (Octavia hits + Show in list, Golf nonsense and no-hit line), ua (Golf "подушка" no match, Octavia Dutch word no match). Not yet: light theme, ru, mobile width, offline line, screen reader**
- [x] A5b (2026-12-09) `mot` provider: migration 0110 (source CHECK + `mot`), `AI_CHUNK_SOURCES` / `SEMANTIC_SOURCES` + `mot`, `loadMotDocs` (grain B, one doc per car model x band x language, 4283 docs / 12849 chunks on dev, 664 models), url `?section=faults&tab=b<i>`, `SEMANTIC_DEFAULT_SOURCES` keeps `mot` out of the unfiltered search until A5c / A5e. Gap: 70 trim-family models (Model Y, ID.4, EV6 ...) have no chunks (the prefix pooling is in `apps/api`). Write-up in `plan-done.md`
  - [ ] After deploy, on the VPS: the migration runs, then `bash /opt/carsua/compose/run-ingest.sh ai-index` = embed about 12849 (mot), then a second run = embed 0, retitle 0
  - [x] (2026-12-09, prod agent run: `mot/kia/ceed/b2, b3, b0 ...`, the unfiltered query returns only help / recall / catalog) After deploy: `/api/search/semantic?q=Kia%20Ceed%20common%20faults&lang=en&source=mot` returns `mot/kia/ceed/b<i>` docs with a `?section=faults&tab=b<i>` url; the same query without `source` returns no `mot` hit
- [x] After deploy (A5c2b) (2026-12-09, prod agent run: "Kia EV6 100k brakes" en and "Kia EV6 100 тис гальма" ua give `mot/kia/ev6/b4`, km 100000): `pnpm ai:index` on the VPS (the `mot` docs of trim families are new); then `GET /api/search/semantic?source=mot&q=Kia EV6 100 тис гальма` returns hits
- [x] (2026-12-09, prod browser agent run, en / ru / ua, dark theme, 390 px: faults card with UK chip and caveat, links to `?section=faults&tab=b4`; "zzzz qqqq" = not found first) After deploy (A5e): on the home page search "Golf 100 тис гальма" (ua) and "Kia EV6 100k brakes" (en): a "Common faults" card with the UK chip and caveat sits above the other hits and opens `?section=faults&tab=b<i>`; "zzzz qqqq" still shows "not found"
- [x] After deploy (A5g, prod 2026-12-09 findings): VPS has no pnpm: the reindex is `bash /opt/carsua/compose/run-ingest.sh ai-index`; its first run failed with ENOENT on `apps/web/src/i18n/ru.json` (the ingest image lacked the dictionaries; `scripts/Dockerfile` now copies them, ingest redeploys on a change to them). After the ingest redeploy: run it again, `SELECT source, lang, count(*) FROM app.ai_chunks GROUP BY 1, 2` shows `mot` for ua / ru / en, then retest the A5c2b / A5e boxes with a fresh query (edge caches a URL for 1 h; send UTF-8 percent-encoded Cyrillic, Git Bash on Windows turns raw Cyrillic into `?`) (verified 2026-12-11: `mot` 4575 per language ua / ru / en on prod)
- [x] (2026-12-09, prod agent run: `["nissan/juke"]`, km 85000, band 3; Лачетті gives chevrolet + daewoo lacetti) After deploy (A5i): `GET /api/search/semantic?source=mot&lang=ru&q=Нісан Джук 85 тис гальма` (a new query, percent-encoded) gives `models` `["nissan/juke"]`; "Лачетті 95 тис шини" gives chevrolet/lacetti + daewoo/lacetti
- [x] (2026-12-09, prod agent run: `resolved.km` 100000, Tesla Model 3 120k = one card, band 4 = 100-150k) After deploy (A5h): `GET /api/search/semantic?source=mot&lang=en&q=Kia EV6 100k brakes 2` (a new query: the edge caches a URL for 1 h) shows `resolved.km` 100000; home search "Tesla Model 3 120k tyres" shows one card (band 100-150); "Golf 100 тис гальма" and "Kia EV6 60k steering" unchanged
- [ ] A5f-2 (optional, widens beyond roadworthiness; the translation is the real fix for the ua / ru gap A5d measured: 235 of 313 reasons have no ua / ru label, 3.4% of top-3 slots affected) more fault sources (the 235 `mot_reasons` are translated, A5f-1): NHTSA complaints (component + odometer + free text, per make / model / year; live API today, needs an ingest table) as a `complaint` source; RDW APK defects (NL) if the open dataset has per-model counts. Each = own migration for the source CHECK, provider, caveat wording
- [x] B0 decisions recorded (2026-12-09, design in `docs/ai-chat-plan.md` "Phase B decisions"): model `gemini-3.5-flash-lite`, free about 15 RPM / 500 RPD per project, `AI_DAILY_BUDGET` 400 counts calls, day keyed to Pacific time; tools = plate / VIN + `stats_top` + `auction_top`; "Ask the assistant" links are click-only
  - [x] B0 verify (done 2026-12-10, owner, AI Studio): `models/gemini-3.5-flash-lite` exists in `models.list`; the "All models" row of project Carsua (free tier, no billing) reads **15 RPM / 250K TPM / 500 RPD**, so `AI_DAILY_BUDGET` 400 stays; the key is in the Carsua project. Terms read (see "Region block" below and `docs/ai-chat-plan.md` "Phase B decisions"): free-tier content is used by Google and may be read by human reviewers, and unpaid services may not serve users in the EEA / UK / Switzerland
  - [x] Region block (decided 2026-12-10, free tier only for now): the chat is **off for visitors in the EEA, UK and Switzerland** (Google: "You may use only Paid Services when making API Clients available to users in the EEA"). Code done 2026-12-10 (B1 step 1; `isChatRegionBlocked` + `CHAT_BLOCKED_COUNTRIES` in `packages/shared/src/chat.ts`, checked in `chat.controller.ts` / `chat.service.ts` from `CF-IPCountry`, `GET /api/chat/status` says `enabled: false, reason: region` so the launcher stays hidden, `POST /api/chat` answers 403 `region`, unit tests). Owner (Cloudflare), done 2026-12-10: Network > IP Geolocation is On, and the WAF custom rule "Chat: block EEA, UK, CH" (Block, Active) is deployed on `POST /api/chat` (matches nothing until B1; **B1 must use exactly `POST /api/chat`, or the rule must be edited**; check "Total requests matched" in Security > Events after deploy). Revisit when billing is enabled (the paid terms then allow these regions)
- [ ] Law corpus (optional, not built; `docs/ai-chat-plan.md` section 4): `scripts/seed-data/ai-corpus/law/ua/*.md` (Закон про дорожній рух, КМУ №1388, ПДР excerpts, front-matter `title` + `url`) and a `law` provider in `ai-index.ts`; the chat can ship on help / catalog / recall / mot without it
- [ ] B1 API (**step 1 done 2026-12-10**: shared `chat.ts` contracts, SSE via `StreamableFile` over `sseStream` (flush and disconnect-abort verified on Nest 11.2.12 / Fastify), `GET /api/chat/status`, `POST /api/chat`, region 403, `CHAT_THROTTLE` 4/min + 10 per 10 min, `AI_CHAT_FAKE=true` dev provider with magic questions `!rate` `!fail` `!budget` `!tool`, tests colocated; **step 2 DONE, committed and deployed 2026-12-10, real stream, retrieval and SSE checked on prod; tool calls are covered by unit tests, no live tool question was run** - scope: `@google/genai` provider (pinned) + `GEMINI_API_KEY` / `GEMINI_CHAT_MODEL` / `AI_DAILY_BUDGET` in `env.ts` + `deploy-api.yml` + `docs/deploy.md`, `aiChatEnabled` gets the key, retrieval top 4, tools, daily budget + `ai_usage` migration, SSE through Cloudflare / Caddy check): `apps/api/src/chat/` (Gemini provider, retrieval reuse of `SemanticSearchService` top 4, tools, SSE controller, throttle, daily budget), shared `chat.ts` contracts (events `token`, `tool_start`, `tool_end`, `sources`, `error`, `done`)
  - [x] Owner: Cloudflare Security > Events, WAF rule "Chat: block EEA, UK, CH" matches only EEA / UK / CH requests (not checkable from a non-EU IP; the rest of the box below is done). 2026-12-11: rule seen saved and Active (Custom rule #1, Block, expression = POST + `/api/chat` + the 32 codes), Events 0 and no custom-rule hits in 24 h Analytics, so nothing non-EEA is blocked; **verified 2026-12-11**: `curl -X POST /api/chat -d {}` from the VPS (Contabo, France, `loc=FR`) got the Cloudflare block page (403, "Attention Required!", no `cf-mitigated`), and Security > Events shows it: Custom rules, Block, France, `/api/chat`, rule "Chat: block EEA, UK, CH"
  - [x] After the first deploy that includes B1 (read-only; **verified 2026-12-10 on prod, except the WAF Events check**: status is `{"enabled":true}` with `Cache-Control: private, no-store` and `vary: CF-IPCountry`; `POST /api/chat` answers 200 `text/event-stream` from a non-EU IP; `curl -N` shows tokens arriving incrementally (7 token events over about 0.9 s, then `sources`), so no `flush_interval -1` is needed; the Golf 7 question is answered from the MOT document): `curl -si https://carsua.app/api/chat/status` is JSON with `cache-control: private, no-store` and `vary` listing `CF-IPCountry` (and `cf-cache-status` is not HIT); a non-blocked `POST /api/chat` is 503 `disabled` until a key exists; Cloudflare Security > Events shows the WAF rule "Chat: block EEA, UK, CH" matching only EEA / UK / CH requests; with a key, check that SSE tokens arrive incrementally through Cloudflare + Caddy (`curl -N`), add `flush_interval -1` to `infra/Caddyfile` if they arrive in one block.
  - [x] Migration `0111_*` extends `app.ai_usage` (calls, messages, tool calls, input / output tokens, errors by code, day in `America/Los_Angeles`); never edit the applied 0107 (done: `0111_ai_usage_counters.sql`, applied on dev and prod)
  - [x] Pin `@google/genai` (add a "Version pins" row if it is held back) (done: exact `3.8.0` in `apps/api/package.json`, no caret, not held back so no pins row)
  - [x] Propose the SSE-without-`@Res()` approach to the owner first (`StreamableFile` over `Readable.from(sseEncode(...))`; verify incremental flush on Nest 11.2.12, `wiki-recolor` only streams a buffer), then build; admin "AI usage" tab (daily calls / tokens / errors from the usage metadata, counters only; `app.ai_usage` already collects input / output tokens per day since step 2, only the admin view is missing; Google's API reports no remaining quota, so "left" = used vs our own `AI_DAILY_BUDGET`) (proposal and build done in step 1; **the admin "AI usage" tab is still open**, tracked in the optional list)
  - [x] Admin "AI usage" DONE 2026-12-11 (code + tests, **not deployed**; built as a "Gemini usage" section on top of the Chat quality tab, `GET /api/admin/ai-usage`, no migration; `docs/features-reference.md` "AI chat answer feedback"). Owner: open `/admin?tab=quality` on dev and compare today's calls with `SELECT * FROM app.ai_usage ORDER BY day DESC LIMIT 3` (Google AI Studio shows requests only, no tokens). Original scope: daily calls / messages / tool calls / tokens / errors by code from `app.ai_usage` vs `AI_DAILY_BUDGET`, counters only, never message text; Google reports no remaining quota
- [x] B2 Web (**B2 leftovers DONE 2026-12-11: `releases.ts` items in `2026-12.ts`, `AskAssistantLink` also on the catalog model / make not-found cards and the empty search history; not deployed**; drawer built 2026-12-10, against the fake provider; entry points open**: launcher + drawer on `ui/Modal` as a right side sheet, `components/chat/`, reducer + tests, `chat` i18n pack, `e2e/tests/chat.spec.ts`; conversation is local to the drawer and dies on close; **entry points + `/privacy` assistant section DONE 2026-12-10**; nothing left open): launcher + drawer on `components/ui/Modal` (modal-only today; a non-modal variant is a decision at B2), SSE parser, i18n `chat.*`, "Ask the assistant" entry points (invalid plate / VIN message, semantic fallback banner, empty states; enabled only, prefill masked). Needs the "API JSON 404" box above first. Accessibility: `docs/accessibility-plan.md` Step 13
  - [ ] B2 privacy copy (2026-12-10; About entry + Gemini source done 2026-12-11): drawer note and About say Google may use the text and **human reviewers may read it**, and "do not enter personal data" (Google: "Do not submit sensitive, confidential, or personal information to the Unpaid Services"); the launcher is hidden when `/api/chat/status` says `reason: region`
  - [ ] B2 acceptance (added 2026-12-09, `docs/ai-chat-plan.md` section 5 "Agentic UI contract"): pure `reduceChatEvent` reducer (idle / streaming / tool-running / done / error / cancelled) with unit tests; visible tool-step rows; Stop keeps the partial answer, Retry re-sends; citation chips in retrieval order; one polite live region (start / finish only, never per token); Playwright spec with a mocked chunked SSE route (stream, tool row, stop, 429, `disabled`); axe pass on the open drawer
- [ ] B2b chat UX follow-ups (discussed 2026-12-10, `docs/ai-chat-plan.md` "Chat UX follow-ups", nothing built):
  - [x] Loading indication: `ChatLauncher` `Suspense fallback={null}` shows nothing while the drawer chunk + `chat` pack load on the first click; show a spinner on the launcher (or a skeleton sheet) and test it. Everything chat stays lazy (drawer, reducer, pack; only the launcher + status query load with the layout). **DONE 2026-12-10:** spinner pill `ChatLoading` (role=status, `chat.loading` kept in core) as the Suspense fallback; build check: `ChatDrawer`, `ChatLauncher` and the `chat` packs are separate chunks, `index.html` references none of them.
  - [x] Resizable / movable drawer (like `react-resizable-panels`, dependency NOT added yet, a ~40-line pointer-drag handle on the sheet edge is enough): drag the left edge to resize (min 320 px, max 70 vw), width in `localStorage`, keyboard (`role=separator`, arrows), double-click resets; mobile stays full width. Open question: a non-modal docked variant (`ui/Modal` is modal-only, the page is inert behind it) is the real prerequisite for a "mover" and for side-by-side use. **DONE 2026-12-10:** `use-chat-resize.ts` (pointer drag + arrow keys + double-click reset, `role=separator`, width in `localStorage` `carplates.chat.width`, 320 px .. 70 vw, desktop only). Still open: non-modal docked variant.
  - [x] Deep link `?chat=1` (optional `&q=` prefill, never auto-sent, run through `maskIdentifiers`, ignored when status is not enabled): opens the default empty chat; closing drops the param. Share button in the drawer header copies it. **DONE 2026-12-10:** launcher opens on `?chat=1`, `?q=` prefills (masked, never sent), the header link button copies `/?chat=1`; closing drops the params.
  - [ ] Share a conversation, step 1 (no server): "Copy as text" / download `.txt` in the drawer, plain text with the source links. Step 2 (decided later, only if wanted): immutable snapshot link, needs a table + privacy page + expiry + `noindex`; not before step 1 is used.
  - [ ] Chat history for signed-in users (later, after B1 step 2): `app.chat_threads` / `app.chat_messages` (new migration, named FKs, cascade on account deletion, listed in the privacy texts), opt-in toggle, retention (30 days), list + delete in the account area, contract in its own file `packages/shared/src/chat-history.ts`, online-only (add chunks to `globIgnores`). Anonymous users keep the current rule: the conversation dies on close.
  - [ ] Context window: current limits are `CHAT_MAX_MESSAGES` 12 and 1000 chars per message on the server, the client sends the last `CHAT_HISTORY_TURNS` = 6 turns, each cut to 1000 chars (a longer assistant answer is truncated in the history it is sent back with). Gemini model window (1M) is not the constraint, TPM / RPD are. Open: show a "conversation is long, earlier messages are not sent" hint after 6 turns, and raise the per-message cap for assistant turns only if answers get cut in a way that hurts.
  - [x] Close confirmation **DONE 2026-12-10**: closing a drawer that has a conversation asks "keep and close / discard and close / stay" (`ChatCloseDialog`, `Modal` got a `beforeClose` veto). Keep = the last 12 turns in `localStorage` `carplates.chat.history` (this device only, Zod-validated on load, restored on the next open); discard clears it. Signed-in server history is the separate box above. Privacy copy: mention the local copy in About / privacy page (open).
  - [x] Chat history **DONE 2026-12-11**: the close dialog is gone; every finished answer is autosaved into up to 20 conversations (`carplates.chat.conversations`), a 🕘 button lists them (open to continue, delete one or all behind `ChatDeleteDialog`), a page-link chip saves and closes the drawer. Privacy page text (`legal.privacy.assistant.p`, ua / ru / en) updated. The old `ChatCloseDialog.tsx` file is unused and can be deleted.
  - [ ] Token meter + "new chat with summary" (discussed 2026-12-10, design only): estimate tokens client-side (about chars / 3 for Cyrillic, / 4 for Latin, no tokenizer dependency; the server reads the real `usageMetadata` later and can send it in the `done` event). Soft threshold (about 60 % of the 6-turn budget, and always when the oldest turns are no longer sent): banner "This conversation is getting long, earlier messages are not used. Start a new chat with a summary?". Summary = one extra Gemini call (`POST /api/chat` with a `summarize` flag or a `kind: 'summary'`, 1 budget call, output capped to about 150 words in the chat language, run through the same region / throttle / `AI_DAILY_BUDGET` rules); the result becomes the first, editable "context" message of a new chat (shown to the user, sent as a user message prefix, never hidden). Needs B1 step 2 (a real provider); the fake provider can return a canned summary for the UI. Cheaper fallback without Gemini: keep the last 2 Q/A pairs verbatim as the carried context.
- [x] B3a DONE 2026-12-11 (code, tests; **not deployed**; owner steps below: migration 0112 on dev, then try the queue). Original scope (no LLM, can go before B1; `docs/ai-chat-plan.md` section 6b): miss triage queue in the admin Vectors tab: label per miss (`off-topic` / `needs help chunk` / `needs synonym or alias` / `real fault query` / `ignore`, new migration), keyboard-first (arrows, digit keys, bulk, undo), "Promote to golden set" exported with `pnpm ai:golden:export` (the UI never writes `ai-golden-set.ts`), tests + axe
  - [x] Owner: migration 0112 on dev, queue tried in the browser, `pnpm ai:golden:export` printed a line (2026-12-11)
  - [ ] Optional: hide the Promote link for masked (`***`) rows (export skips them anyway); ua / en duplicate of one miss is a search-side language issue, not triage
  - [ ] Deploy (api + web; migration 0112 is additive, blue/green safe), then check `/admin?tab=vectors` on prod: label one row, Ctrl+Z, `PUT /api/admin/vectors/misses/labels` 200
  - [ ] Playwright spec for the triage queue (no admin e2e fixture exists yet; reducer, component and axe tests cover it for now)
- [ ] B3b (needs B1 / B2; decided 2026-12-11: no query text in traces, 90-day retention, one `PATCH /api/chat/answers/:id` for rating + citation click):
  - [x] Step 1 trace row DONE 2026-12-11 (code + tests, **not deployed**): migration 0113 `app.chat_traces`, `ChatTraceService` (save + daily 90-day purge), `done` event carries `answerId`; provider fills chunks / tools / calls / tokens, service the latency and error code
  - [x] Step 2 thumbs + `PATCH /api/chat/answers/:id` DONE 2026-12-11 (code, tests, privacy + About text, **not deployed**; `docs/features-reference.md` "AI chat answer feedback")
  - [x] Step 3 admin "Chat quality" tab DONE 2026-12-11 (`GET /api/admin/chat-quality`, `/admin?tab=quality`, tests, **not deployed**; `docs/features-reference.md` "AI chat answer feedback") · [ ] step 4 `ai:chat-eval` (**postponed by the owner 2026-12-11**, design proposal given: 18 questions ua / ru / en, real provider through a standalone Nest context, exit 1 on a failed check / 2 on an upstream error; waits for answers)
  - [x] Owner: migration 0113 applied on dev (2026-12-11, `app.chat_traces` exists, 0 rows until an answer is traced)
  - [x] Owner: open `/admin?tab=quality` after rating a few answers (verified 2026-12-11 on prod: stats, Gemini usage section, tables load, period select opens, `chat-quality?days=30` 200; 7 answers, 2 up / 0 down; down-voted list not exercised, no thumbs-down yet)
  - [ ] Owner: rate one answer in the dev browser and check the row (SQL in the After deploy box below)
  - [ ] Step 4 left: `ai:chat-eval`. After deploy (with step 1; **2026-12-11 prod: migrations 0112 + 0113 applied, PATCH through Cloudflare = JSON 404 `NOT_FOUND`, `cf-cache-status: DYNAMIC`; a real thumbs-up stored `rating=up`; `cited_click` still `f` on that row, a citation chip click on a fresh answer is not confirmed**): `PATCH` reaches the API through Cloudflare, e.g. from the dev machine `curl -i -X PATCH https://carsua.app/api/chat/answers/00000000-0000-4000-8000-000000000000 -H "content-type: application/json" -d '{"rating":"up"}'` answers a JSON **404** (not a 403 / 405 from the edge); then rate one real answer in the browser and check the row: `SELECT rating, reason, cited_click FROM app.chat_traces ORDER BY created_at DESC LIMIT 3`
  - Original scope: per-answer thumbs (enum reason only, no free text), trace row per answer with ids and counters only, admin "Chat quality" tab (ratings, p50 / p95 first-token latency, tool errors, citation clicks), `pnpm ai:chat-eval` generation eval (by hand, counts against `AI_DAILY_BUDGET`). Owner decisions first: store the masked query per rated answer or not; thumbs timing; eval in CI or by hand
- [ ] Docs + release: features-reference, About privacy note, `releases.ts` (chat entries for 2026-12-10 / 2026-12-11 are in `releases/2026-12.ts`; re-check the final text and version on the deploy day)
- After deploy:
  - [x] (2026-12-09, `ai_chunks` serves queries on prod) First deploy builds `carsua-postgres:18.7-pgvector0.8.7` on the VPS and **recreates the Postgres container** (brief DB restart, same data dir; `docker compose build postgres` runs before migration `0107`).
  - [x] A3a: the first api deploy builds a bigger image (+~600 MB, weights downloaded from Hugging Face at build time) and raises the api memory cap to 1536m; run `pnpm ai:index` on the VPS before the endpoint returns anything (an empty `ai_chunks` answers `miss: true` with no hits), then `curl "https://carsua.app/api/search/semantic?lang=en&q=Volkswagen%20Golf"` (first call ~1 s: model load, then `cf-cache-status` MISS then HIT) (verified 2026-12-11: `/api/search/semantic` answers on prod, first call `cf-cache-status: MISS`, second `HIT`)
  - [x] (2026-12-09, prod agent run: second request `cf-cache-status: HIT`, `s-maxage=3600`) A3a: add `"/api/search/semantic"` to the Cloudflare "Cache API rollups" rule expression (`docs/deploy.md`, the `in {...}` list); `deploy-api.yml` already purges the prefix
  - [x] Create the API key in the AI Studio project whose limits were read (limits are per project), set `GEMINI_API_KEY` and `AI_DAILY_BUDGET=400` on the VPS (never in the repo), run `bash /opt/carsua/compose/run-ingest.sh ai-index` (done 2026-12-10: the chat answers on prod)
  - [x] About privacy entry: free-tier prompts may be used by Google; re-read the AI Studio rate-limit table (it changes) (done 2026-12-11, limits re-read in B0)
  - [x] Check SSE streams through Cloudflare / Caddy (no buffering) (verified 2026-12-10, tokens arrive incrementally, no `flush_interval` needed)
  - [ ] Phase A VPS pass (owner SSH, `cd /opt/carsua/compose; export COMPOSE_FILE=docker-compose.prod.yml`; closes the still-open after-deploy boxes above for A3c / A4b / A5b / A5g):
    - [x] `docker compose exec postgres psql -U carplates -d carplates -c "SELECT name, applied_at FROM registry.__migrations WHERE name >= '0107' ORDER BY 1"` lists 0107-0110; `\dx vector` shows the extension (verified 2026-12-11: 0107-0111, vector 0.8.7)
    - [x] `... -c "SELECT source, lang, count(*) FROM app.ai_chunks GROUP BY 1,2 ORDER BY 1,2"`: help / catalog / recall / mot in ua, ru, en (mot about 4575 per language) (verified 2026-12-11: help 22, catalog 1798, mot 4575 per language; recall en 354, ru 97, ua 97)
    - [x] `bash /opt/carsua/compose/run-ingest.sh ai-index` prints embed 0, retitle 0 (idempotent) **2026-12-11 first run was NOT a no-op: `embed 294, delete 294, unchanged 19439` (corpus 19733: help 66, catalog 5394, recall 548, mot 13725; probably changed chunk text, e.g. new translations); it completed; **second run 2026-12-11: `embed 0, retitle 0, delete 0, unchanged 19733`, idempotent**
    - [x] `... -c "SELECT count(*) FROM app.ai_chunks WHERE source='recall' AND cardinality(models) > 0"` is about 548; `... AND 'volkswagen/golf' = ANY(models)` (input to the A4b-fix box) (verified 2026-12-11: 548; volkswagen/golf = 9 chunks)
    - [x] (2026-12-11: api-green 172 MiB / 1.5 GiB) `docker stats --no-stream`: api well under 1536m after a few semantic queries
    - [x] `... -c "SELECT lang, count(*), max(last_seen) FROM app.search_misses GROUP BY 1"` has recent rows (copy 5-10 for the golden set); `SELECT * FROM app.ai_usage` is empty (verified 2026-12-11: en 8, ua 10 rows, latest 2026-12-11; `ai_usage` now has 2 days with real rows: 2026-12-10 8 requests, 2026-12-11 2, 0 tool calls, no errors, so the empty-table expectation is obsolete; no live tool question was run at that time; **2026-12-11 later: "Що відомо про номер AA1234BB?" in the drawer ran `lookup_plate` live ("Checking the plate - done" step, answer from the registry, chip AA1234BB)**; `ai_usage` 2026-12-11 then read 3 messages, 4 requests, 1 tool call, 3921 tokens, no errors (a tool question = 2 Gemini calls, as designed))
    - [x] `docker compose logs --since 24h api 2>&1 | grep -i -E "embed|onnx|semantic" | grep -i error | head` is empty (verified 2026-12-11: empty)
    - [x] Admin Vectors tab as a signed-in admin (A3c): "what does the AA prefix mean" summary shows the help cutoff 0.195, Misses list loads, focus visible (the agent browser was not signed in) (verified 2026-12-11: AA prefix en = match 0.1933 vs 0.195, "pizza recipe" = miss 0.2213, per-source past-cutoff marks right, Misses list loads)

## Home parking cameras (idea 2026-11-14, plan only, nothing built)

Admin-only `/admin/parking` page: on-demand snapshot from 2 home cameras (Reolink battery + solar via Home Hub, WireGuard from the ASUS router to the VPS, go2rtc on the VPS) with an AI free/taken overlay per drawn parking spot. Camera options by price, network path, code changes, security and verification: [docs/home-parking-cameras.md](docs/home-parking-cameras.md).

- [ ] Home parking cameras (admin-only) - see docs/home-parking-cameras.md
- [ ] ⏳ Owner: check the RT-BE50 supports WireGuard client (VPN Fusion) and pick the cameras (hub + 1x Argus PT Ultra or 2x Argus 4 Pro)

## Fun cards `/fun-cards` (plan 2026-12-11, built 2026-12-11)

Novelty UA driver licence / техпаспорт / ОСЦПВ cards with editable random text, photo upload, PNG / PDF / "scan" export and a drunk-mode tilt; always watermarked. Boundary rules, URLs, libraries and steps: [docs/fun-cards-plan.md](docs/fun-cards-plan.md).

- [x] ✅ Fun cards (`/fun-cards`, `/read/driver-docs`) built, steps 1-10 (2026-12-11); write-up `docs/plan-done.md` "Fun cards `/fun-cards`", conventions `features-reference.md` "Fun cards". Open: sync with a real sign-in, guide banner (`docs/fun-cards-plan.md` "Open items")

## Microservices + RabbitMQ + Kafka (idea 2026-11-18, plan only, nothing built)

Learning playground, not a need: one VPS and one API are enough today. Rule of thumb: "do this" tasks go to RabbitMQ (queue, ack, retry, DLQ), "this happened" events go to Kafka (log, replay, consumer groups). Everything opt-in behind flags, brokers in a compose profile `mq`, own schema + role per service, inline fallback when a broker is down. Ideas ranked, library notes, memory budget and verification: [docs/microservices-plan.md](docs/microservices-plan.md).

Order (2026-11-19): after the Twelve-Factor P2/P3 items and the Redis throttler (see "Build order"); do a subset, not everything. New services follow the Twelve-Factor items (exact tags, `stop_grace_period`, JSON logs, own `deploy-<svc>.sh`).

**Verdict 2026-11-23: skip every box below for now.** The BullMQ mail queue + Redis are enough (details, the BullMQ + RabbitMQ "priority chain" idea, the Kafka RAM check and the in-process alarm SSE design: `docs/microservices-plan.md` "Verdict 2026-11-23"). `services/alpr` is already a microservice. Alarm SSE (the "later: SSE" item) is built in-process with a `Subject` and `@Sse()`, not with Kafka. Boxes stay unchecked as an optional learning backlog.

- [x] Redis first = the throttler item; ✅ BullMQ mail queue built 2026-11-22 (section "BullMQ mail queue"); RabbitMQ `mail-service` next only if wanted
- [ ] Infra: `mq` compose profile (RabbitMQ 4.x + Kafka 4.x KRaft + dev UIs), version pins, env flags in `apps/api/src/env.ts`
- [ ] Contracts: `packages/shared/src/events.ts` (Zod message schemas, topic / queue names)
- [ ] `apps/mail-service` (RabbitMQ: durable queue, retry with delay, DLQ, idempotency)
- [ ] Optional (only if still wanted after RabbitMQ; highest RAM/ops cost): `apps/alarm-service` (Kafka `alarm.events`: recorder, SSE `/api/alarms/stream`, history-fold consumer groups)
- [ ] Deferred: `apps/watch-service` + `registry.changes` from ingest: "watch this plate / VIN / region" notifications (Kafka -> RabbitMQ -> Telegram / mail)
- [ ] Optional later: ALPR over RabbitMQ RPC, "Trending now" from a lookup stream, `apps/worker` + admin "Run job now" (worker also closes the Twelve-Factor "timers run per replica" gap, needed only at 2+ API replicas)
- [ ] Optional: gRPC `api` → `services/alpr` (`.proto`, `ALPR_TRANSPORT=http|grpc`, HTTP fallback), see docs/microservices-plan.md idea 7
- [ ] Optional: publish the generic plate normalizer as a public npm package (`packages/ua-plate`, provenance), idea 8
- [ ] Optional: custom SMTP relay instead of Resend (DNS SPF/DKIM/DMARC checklist in idea 1)

## Stack expansion (plan 2026-12-12, plan only, nothing built)

Learning playground on the latest versions: GraphQL (Apollo Server 6 + Pothos, Apollo Client 4), Angular 22 and Vue 3.5 admins, Strapi 5 CMS, Astro landing, Next.js 16 console, and (plan 2026-12-19) Spring Boot 4.2 / Java 25 (vehicle report PDF, htmx data console) and .NET 10 LTS (ML.NET valuation, Blazor partner portal) services, plus (plan 2026-12-19, all optional) Microsoft 365 integrations: Power Platform connector, Power BI, Copilot Studio, SharePoint Online, Dynamics 365 / Dataverse. All in this monorepo, each app built and deployed on its own (path-filtered CI), all optional behind flags. Versions, Plan B per lib, hosting limits, CI and the small steps inside each phase: [docs/stack-expansion-plan.md](docs/stack-expansion-plan.md).

- [ ] Phase U (gate): bump libs, TS 6.0, Nest 12 spike, pins doc, verify all current apps + deploy + 24 h
  - Done locally 2026-12-15: U0 small bumps, U1 TS 6.0.3 (pnpm catalog), U2 Nest 12.6.3 kept (one fix: `csp-parsers.ts` throws `BadRequestException`), U4 pins + dependabot. Build, type-check, lint, format:check, test, test:int, e2e (incl. a11y/reflow/dialog-focus) and the preview smoke pass; `lint:types` has the same 4 config-file parse errors as on TS 5.9. Also fixed: `pnpm dev` (tsx) failed to boot, `ThrottlerGuard` replaced by `AppThrottlerGuard` (see Version pins, Nest 12). Left: re-run the whole local gate once more from a clean state **including a `tsx` boot (`pnpm dev`) and click-through of admin tabs, chat and MCP**, CI green on `stage`, deploy, 24 h watch, then tick.
  - 2026-12-16 local verification: build, type-check, lint, lint:types, format:check, test (4232), test:int (67), e2e (182 passed; 1 offline service-worker flake that passes alone), e2e:a11y (137) all green; manual `pnpm dev` click-through OK. Two more fixes found: `AppThrottlerGuard` also overrides `throwThrottlingException` (under `tsx` the throttler's `ThrottlerException` is an `HttpException` of the second `@nestjs/common` copy, so a throttled request was a 500, not 429; `node dist` was always fine), and `eslint.config.types.mjs` is scoped to `apps/api/src` + `scripts/src` (vitest configs and `scripts/.data` are in no tsconfig). Open: `MaxListenersExceededWarning` (11 `close` listeners on one `ServerResponse`) in `pnpm dev`, source unknown (`NODE_OPTIONS=--trace-warnings`), cosmetic. Remaining: merge to `main` (the deploy), then 24 h with no new Sentry issues.
  - Sentry check 2026-12-18 (screens from the owner): **CARSUA-2A** = 45 events / 43 users in 30 d, all `environment: production`, Safari (Mobile + macOS 26.5), `blocked=inline`, `script-src-elem`, **empty sample and empty source-file**, document `carsua.app/`: an anonymous inline script (edge-injected snippet or extension), nothing to act on → `isAnonymousInlineScript` in `csp/helpers.ts` drops it (test added; uncommitted). **CARSUA-39** (2 events, 12-15 Dec, none since) = `canceling statement due to statement timeout` in `AuctionsStatsService.soldLots` (the big `unionLots` UNION ALL + `catalog_alias` join behind `GET /api/auctions/prices`, cold `soldCache`): a real slow query, **open backlog item** (EXPLAIN it on prod data, then a covering index / materialized view / longer cache or warm-up; `postgres-best-practices` skill). CARSUA-38 (AudioContext closed on /race) still an unfixed client bug. NHTSA 502s (3B/33/3A/32): last seen 1-2 d ago, expected to stop after 4d3b22e3. CARSUA-22 (`terminating connection due to administrator command`, 7 d ago, Postgres restart) and the dev-only ones (4, 3C, 3D, 3E, 36 chrome-extension devtools) need no fix. Owner re-checked the feed filtered by `environment:production` (2026-12-18, 9 issues: 3B/33/32 NHTSA, 2A CSP 23 events still until the filter deploys, 22, 39, 38, 36, 3): nothing new, no dev-machine issues, so Phase U can be ticked once the 24 h watch after the next deploy is also quiet. Open follow-ups: CARSUA-39 (slow query) and CARSUA-38 (`/race` AudioContext).
  - 2026-12-16 21:20 deployed (PR #369, Deploy #75 green; later deploys #77/#78 green, #76 failed and was superseded). Sentry check 2026-12-17: the new issues (CARSUA-3C csp x.test, 3D ThrottlerException, 4 EADDRINUSE) were all `environment: development` from the owner's machine, so the API now reports to Sentry only when `NODE_ENV=production` (`telemetryEnabled` in `env.ts`, tested in `throttle.test.ts`; uncommitted at the time of writing). CARSUA-3E (`POST /api/contact`) was `environment: development` from `localhost:3000` (owner confirmed 2026-12-17, nothing to fix). Left: confirm the Sentry feed filtered by `environment:production` is clean, NHTSA 502 issues are the known upstream outage. Tick Phase U after the 24 h watch (about 2026-12-17 21:45) shows nothing new in production.
- [ ] NHTSA bulk data into Postgres (offline tables): recalls (`RCL.txt`), complaints (`FLAT_CMPL.zip`), investigations (`FLAT_INV.zip`) from `static.nhtsa.gov/odi/ffdd/`, replacing the live `api.nhtsa.gov` calls for those blocks (the API was 502/504 for minutes on 2026-12-16 and nothing is cached across restarts). Weekly sync. NCAP safety ratings have no bulk file we know of: keep the API, add a persistent (Postgres) cache. Not started; see the prompt in the owner chat of 2026-12-16.
- [x] Phase 0 (2026-12-17): prep. pnpm catalog (react, react-dom, zod, graphql, @apollo/client, vite; web/api/shared/scripts use `catalog:`), `!apps/cms` workspace exclude, root `dev` limited to web+api+packages plus `dev:ng|vue|cms|landing|console`, root ESLint ignores the new app folders, `ServiceTokenGuard` (`x-service-token` = `CONSOLE_SERVICE_TOKEN`, constant-time, 401 when unset) + `GET /api/admin/check?email=` (not public, not in OpenAPI/MCP), `.github/workflows/apps.yml` skeleton (paths-filter v4.0.3 pinned by SHA, jobs skipped until the folders exist). Left: add the `CONSOLE_SERVICE_TOKEN` repo secret (added 2026-12-18, Repository secret; Vercel gets the same value in Phase 6); the `deploy.yml` extra paths list comes with Phases 2-3; an int test for `/api/admin/check` against real Postgres. Local gate 2026-12-17: build, type-check, lint (0 errors), test 4240, test:int 70, e2e 183 passed / 21 skipped all green; e2e:a11y not re-run (no web change).
- [x] Phase 1 (2026-12-17, deployed): GraphQL in `apps/api` + `packages/graphql`
  - Built 2026-12-17 (steps 1-4): `@apollo/server` 6.0.0, `@pothos/core` 4.18.1, `graphql` (catalog); `src/graphql/` (`GraphqlService` on `GRAPHQL_ENABLED`, own Fastify handler, `Make` + `makes`), unit + int tests. Built 2026-12-17 (steps 5-9): `Model`/`Recall`/`PlateLookup`/`RegionStats` + `make(id)`, request-scoped DataLoaders, own depth/alias/cost rules (`limits.ts`; armor needs graphql 16), landing page + stack traces off, route throttle, strict Caddy CSP on `/api/graphql`, `admin` scope (`ingestRuns`, `dataStatus`, `queueStats`), `packages/graphql/schema.graphql` + snapshot test. `refreshDerived` is built with Phase 2 step 7 (decided 2026-12-17: manual admin button, job_requests table + VPS cron claimer, design in docs/stack-expansion-plan.md), codegen.ts (Phase 2, when documents exist), step 10 deployed. Prod checks 2026-12-17: `POST https://carsua.app/api/graphql` returns the makes (200); `{ makes { models { recalls { code } } } }` answers 400 "Query is too expensive: cost 1111, the limit is 1000"; `queueStats` without auth answers `FORBIDDEN` (`data.queueStats` null); the strict `default-src 'none'` CSP is on the response. Note: the api's own fallback CSP (`main.ts`: `base-uri 'self'; object-src 'none'; frame-ancestors 'self'`) is sent as a second header; browsers enforce both, so the strict one still wins, harmless.
- [ ] Phase 2: Angular admin `apps/admin-ng` (Apollo Angular), served by Caddy
  - Built 2026-12-18 (steps 1-2): `apps/admin-ng` scaffolded with Angular CLI 22.3.2 (zoneless, no SSR, CSS, prefix `adm`), exact pins (`@angular/*` 22.3.3, because 22.3.4 was inside the 24 h `minimumReleaseAge`; bump later), TS from the catalog, base href `/admin-ng/`, `proxy.conf.json` `/api` → :3000, `pnpm dev:ng`. `@parcel/watcher` and `lmdb` set to `false` in `allowBuilds`. `vitest` moved to the pnpm catalog (`^5.1.2`) for all packages. The Angular CLI's `apps/admin-ng/CLAUDE.md` was merged into `.claude/rules/admin-ng-angular.md` (path-scoped, loads like the other rules) and removed. `pnpm --filter @carplates/admin-ng build` is green. Built 2026-12-18 (step 3): auth shell. `core/auth.ts` (`@Service`, `httpResource` on `/api/auth/me`, shared `sessionResponseSchema`), `layout/shell.ts` (loading / error / "Sign in on carsua.app" for non-admins / sidebar + header for admins), lazy placeholder routes `data-status` and `ingest-runs`, URLs in `core/urls.ts`, 3 shell tests. `@carplates/shared` + `zod` added as deps, `sideEffects: false` on shared, initial budget raised to 800 kB (bundle ~718 kB: Angular + zod). Next: step 4 `apollo-angular` 14.2.0 (peers `@apollo/client` ^4.2.3, fits catalog 4.3.11; check `minimumReleaseAge`), then steps 5-11.
  - Built 2026-12-18 (steps 4-10, committed on `stage`, not on `main` and not deployed yet): step 4-6 `apollo-angular` 14.2.0 + `provideApollo` (`core/apollo.ts`, credentials on), codegen (`pnpm --filter @carplates/admin-ng codegen`, `@graphql-codegen/cli` 8.0.0 + typescript-operations + typed-document-node, output `src/app/graphql/generated.ts` is committed and CI checks it is fresh), pages Data status, Ingest runs (list + `:id` detail via input binding; the detail reads the cached newest-200 list, the API has no single-run query). Step 7 `refreshDerived(job: JobName!)` + `jobRequests` (admin scope; enum `DERIVED_REFRESH` maps to job `derived-refresh`; `ON CONFLICT DO NOTHING` + partial unique index, second click = `ALREADY_QUEUED`), migration 0120 `registry.job_requests`, `REQUESTABLE_JOBS` in shared (allowlist, repeated in `run-queued-job.sh`), job `derived-refresh` (`tsx src/refresh-derived.ts`, timeout 120 min is a guess: tighten after the first real run), `infra/vps/run-queued-job.sh` (does NOT source `lib.sh`: that holds the deploy lock) + cron line `* * * * * flock -n …`; UI page `refresh` (optimistic row, toast, 5 s poll). Step 8 Tailwind v4 (`@tailwindcss/postcss`, tokens copied from web `global.css`, dark via `prefers-color-scheme`) + Signal Forms filter bar on Ingest runs (job asked of the server, UTC date range client-side). Step 9 specs (15) + `angular-eslint` 22.8.0 (`pnpm --filter @carplates/admin-ng lint`, own config because the root ESLint ignores the app) + codegen check in `apps.yml`. Step 10 admin ships with the web component: `deploy-web.yml` builds it, `infra/vps/deploy-admin-ng.sh`, Caddy `handle_path /admin-ng/*` + bind mount `../admin-ng`, `optimization.styles.inlineCritical: false` (the inline script would break the CSP), `detect-changes.sh` + `deploy.yml` paths, `setup-node-pnpm` accepts several space-separated filters. Initial bundle 901 kB (201 kB transferred), warn budget 950 kB.
  - [x] Local verification of steps 4-10 (2026-12-18): admin pages, Run refresh round trip, worker script against the dev DB, production build under the real Caddyfile (redirect, deep links, cache headers, CSP), axe + keyboard, all gates. Four bugs found and fixed (Caddy cache headers matcher order, zod `jitless` under the CSP, worker `psql -q`, toast button name); details in docs/stack-expansion-plan.md "Verified locally 2026-12-18".
  - [ ] **Prod check 2026-12-18 (owner, deploy #82 green, 19m 15s):** ✅ `/admin-ng/` loads (logo, overview, sidebar, "Classic admin" link and the new link in `/admin`); ✅ Data status and Ingest runs fill (seed-if-empty #845/#846 are the deploy's own runs); ✅ anonymous: sign-in link in the browser and `ingestRuns` / `refreshDerived` answer `FORBIDDEN` (curl), public `makes` fine; ✅ API playground: "Connected, 28 types", `{ makes { name } }` returns data, workers load from `/admin-ng/graphiql/`. The only console error is **Cloudflare's injected inline `__CF$cv$params` script blocked by the CSP** (also on `/`, `/cars/sks`, `/KA8072HH`; not an admin-ng issue). Caddy's `health_checker.active "HTTP request failed"` every 2 s is the stopped blue/green colour. **Still open from the list below:** Run refresh round trip (Requests table still empty), `crontab -l`, Sentry CSP reports, `timeoutMin`, PWA link check.
  - [ ] After deploy (Phase 2): the deploy run is green (api first: migration 0120 + Caddy recreated for the new mount, then ingest, then web); `https://carsua.app/admin-ng/` loads; signed in as admin the Data status and Ingest runs tables fill; a non-admin or anonymous visitor sees the sign-in link and the API answers FORBIDDEN; click "Run refresh" once: a row goes queued then running within a minute (`tail /opt/carsua/backups/ingest.log`, `SELECT * FROM registry.job_requests`), then done, and `registry.job_runs` has the `derived-refresh` row; note its real duration and tighten `timeoutMin`; crontab shows the new line (`crontab -l`); open "API playground" in the admin: GraphiQL loads with the schema docs (prod introspection is off, so the schema comes from the bundle), `{ makes { name } }` and `{ ingestRuns { job status } }` return data, the console has no CSP violation (workers load from `/admin-ng/graphiql/`); check Sentry for CSP reports from `/admin-ng/`.
  - Includes the manual "Run refresh" button and its backend (step 7): `derived-refresh` job in `jobs.ts`, `registry.job_requests` migration, admin-only `refreshDerived` mutation, `infra/vps/run-queued-job.sh` + a per-minute cron line with `flock`. Never spawn jobs from the API.
  - [x] Step 11 (2026-12-18, built locally, not deployed): admin-only GraphiQL playground, **vendored** (decided 2026-12-18, not the CDN import map). `apps/admin-ng/graphiql/` (`main.tsx`, `index.html`, `build.mjs`, three Monaco worker entries) is bundled by esbuild 0.28.2 into git-ignored `apps/admin-ng/public/graphiql/` (same-origin classic scripts and workers; `pnpm build` / `dev` / `watch` of the admin run `build:graphiql` first, so apps.yml and deploy-web.yml needed no change). New exact pins: `graphiql` 6.1.1, `@graphiql/toolkit` 1.1.0, `monaco-editor` 0.57.0 + `monaco-graphql` 2.0.1 (workers), `react`/`react-dom` from the catalog, `@types/react(-dom)`, `esbuild`; a workspace override `monaco-editor: 0.57.0` keeps one Monaco copy (monaco-graphql 2.0.1 peers <0.58, `@graphiql/react` would otherwise auto-install 0.58.0). One `graphql` 17.1.0 in the tree. No `@graphiql/plugin-explorer` (built in). Sidebar link "API playground" -> route `playground` (an iframe of `graphiql/index.html`, behind the shell's admin check); the page repeats the admin check (`/api/auth/me`) so a direct URL shows the sign-in link to a non-admin. `schema` = `buildSchema` of the committed `packages/graphql/schema.graphql`, embedded at build time (prod introspection stays off); fetcher `/api/graphql` with `credentials: 'include'` through a custom `fetch` (toolkit 1.1 has no `credentials` option, incremental delivery off). **No CSP or Caddy change** (same-origin workers satisfy `script-src 'self'`). Initial bundle 903.55 kB (was 903.41; GraphiQL is separate, `graphiql/main.js` 6.2 MB min, admin-only). Details: docs/stack-expansion-plan.md step 11.
  - [x] Local verification of step 11 (2026-12-18): dev (`ng serve` + dev API) and the production build under the real Caddyfile in `caddy:2.11.9`: admin ran `{ makes { name } }` and `{ ingestRuns { job status } }` (the latter in both), `securitypolicyviolation` empty, workers/fonts/styles loaded from `self` (+ `data:` fonts), console only Chrome's "form field needs id or name" hint for Monaco's hidden IME textarea; anonymous in an isolated context: sign-in link on `/admin-ng/playground` and on the direct GraphiQL URL, API `FORBIDDEN` on `ingestRuns` with public queries fine; cache headers: hashed Angular js immutable, everything under `graphiql/` `no-cache`; keyboard order OK; axe wcag2a/2aa/21aa/22aa = 0 violations on the host page and the GraphiQL page, light and dark (best-practice adds two GraphiQL landmark-nesting findings: its own banner/contentinfo inside `<main>`). Gates: format, lint, admin lint, admin specs (17), unit 4318, int 79, schema check, type-check, frozen lockfile, `pnpm build`, admin build.
  - [x] Admin cross-links and branding (2026-12-18, local, not deployed): the classic React admin (`/admin`) shows a link to `/admin-ng/` (plain `<a>`, key `admin.ngLink` en/ru/ua); the Angular admin has the Cars UA logo (`public/brand-icon.png`, a copy of the web one), a new default `overview` page describing each tool, and sidebar links "Classic admin" and "Back to carsua.app" (`core/urls.ts`; in dev they point at `localhost:5173`). **Fix found on the way:** the web service worker's `navigateFallbackDenylist` lacked `/admin-ng`, so a browser with the PWA installed would have shown the site SPA instead of the admin; added. Dev proxy `/admin-ng` -> :4200 in `apps/web/vite.config.ts`. To check after deploy: from `/admin` click the link with the PWA installed (hard reload once if it still lands on the SPA).
- [ ] Phase 3: Strapi `apps/cms` on the VPS
  - Built 2026-12-18 (step 2, DB part, local only): `infra/postgres/init-strapi.sh` (idempotent: role `strapi` NOSUPERUSER, 20 connections, DB `strapi`, `REVOKE CONNECT` on the app DB from PUBLIC; password from `STRAPI_DB_PASSWORD`), mounted as an initdb hook in `infra/docker-compose.yml` for fresh volumes, and `pnpm cms:db` applies it to an existing volume (the prod volume is existing, so `deploy-cms.sh` will pipe it in the same way). Verified on the dev DB (24.7M real rows, untouched): run twice OK, `strapi` can create tables in `strapi`, is refused (`no CONNECT privilege`) on `carplates`, `registry.registrations` still readable by the owner. Strapi pin: `create-strapi` 5.67.0 (published 2026-12-16, past `minimumReleaseAge`; the doc said 5.66.0, 5.67 is the latest, Node `>=22 <=26` fits).
  - **Small steps (re-split 2026-12-19, one per session or commit; tick each before the next):**
    - [x] 3.1 Scaffold `apps/cms` (create-strapi 5.67.0, run by the agent on the owner's explicit request), exact pins in `package.json`, own `package-lock.json`, `npm run build` passes (the CI `apps.yml` cms job runs `npm ci` + `npm run build`, unchanged). Note: `apps/cms/.env.example` is denied to the agent by the auto-mode rules, so env names live in the compose files and `docs/deploy.md`.
    - [x] 3.2 Local compose service `cms` (profile `cms`): `apps/cms/Dockerfile` + `.dockerignore`, `pnpm cms:up` / `cms:down`; booted healthy against the dev DB `strapi` (`/_health` 204); the app DB row count was unchanged (24.7M).
    - [x] 3.3 Content types `article`, `data-story`, `landing-block`, `faq` + components `shared.seo`, `blocks.rich-text`, `blocks.stat`; routers are find/findOne only; `src/bootstrap/{locales,permissions}.ts` + `src/index.ts`. Booted 2026-12-19 with `STRAPI_PLUGIN_I18N_INIT_LOCALE_CODE=uk` in the cms compose env: locales uk/ru/en present (en pre-existed from the 3.2 boot, uk + ru created), default `uk`, public role granted find/findOne on the 4 types only (plus Strapi's own `auth.*`, untouched), 4 tables created, no errors in the log, `/_health` 204, app DB row count unchanged (24.7M), `pnpm format` + `tsc` clean.
    - [x] 3.4 Vitest 5 in `apps/cms` (exact pin; exclude `*.test.ts` from `tsconfig.json`): tests for `locales.ts` / `permissions.ts` (fake stores) and a schema test (every type has draftAndPublish + i18n, routers only find/findOne). Add an `npm test` step to the apps.yml cms job. Done 2026-12-19: `vitest` 5.1.2 (same as the root catalog) in `apps/cms` devDependencies, `npm test` = `vitest run`, no config file; `tsconfig.json` already excluded `**/*.test.*`; 38 tests in `src/bootstrap/{locales,permissions}.test.ts` (fake stores) and `src/api/schema.test.ts` (mocks `@strapi/strapi` because the real router factory needs a booted `strapi` global; asserts each router is passed `only: [find, findOne]`); `npm test` step added to the apps.yml cms job before the build.
    - [x] 3.5 Local API check without an admin user. Done 2026-12-19: `apps/cms/scripts/api-check.mjs` (`npm run check:api` in apps/cms; kept, not in the Docker image or the tsc output) compiles the app, boots Strapi in-process on :1338 without the admin panel against DB `strapi` (refuses any other DB), creates + publishes entries of all 4 types in uk/ru/en through the document service, and checks as an anonymous visitor: find / findOne return only published content, `locale=uk|ru|en`, drafts and unpublished edits hidden, POST/PUT/PATCH/DELETE refused (403/404/405) and change nothing, then deletes only its own entries (marker `__api-check__`; row counts compared; DB `strapi` content tables stay empty). **Two holes found and fixed:** (1) Strapi 5 serves drafts to anyone who may `find` on `?status=draft`: new global policy `global::published-only` (`src/policies`, logic in `src/utils/published-only.ts`) on every find/findOne route returns 403 unless `status` is `published`, content API tokens (builds, previews) are exempt; (2) users-permissions ships `allow_register: true` (`POST /api/auth/local/register` was open): `src/bootstrap/registration.ts` turns it off on every boot. 50 Vitest tests (was 38). The role `strapi` has CONNECTION LIMIT 20 and a running `cms` container holds ~12, so the script uses a pool of 1-4.
    - [x] 3.6 Upload provider (R2 via the S3 provider, flagged off locally, local provider in dev) + the build API token note in `docs/deploy.md`. Done 2026-12-19: `@strapi/provider-upload-aws-s3` 5.67.0 (exact pin, same as every `@strapi/*`; vendor check: no upload-provider skill in `strapi/skills`, docs via the Cloudflare docs MCP), `apps/cms/src/utils/upload-config.ts` (pure: `UPLOAD_PROVIDER` = `local` default | `aws-s3`; R2 settings from `CMS_R2_*`; boot fails naming missing names, https URLs only; `ACL` key present but undefined because R2 has no ACLs and the provider defaults to `public-read` when the key is absent; `requestChecksumCalculation` / `responseChecksumValidation` `WHEN_REQUIRED`; `baseUrl` = the public media domain) used by `config/plugins.ts` and `config/middlewares.ts` (CSP `img-src` / `media-src` + the R2 origin only). 67 Vitest tests (was 50), tsc clean, `npm run check:api` passes with the default provider and with `UPLOAD_PROVIDER=aws-s3` + fake values (boots, no network). Env names + the build API token note: `docs/deploy.md` "Strapi CMS media on R2". No compose / workflow change (step 3.8). Not tested against a real bucket (needs the owner's R2 bucket + token).
    - [ ] 3.7 Publish webhooks (Pages deploy hook, Next `revalidateTag`), stubbed behind flags.
    - [ ] 3.8 **(built and verified locally 2026-12-19, NOT deployed; tick after the deploy + owner step 8)** Prod: `docker-compose.prod.yml` `cms`, `infra/vps/deploy-cms.sh`, `deploy-cms.yml`, `deploy.yml` paths + `cms` component, Caddy vhost + csp/caddyfile-headers test, `docs/deploy.md`, Version pins (deploy-change skill; list the owner secrets with Repository/Environment scope first). **Also in 3.8 (found 2026-12-19): back up DB `strapi`** - `infra/vps/backup.sh` dumps only `$POSTGRES_DB` (the app DB, `-t 'app.*'` + a registry dump), so all CMS content would be unbacked-up; add a `strapi` dump (role `strapi`, same `encrypt` + R2 upload + retention), a restore line in `docs/deploy.md` "Restore from R2", and a `backup.sh` test if one exists. **Built 2026-12-19:** compose `cms` (read_only, tmpfs `/tmp` + `/app/.tmp` + `/app/public/uploads`, `UPLOAD_PROVIDER=aws-s3`, `DATABASE_POOL_MAX=4`, `IS_PROXIED`, `mem_limit` 768m, secrets from `env/cms.env`), `apps/cms/config/server.ts` (`proxy.koa` from `IS_PROXIED`, `url` from `PUBLIC_URL`: without it the admin session cookies lose `Secure` behind Caddy), `infra/vps/deploy-cms.sh` (pipes `init-strapi.sh` with the password on stdin, then `CMS_TAG` + pull + up + `wait_healthy cms 90` + `prune_images`), `lib.sh` (`CMS_TAG` seed, `wait_healthy SERVICE [POLLS]`), `infra/ci/sync-cms-env.sh` (validates + maps `STRAPI_*` to the container names), `deploy-cms.yml` (`environment: production`), `deploy.yml` (`apps/cms/**` path, `cms` choice, `build-cms` in phase 1, **`deploy-cms` last** so a CMS failure blocks nothing), `detect-changes.sh`, Caddyfile (shared `origin_tls` snippet for all three vhosts + `cms.carsua.app`), `backup.sh nightly` (DB `strapi`, own `strapi/` prefix, 14 d, skipped until the DB exists), `security-images.yml` + `verify-release.yml` matrices (`carsua-cms`), 20 new tests (`apps/api/src/csp/cms-deploy.test.ts` + CMS vhost block in `caddyfile-headers.test.ts`), `docs/deploy.md` "Deploying the CMS" + Restore E. Verified locally: Caddyfile with `caddy validate` (pinned image, `tls internal` stand-in for the certs), the image run with the prod flags (read-only root, tmpfs, R2 provider with fake values, pool 4): healthy in ~9 s, `/api/articles` 200, `?status=draft` 403, `/app/public/uploads` empty, 6 DB connections; `sync-cms-env.sh` validation (8 cases); the `strapi` dump + `init-strapi.sh` + the documented `pg_restore --role=strapi` on a scratch Postgres (52 tables, owner `strapi`, role cannot connect to the app DB). **Not tested:** a real R2 upload, the real Caddy + Cloudflare path, the VPS script run (first deploy).
    - [ ] 3.8b CMS hardening **before the first merge/deploy of 3.8** (research 2026-12-19: Strapi 5.67.0 is past every 2026 advisory; these are the gaps found; no staging, so the first deploy is the first exposure). Small steps, tick each; verify the code ones locally (`pnpm cms:up`, `npm test` + `npm run check:api` in `apps/cms`, `caddyfile-headers.test.ts`):
      - [x] (owner, Cloudflare; **done 2026-12-19 in the dashboard, not testable until the host answers: verify after the deploy**) **Widen Access to the whole host**: the one Access app `CMS admin` now has destination `cms.carsua.app` (path empty, policy `owner`, login method Google, instant authentication on, session 24 h) plus **public path overrides** `/api/*` and `/_health` (Access's own feature since 2026-12-09; no separate Bypass app needed; a pattern has no implicit wildcard, so `/api` itself and `/_health/` stay gated). Today only `/admin*` is gated, but Strapi's admin API also answers at `/content-manager/*`, `/upload/*`, `/content-type-builder/*`, `/i18n/*`, `/users-permissions/*`, `/review-workflows/*` (admin-JWT only; the 2026 CVEs were in these plugin routes). Use Google as the identity provider with MFA (or one-time PIN) and a short session; Strapi CE has no 2FA/SSO. Do this before the container goes live (the first visitor of an empty Strapi creates the super admin).
      - [ ] (owner, Cloudflare) Transform rule on `media.carsua.app`: `X-Content-Type-Options: nosniff` + a restrictive CSP (PDF / docx / text uploads are allowed). Check that the main site's cookies are host-only (not `Domain=.carsua.app`).
      - [x] **Dependency monitoring for `apps/cms`** (done 2026-12-19; own npm lockfile, not seen by pnpm tooling): Dependabot `npm` entry for `/apps/cms` (group `@strapi/*`, same cooldown as the root entry, React / TS / vitest majors ignored), `-L apps/cms/package-lock.json` in the osv-scanner step of `security.yml` (`osv-gate.mjs` is lockfile-agnostic, unchanged), and an audit step in the `apps.yml` cms job. **A bare `npm audit --audit-level=high` is red today** (2 transitive Highs in Strapi 5.67.0, the latest: react-router 6.x `GHSA-x8j4-g9rr-8j87`, zod 3.25 in koa-body / koa-session `GHSA-mrhx-c7xc-m3w5`; both need a major bump inside Strapi's pins), so the step runs `npm audit --json` through `infra/ci/npm-audit-gate.mjs`, which blocks every other High / Critical and reads the accepted ids from `apps/cms/osv-scanner.toml` (osv-scanner reads the same file; each entry has `ignoreUntil = 2027-02-28`, then the gate fails until someone re-checks). Not run locally: osv-scanner itself (not installed); check the first `security.yml` run that its OSV findings are covered by the two ids (OSV lists the same GHSA ids), else add the extra id to the toml.
      - [x] (done 2026-12-19: `src/utils/hardening-config.ts` `buildCorsMiddleware`, origin `https://carsua.app` (+ the Vite / Angular dev ports outside prod), `credentials: false`, GET / HEAD / OPTIONS only; verified on the rebuilt dev container: allowed origin echoed, foreign origin gets no CORS header, no `X-Powered-By`) `config/middlewares.ts`: `strapi::cors` with an explicit `origin` list (Strapi's default is `*` with credentials; browser consumers are only `https://carsua.app` and the Vue admin host, Astro / Next call server-side); drop `strapi::poweredBy` instead of stripping the header in Caddy.
      - [x] (done 2026-12-19: `hardening-config.ts` `SERVER_TRANSFER` / `ADMIN_SESSIONS` / `buildAdminFlags` / `UPLOAD_SIZE_LIMIT_BYTES`, read back from the booted app: remote `false`, access token 15 min, idle session 2 h, max session 12 h, idle refresh 2 d, max refresh 7 d, flags all `false`; upload limit **25 MB** on both `strapi::body` `formidable.maxFileSize` (413 before the tmpfs, checked: 30 MB gets 413) and the upload plugin `sizeLimit`; compose `/tmp` tmpfs now `size=64m`; 12 tests in `hardening-config.test.ts`) `config/server.ts`: `transfer.remote.enabled: false` (key confirmed in `@strapi/admin` data-transfer middleware; transfer is currently on because a token salt is set). `config/admin.ts`: explicit `auth.sessions` lifespans (access token default is 30 min; set idle / max refresh for a single owner) and `flags` nps / promoteEE / docLinks `false` in prod. Upload: explicit `sizeLimit` well under Caddy's 100 MB (`/tmp` is a tmpfs inside the 768 MB `mem_limit`, so a 100 MB upload + thumbnails can OOM-kill the container). Unit-test the new config like `upload-config.test.ts`.
      - [x] (done 2026-12-19: comment fixed; the cms vhost sets COOP `same-origin`, CORP `same-site`, `Origin-Agent-Cluster ?1` for the whole host (the admin opens no popups; `X-Permitted-Cross-Domain-Policies` is already sent by Strapi); the redundant `-X-Powered-By` is gone; `caddyfile-headers.test.ts` has a CMS test and the site COOP test is scoped to the site vhosts) Caddy vhost: the comment says Strapi sets COOP and Origin-Agent-Cluster, but the installed `strapi::security` default turns COOP / CORP / COEP / Origin-Agent-Cluster **off**; fix the comment and the `caddyfile-headers.test.ts` expectation, add the ones you want (e.g. COOP `same-origin`, CORP `same-site` on `/admin`) next to Permissions-Policy.
      - [x] Checked 2026-12-19, nothing fixable, both entries stay (expiry 2027-02-28): retire the two accepted advisories in `apps/cms/osv-scanner.toml` (follow-up of the dependency-monitoring box, not a merge blocker; expiry 2027-02-28). Facts checked 2026-12-19: Strapi 5.67.0 is the latest; `@strapi/admin` peers `react-router-dom ^6.30.3`, so the react-router fix (7.18.3+) is a Strapi major; `koa-session` 7.0.2 (latest) still depends on `zod ^3.24.1`, `koa-body` 8.0.1 (latest, Strapi pins 6.0.1 exactly) depends on `zod ^4.5.4`. Try an npm `overrides` for `koa-body` 8 (and see whether `koa-session` can follow), run `npm test`, `npm run check:api`, `npm run build`, then `pnpm cms:up` and exercise the admin (login, upload through `strapi::body`, session cookie) before keeping it; drop an id from the toml only when `npm audit` really stops reporting it. If nothing can be fixed, leave the entries and re-check on the next Strapi release (the Dependabot `@strapi/*` group PR is the trigger). **Result (2026-12-19, no code change):** `npm view @strapi/strapi dist-tags` -> `latest` is still 5.67.0 (no newer release to upgrade to). react-router: `@strapi/admin@5.67.0` peers `react-router-dom ^6.30.3`, the fix is 7.18.3+ (a Strapi major), not overridden. zod: the `koa-body` 8 override alone would not clear the id, because `koa-session` 7.0.2 (latest, pinned by `@strapi/core`, needed for admin sessions) keeps its own `zod 3.25.76` and `npm audit` reports the id as long as one copy is left; `koa-session` builds its option schemas with zod 3's `z.function().args().returns()`, which zod 4.6.7 (the copy already installed) does not have (checked: `z.function()` has only `implement` / `input` / `output`), so forcing zod 4 onto it would throw on load. Left alone, so the `koa-body` formidable options (`maxFileSize`, `onFileBegin`) were not put at risk. `npm audit` + `infra/ci/npm-audit-gate.mjs`: 0 blocking, 2 accepted. **Next trigger:** a Strapi release newer than 5.67.0 (the Dependabot `@strapi/*` group PR) that moves `react-router-dom` to 7 and `koa-session` / `koa-body` to zod 4, or a `koa-session` release on zod 4; re-check before 2027-02-28.
    - [x] 3.3b Strapi admin branding (2026-12-19): `apps/cms/src/admin/app.tsx` (was `app.example.tsx`) sets the main app's logo (`logo.png` auth, `brand-icon.png` menu, copies in `src/admin/extensions/`), brand blue for light and dark (`primary*` / `buttonPrimary*` tokens, hex: the design system takes JS strings, no sRGB fallback slot), title / subtitle translations in en / uk / ru (admin locales `uk`, `ru` enabled), tutorials + release promos off; `apps/cms/favicon.png` = brand icon (served at `/favicon.ico`). Checked in the rebuilt image: login page shows logo, "Cars UA CMS", blue button. Known limits: the tab title stays `Strapi Admin` / `<page> | Strapi` (hard-coded in the admin bundle), and the first-admin form's "Credentials are only used to authenticate in Strapi" text is Strapi's own.
    - [ ] 3.10 Cross-link the two admins by direct URL, same tab (like `/admin-ng/`), **after 3.8 is live** (the target host does not exist before): (a) `apps/web` `/admin` page: a plain anchor next to the Angular one to `https://cms.carsua.app/admin` (URL in `apps/web/src/lib/api.ts`, label in en / ua / ru packs, admin-only page so no SEO / CSP change); (b) Strapi side: `app.addMenuLink` in `src/admin/app.tsx` to `https://carsua.app/admin` (the menu item type has `to`, `target`, `icon`, `intlLabel`, `permissions`; **first test that an absolute `to` leaves the SPA, else render it through a small `Component` that does `window.location.assign`**; needs an admin login to check, so do it with the owner's account); (c) optional: `apps/admin-ng` header link to the CMS the same way. Cloudflare Access on `cms.carsua.app/admin*` means the first click asks for the Access login, expected.
    - [ ] 3.9 Strapi's own MCP server, dev only (`mcp.enabled` behind a flag, token via `claude mcp add --scope local`), then `docs-after-feature` (PLAN.md + `docs/plan-done.md`).
  - [x] ~~Step 1 blocked (2026-12-18)~~ resolved 2026-12-19, kept for history: the permission check denied `npx create-strapi@5.67.0 apps/cms --no-run --skip-cloud --no-example --no-git-init --use-npm --typescript --dbclient=postgres ...` (a remote package runs an install script). Owner: run it yourself in a terminal (command in docs/stack-expansion-plan.md Phase 3 step 1) or allow the command, then steps 3-8 continue. Also left from step 2: the local compose service `cms` (needs the scaffold).
  - [ ] After deploy (Phase 3, owner): **progress 2026-12-19: owner checklist steps 1-7 done (all of it except step 8)** (bucket `carsua-cms-media`, custom domain `media.carsua.app` active with min TLS 1.2, bucket-scoped token, all `CMS_R2_*` and `STRAPI_*` Environment secrets/variables set, proxied `cms` A record, origin certificate already covers `*.carsua.app`); Access app `CMS admin` on `cms.carsua.app/admin*` created (Zero Trust Free, policy `owner`); **left: step 8 (after 3.8: create the super admin behind Access, the `builds` token, one test upload) and a check that `/admin` shows the Access login first**. Original list: Cloudflare R2 bucket + S3 API key (Object Read & Write, scoped to that bucket) + a public media URL (custom domain, e.g. `media.carsua.app`); DNS `cms.carsua.app` (proxied) + a Cloudflare Access app on `cms.carsua.app/admin*` (email allowlist); GitHub **Environment `production` secrets** (step-by-step: `docs/deploy.md` "Owner checklist for the CMS"): `STRAPI_DB_PASSWORD`, `STRAPI_APP_KEYS`, `STRAPI_API_TOKEN_SALT`, `STRAPI_ADMIN_JWT_SECRET`, `STRAPI_TRANSFER_TOKEN_SALT`, `STRAPI_JWT_SECRET`, `STRAPI_ENCRYPTION_KEY`, `CMS_R2_ACCESS_KEY_ID`, `CMS_R2_SECRET_ACCESS_KEY` (renamed 2026-12-19: `R2_*` belong to the backups; the endpoint reuses the existing `R2_ENDPOINT` secret), plus the **Environment variables** `CMS_R2_BUCKET`, `CMS_R2_PUBLIC_URL`; the build API token is created in the admin after the first deploy (`docs/deploy.md` "Strapi CMS media on R2"). Scope: the `deploy-cms.yml` job will declare `environment: production`, so these are **Environment** secrets/variables like `SHARES_R2_*` (the `STRAPI_*` list above is **Environment** too; exact list is settled when the deploy workflow is written); VPS: first `deploy-cms.sh` run applies the DB script. **Deploy runbook (3.8, written 2026-12-19, `docs/deploy.md` "Deploying the CMS"; the section also has "Before you merge"):** (0) the merge edits `deploy.yml`, so it redeploys **all** components (long run); (1) merge to `main` (deploys api, then cms last; the Caddyfile with the vhost goes live with the api deploy); (2) the **first** `deploy-cms` fails at `docker compose pull` because GHCR creates `carsua-cms` private: set the package **Public**, then Actions → Deploy → Run workflow `components = cms`; (3) checks: `/_health` 204, `/api/articles` 200, `?status=draft` 403, `/admin` redirects to the Access login, no `X-Powered-By`; on the VPS `docker compose ps cms` healthy, `public/uploads` empty, `strapi` connections <= 4; (4) owner step 8; (5) add an R2 lock rule (14 d) on the `strapi/` prefix of `carsua-backups`; (6) after the first 03:30 nightly check `rclone lsf R2:carsua-backups/strapi` has a `.dump.age` and repeat the restore drill with it; (7) **3.8b makes Access cover the whole host** (public path overrides only for `/api/*` and `/_health`), so after the deploy `/content-manager`, `/upload`, `/i18n` must be refused by Access, not just by the admin JWT; check that anonymous `/api/*` still works through the overrides. (8) After the deploy: a Cloudflare rate-limit rule (or edge cache) on `cms.carsua.app/api/*` (Strapi has no general limit; admin login has its own, 5 per 5 min per email + IP) and CMS probes for `pnpm pentest` / Phase 8: anonymous `/content-manager/*` and `/admin/*` 401/403, `?status=draft` 403, `POST /api/auth/local/register` 404.
- [ ] Phase 4: Vue admin `apps/admin-vue` (Strapi + GraphQL), served by Caddy
- [ ] Phase 5: Astro landing `apps/landing` on Cloudflare Pages
- [ ] Phase 6: Next console `apps/console` on Vercel Hobby
- [ ] Phase 7: WordPress partner plugin `apps/wp-carsua` + demo site on the VPS (Playground for dev/CI, WP MCP for AI)
- [ ] Phase 9 (plan 2026-12-19): polyglot prep, no new host. Each box is one session (<= ~150k tokens); details: [docs/stack-expansion-plan.md](docs/stack-expansion-plan.md) "Phases 9-12"
  - [ ] 9.1 `pnpm export:contracts`: JSON Schemas from the shared Zod schemas into `contracts/schemas/`, CI freshness check
  - [ ] 9.2 `.claude/rules/java-spring.md` + `dotnet.md`, `new-technology` verdicts for Spring and .NET
  - [ ] 9.3 Exact pins (Boot 4.2.x, Java 25, .NET 10, Gradle, NuGet, image digests) in "Version pins", `apps.yml` jobs `spring` / `dotnet`, Dependabot
- [ ] Phase 10 (plan 2026-12-19): Spring Boot 4.2 on Java 25 `services/spring`, one image `carsua-spring`, profiles `render` + `console`
  - [ ] 10.1 Skeleton: Gradle, Modulith, config + JSON logs, Dockerfile with `test` stage, local compose, healthy
  - [ ] 10.2 `vehicleReportSchema` in shared + Nest `ReportsService` (no route yet)
  - [ ] 10.3 Renderer core: `POST /render/vehicle-report`, Thymeleaf A4 + openhtmltopdf/PDFBox, Noto Sans, ua/ru/en
  - [ ] 10.4 Renderer complete: all sections, sources + dates, page breaks
  - [ ] 10.5 Nest `GET /api/reports/plate/:plate.pdf` + `/vin/:vin.pdf` (flag, internal `spring_net`, throttle)
  - [ ] 10.6 Web "Download report (PDF)" button, i18n, tests
  - [ ] 10.7 Prod (render): compose, `deploy-spring.sh`, `deploy.yml` component, `SPRING_API_KEY`
  - [ ] 10.8 Console base: DB role `console`, admin auth filter, CSRF for htmx, layout, vendored htmx
  - [ ] 10.9 Console: missed-lookups page
  - [ ] 10.10 Console: unmapped brand / model page (alias insert + queue `derived-refresh`)
  - [ ] 10.11 Prod (console): compose, Caddy `/data-console/*`, headers test, admin links
- [ ] Phase 11 (plan 2026-12-19): .NET 10 LTS `services/dotnet`, images `carsua-valuation` + `carsua-partners`
  - [ ] 11.1 Skeleton: solution, Minimal API + empty Blazor Web App, Dockerfiles (chiseled `aspnet`), local compose, healthy
  - [ ] 11.2 Data spike: usable auction lots per catalog slug, go / no-go (no-go drops 11.3-11.7)
  - [ ] 11.3 Train job: ML.NET FastTree, holdout, `registry.valuation_models`, model file
  - [ ] 11.4 Inference API `GET /valuate` with lot gate + MAE ceiling
  - [ ] 11.5 Nest `GET /api/valuation` (shared schema, internal network, throttle)
  - [ ] 11.6 Web: auction-model line in "Estimated value" + caveat
  - [ ] 11.7 Prod (valuation): compose, weekly train one-shot, `deploy-dotnet.sh`, `VALUATION_API_KEY`
  - [ ] 11.8 Nest partner keys: tables, `GET/POST/DELETE /api/partners/keys`
  - [ ] 11.9 Nest key tier on the public API + MCP, usage counters, `GET /api/partners/usage`
  - [ ] 11.10 Portal shell: Blazor static SSR, cookie -> `/api/auth/me`
  - [ ] 11.11 Portal: keys + docs pages
  - [ ] 11.12 Portal: usage page (interactive chart island)
  - [ ] 11.13 Prod (portal): compose, Caddy `/partners/*` with Blazor CSP / WebSocket, headers test
- [ ] Phase 12 (optional, plan 2026-12-19): core API rewrite in Spring / .NET / FastAPI, folded in from [docs/alt-backends-plan.md](docs/alt-backends-plan.md); prod stays NestJS
  - [ ] 12.1 Plate vectors, goldens recorder, 501 parity decision
  - [ ] 12.2a / 12.2b Conformance suite (healthz, plate, VIN, errors; then stats, search, headers, 429)
  - [ ] 12.3 `API_APP` dev compose switch + `pnpm api:docker <app>`
  - [ ] 12.4+ alt-backends steps 3-14, one per-stack line = one box (Spring, then .NET, then FastAPI)
- [ ] Phase 13 (optional, plan 2026-12-19): Microsoft 365 integrations, no new host, outbound only; **the phase and every box in it is optional**, drop any one on its own; public / aggregate data only until 13.10; one box = one session (<= ~150k tokens); details: [docs/stack-expansion-plan.md](docs/stack-expansion-plan.md) "Phase 13"
  - A. Pull (no API code):
    - [ ] 13.0 (optional, owner gate) sandbox tenant + Power Apps Dataverse environment + Entra app registration, `new-technology` verdict, pins
    - [ ] 13.1 (optional) Power Platform custom connector from the public OpenAPI doc, `integrations/power-platform/`, sample flow
    - [ ] 13.2 (optional) Power BI template over the public API / exports, `integrations/power-bi/`
    - [ ] 13.3 (optional) Copilot Studio agent over `/api/mcp` (guide); 13.3b (optional) Copilot Studio snippet on the `/mcp` page
  - B. Push (needs 13.0 + 13.4):
    - [ ] 13.4 (optional) `packages/microsoft`: Entra token, Graph + Dataverse clients, Zod, flags off, fake-fetch tests
    - [ ] 13.5 (optional) SharePoint document library: monthly digest + stats exports uploaded by a job (`Sites.Selected`)
    - [ ] 13.6 (optional) SharePoint list "data status" upsert + provisioning script
    - [ ] 13.7 (optional) Prod for 13.5 / 13.6: secrets, cron through the job pattern, `docs/deploy.md`, "After deploy" boxes
    - [ ] 13.8 (optional) Dataverse reference data: `carsua_make` / `carsua_model` from the catalog, solution in the repo, nightly idempotent upsert (never hard delete)
  - C. Events and enrichment (needs 13.4):
    - [ ] 13.9 (optional) `/contact` + AI chat feedback -> Dataverse lead / case or SharePoint item through the BullMQ queue; privacy text updated first
    - [ ] 13.10 (optional, decision only) per-vehicle enrichment for Dynamics: legal check, keys, quotas, go / no-go (no-go drops 13.11-13.12)
    - [ ] 13.11 (optional, needs 13.10 go) Nest `GET /api/b2b/vehicle` (key tier, separate OpenAPI doc)
    - [ ] 13.12 (optional, needs 13.11) "Enrich vehicle" connector action + Power Automate flow (+ optional C# Dataverse plugin)
- [ ] Phase 8 (last, after phases 0-7 and 9-13, minus any consciously dropped): security verification of the whole expansion - inventory of new entry points and secrets, `docs/security-checklist.md` re-run + `security-review`, GraphQL limits, admin access (403/401, Cloudflare Access), CSP/CORS/cookies, dependency audits, host/secret hygiene, black-box scan of the new hostnames; fix high/critical before the plan counts as done. Details: [docs/stack-expansion-plan.md](docs/stack-expansion-plan.md) "Phase 8"

## Accessibility (WCAG 2.2 AA) (plan 2026-11-30, Steps 1-6, 2b, N1-N6, Step 4 leftovers, Step 10 text contrast, `prefers-contrast`, `forced-colors`, `/news` fix, overlay floor, wider axe coverage done 2026-12-01/02; Step 8 pause controls and Step 7 part 1 (data-table alternative for StatsMap, ColumnChart, RhythmChart, FleetScatter, ValueLineChart) done 2026-12-03; Step 7 part 2 and Step 11 (partly) done 2026-12-03; Step 8 game/tilt checks, axe coverage gaps, Step 7 part 3 (HazardMap keys, no-color-only review) and Step 11 done 2026-12-03 (2); open: owner checks in a real browser, Step 12)

Baseline (2026-12-01, real browser) confirmed the keyboard/name/landmark leads and contrast failures; static scan of `apps/web` found strengths (`lang` sync, reduced motion, landmarks, many `aria-*`, live regions) and leads to confirm: no jsx-a11y/axe, no global focus ring or skip link, unverified modals, charts/maps without text alternatives, no `prefers-contrast`/`forced-colors`. Full audit leads, per-criterion table, steps with acceptance and effort: [docs/accessibility-plan.md](docs/accessibility-plan.md). Priorities: **P0** steps 1-2 (baseline + guard rails) · **P1** N1-N3 quick fixes (measured level A), 3, 4, 5 (keyboard/screen-reader core) · **P2** 6 (re-test signed in), 10 and 9 (promoted by the baseline), 8, 7 · **P3** rest of 9, 11 · **P4** 12 (owner). Re-ranked 2026-12-01. Step order is not numeric after 6; see section 5 there. Next-session prompt: section 5a.

- [x] Step 1: baseline audit (axe 4.14.1 + Lighthouse on 9 pages x light/dark x 360/1280px, table in `docs/accessibility-plan.md` section 3; no "blue" theme exists, `/settings` needs a login so signed-in forms are unaudited). Findings: 3 new level-A leads (collapsed sections keep focusable children, accessible name misses the visible label, `aria-*` on role-less elements), real contrast failures on 6 of 9 pages, 12-16 undersized targets on result pages; `/stats` clean
- [x] Step 2: guard rails - `eslint-plugin-jsx-a11y` `recommended` for `apps/web` (0 errors; 11 backdrop-dialog files listed as shrink-only debt in `eslint.config.mjs` until Step 4, 6 inline disables with reasons), pins recorded above, `src/test/axe.ts` + 5 `*.a11y.test.tsx` (SearchField, ResultCard, ConfirmDialog, CompareTable, Layout) + a self-check
- [x] Step 2b (2026-12-02): `e2e/tests/a11y.spec.ts` runs 12 pages (home, plate, VIN, /read/plates, /stats, /alarms mocked, /compare, /advanced-search, /customs, /login, /settings, /profile) x light/dark x 1280 + 360x800, prints per-rule node counts and fails on any rule outside the page `known` list (contrast = Step 10, target-size = Step 9). Signed-in pages: `apps/api/src/test/e2e-session.ts` seeds a fixed-token user + session into `carplates_test` (called by `e2e/scripts/start-server.ts` after the test-DB guard), `e2e/fixtures/auth.ts` sets the cookie. Run `pnpm build` first (e2e serves `dist`). CI already runs it. Detail in `docs/accessibility-plan.md` Step 2b "As built".
- [x] N1-N4 quick fixes: `inert` on collapsed sections, accessible names that start with the visible text (plate link, price chip, compare chip, race banner), `role="img"` on read-only map shapes, landmark fixes. Re-measured: `aria-hidden-focus`, `label-content-name-mismatch`, `aria-prohibited-attr` and all `landmark-*` gone
- [x] Step 3: `--color-focus` + one `:focus-visible` rule, 9 text-field `outline-none` removed, `scroll-padding`, skip link (`a11y.skipToContent`), named navs, `sr-only` h1 on result pages. Open follow-ups in `docs/accessibility-plan.md` Step 3 "Left over" (`SectionHeader` is not a heading, hard-coded "menu" label, drop `label-content-name-mismatch` from e2e `BASELINE_GAPS` after an e2e run)
- [x] Step 4 (2026-12-02): `components/ui/Modal.tsx` (native `<dialog>` + `showModal()`, owner decision) replaces the 11 hand-rolled overlays, shrink-only eslint override removed; popovers/menus: `aria-controls`, Escape on hover/focus-open, focus entry/return in `ExportMenuButton` (menu keys) and `FavoriteLabelsButton`. Open: popover/menu behaviour tests, a real-browser Tab walk of the dialogs
- [x] Modal enter/exit animation on the native `<dialog>` (2026-12-02): `.modal-dialog` CSS (`@starting-style` in, `data-closing` out), `useDialogActions.requestClose` defers `onClose` until `transitionend`, dismiss buttons use `data-modal-close`; reduced motion = instant. Open: a visual pass on the other callers (TranslateDialog sheet, PhotoZoom over SharePhoto) in light theme
- [x] Step 5 (2026-12-02): `useRouteFocus` (Layout) focuses `<main>` on a path change and announces the page title once; `LiveAnnouncer` (one polite `role="status"` in Layout, `announcer-store`) carries search state (`useSearchAnnouncement`: searching / found / not found / failed / not saved offline). Skipped on initial load, query-only changes and search-to-search (input keeps focus). New keys `a11y.searching`, `a11y.found`. Left: the banners (`OfflineBanner`, `SyncBanner`, ...) and `PhotoThumbnail` keep their own `role="status"`
- [x] Step 6 (2026-12-02): `SearchField` hint (`search.hint`, `autoCapitalize`, `spellCheck` off, `enterKeyHint`), `aria-invalid` + `aria-describedby` on sign-in, reauth, contact, advanced-search year fields, customs hints linked, `StatsTable` filter labelled; a scan found no other unlabelled control. Details in `docs/accessibility-plan.md` Step 6 "As built"
- [x] Step 6b (2026-12-02): signed-in axe audit of `/settings` (both tabs), `/profile` at 1280 and 360px, dark + light: no violation except `color-contrast` (settings 2-9 nodes: `text-red-600`, white-on-primary disabled button, active tab/link `#2663f2` on tinted bg 4.2-4.4; profile 2-3 nodes). All go to Step 10. `/login` redirects to `/` when signed in, so its form was only reviewed in code (Step 6). Three hidden `input[type=file]` are `display:none`, no label needed
- [x] Step 9 target size + Step 10 token script (2026-12-02): `CopyButton`, `ChipChevronButton`, `RegionLabel`, the wiki "Update photo" button and the `/read/plates` source links reach 24x24 CSS px (real box, axe ignores pseudo-elements); `target-size` is out of every `known` list in `a11y.spec.ts`; `pnpm --filter @carplates/scripts a11y:contrast` checks 13 token pairs in light/dark x 6 accents (light orange accent darkened). Open: rest of Step 9 (rem text, zoom/reflow, text spacing, 2.5.7, `theme-color`, 44px touch), rest of Step 10 (scrims, `prefers-contrast`, `forced-colors`, real-registry pages), wider axe coverage.
- [x] Step 10 overlay floor + (c) wider axe coverage (2026-12-02): the photo overlay cannot go below 50 % (`OVERLAY_MIN_PERCENT`, owner chose the default as the floor; slider min 50, checkbox locked, `BackgroundPhotos` clamps old saved values); a worst-case photo still misses 4.5:1 for muted text (needs 75-88 %), main text passes on photos darker than mid-grey. `a11y.spec.ts` now covers 41 pages (29 static routes added: about, install, legal, history, favorites, features, sitemap, releases, alternatives, data-status, showroom, play, relax, `/read/*`, cars); new `e2e/tests/a11y-extra.spec.ts` runs the 5 other accents on 4 pages and 7 open overlays (layers, what's new, account, site menu, info popover, QR, advanced search). Fixed: `PageToc` / customs preset link hit size, play tile name (sr-only text instead of a mismatching `aria-label`), VIN photos `alt=""` (caption says it), focusable scroll regions on 3 tables, `/read` chip hue mix 50 %, `ScrollButtons` is an `aside` (`a11y.pageTools`). The info popover test skips `region` (transient portalled tooltip).
- [ ] Step 7: charts, maps, tables - text alternative + data table, no color-only, keyboard-operable regions (per feature: shared charts, maps, compare, stats)
- [x] Step 8 pause controls (2026-12-03): `NewsTicker` Pause/Play button (local state, starts paused under reduced motion, paused = static scrollable row via `.news-marquee[data-paused]`); header `MotionPauseButton` (shown only while `useBackgroundMoves()`) drives `store/motion-store.ts` (`paused`, not persisted, starts true under reduced motion): stops the `BackgroundPhotos` rotation, unmounts map/stream iframes in `LiveBackground`, drops `.alarm-pulse` in `AlarmBackground`/`AlarmMap`. Keys `a11y.motion*` / `a11y.ticker*` (en/ru/ua), test `motion-store.test.ts`, a11y.spec 41 pages green on chromium. CI a11y job: `E2E_WORKERS=3` (about 11 min instead of 16), `pnpm e2e:fast` for local single-page runs (docs/accessibility-plan.md "Fast loop"), `/stats` 320px CI overflow fixed by capping the touch hit-area overshoot at 8px (`-inset-x-2`). **Open:** `/race` + quiz keyboard/flash check, confirm card tilt is off under reduced motion; the `data-motion-paused` bridge was replaced by a per-component class (2026-12-03).
- [x] Step 8 leftovers, axe coverage, Step 7 part 3, Step 11 rest (2026-12-03 (2)): `/race` and quizzes are keyboard-playable with no flashing, quiz "Next" takes focus (`lib/focus-on-mount.ts`), card tilt reads `prefers-reduced-motion` live (`useCardMotion.test.tsx`); `a11y.spec.ts` + `cars-make`, `cars-model`, `news`, `auctions`, `fuel`, `safety`, `wanted`, `road-safety`, `discuss`; real-registry axe found only the `/fuel` CO2 yellow (CO2 band text now the 50 % mix); `HazardMap` dots are one roving Tab stop (`routes/road-safety/hazard-keys.ts`); `guessTextLang` puts `lang` on e-drive titles; brand audio / speech buttons are described by the written pronunciation; **11 hand-rolled `role=dialog` divs (CrashVideo, YouTube, Model3d, Model360, MotCar, ShowroomOem, ShowroomTuning, ExternalGame, ArCamera, CameraCapture, RaceGame) moved to `ui/Modal`**; test `MediaModals.a11y.test.tsx`. `pnpm build && pnpm e2e:a11y`: 135 passed (both projects). **Open:** real-browser check of the migrated modals (race fullscreen + Escape, camera dialogs, exit animation), a real Leaflet check of the `HazardMap` keys, real-browser axe of CrashVideo / MotCar / TranslateDialog (need real NHTSA / UK / translatable data). Details: `docs/accessibility-plan.md` Steps 7 (part 3), 8, 11.
- [x] Step 7 part 2 (2026-12-03): roving-tabindex keyboard regions (`lib/roving-regions.ts`) for `StatsMap` and `AlarmMap`, data tables for the alarm map and `HazardMap`, `StockChart` label, `SortableHeader` (`aria-sort` button, replaces mouse-only `th onClick` in `StatsTable` / `WantedStatsTable` / `AuctionsBreakdown`), `scope="col"` on all tables, `RegionAlarmChip` level as text, `CO2Badge` contrast, red/amber text fixes; a11y e2e 53 passed on chromium. Left: `HazardMap` marker keys, mobile project and full `pnpm e2e` not re-run, Step 8 `/race` + quiz + tilt checks, axe coverage gaps (`/news`, `/auctions`, `/fuel`, `/safety`, `/wanted`, `/road-safety`, `/cars/:make/:model`, PhotoZoom, MotCar, CrashVideo, TranslateDialog). Details: `docs/accessibility-plan.md` Step 7 "As built (part 2)".
- [x] Step 7 part 1 (2026-12-03): shared `components/charts/DataTableDisclosure.tsx` (collapsed "View data as a table", real table with caption and row headers) wired into `StatsMap` (not in quiz mode), `ColumnChart` (covers trend, wanted, road-safety charts), `RhythmChart`, `FleetScatter`, `ValueLineChart`; keys `a11y.viewDataTable` / `a11y.data*` (en/ru/ua); tests `DataTableDisclosure`, `StatsMap.a11y`, `ColumnChart.a11y`; a11y.spec 117 passed (chromium). **Open (part 2):** `AlarmMap` / `AlarmBackground` / `HazardMap` / `RegionMap` table + keyboard regions, `MotFailChart` / `StockChart` / `ValueByAgeChart` tables, table semantics review (`CompareTable`, `FitTable`, `WantedStatsTable`, history, `aria-sort`), status chips as text, no-color-only pass.
- [ ] Step 4 leftovers done 2026-12-02 (key tests, `e2e/tests/dialog-focus.spec.ts`, focus-return fix in `use-dialog-actions.ts`); owner still checks TranslateDialog bottom sheet + PhotoZoom over SharePhoto visually (light theme).
- [x] Step 9 (2026-12-02): `rem` text, 320px reflow + text spacing (`e2e/tests/reflow.spec.ts`, two overflows fixed in `ResultCard`), 24px hit areas, single-pointer alternatives (no code needed), `theme-color` per theme (already there). Open: optional 44px touch size for primary actions (owner decision)
- [x] Step 9 44px touch size (2026-12-02, owner chose pseudo-element hit area): `ChipChevronButton`, `CopyButton`, `InfoPopover` ("?" and close) get `pointer-coarse:after:-inset-*` (44px on coarse pointers, visual unchanged); `ScrollButtons` (`size-11`) and `RaceTouchButton` (min 2.75rem) were already 44px. Open: manual 200% zoom look (owner).
- [~] Step 10 (2026-12-02): text contrast clean on the 12 seeded e2e pages (`--color-muted` nudged, new `--color-primary-text`, `text-primary-fg` on primary buttons, `dark:text-red-400`, chip text mixes); `color-contrast` now gates in `a11y.spec.ts`. Left: contrast script over `@theme` tokens (3 themes), scrims over photos, `prefers-contrast: more`, `forced-colors`
- [~] Step 11 (2026-12-03): `htmlLang()` + `lang` on press/TopGear/video titles and IPA, `LangBadge` sr-only language, alt/iframe-title already lint-enforced (jsx-a11y). Left: e-drive post titles, 3D/360/AR media fallbacks
- [x] Real-browser pass (2026-12-03 (3)): `/play` game dialog, `RaceGameModal`, `Model3dModal`, `MotCarModal`, `TranslateDialog` (Tab trap, Escape, focus return, axe clean on real data) and `HazardMap` keys on live Leaflet all pass; Escape in race fullscreen no longer closes the dialog (`use-dialog-actions.ts`, physical-key behaviour unverified); new `dialog-focus.spec.ts` case. `CrashVideoModal` not reachable (no NHTSA clip found). Details: `docs/accessibility-plan.md` Step 11 "real-browser pass".
- [ ] Step 12 prep done 2026-12-03 (3): `docs/accessibility-statement-draft.md` (statement en/ru/ua + manual checklist); publish the statement after the owner pass, add `a11y.statement.*` keys
- [x] Step 12 owner keyboard-only pass (2026-12-03): 11 of 17 flows pass, results in `docs/accessibility-statement-draft.md` "Run 1"
- [x] A11Y-1 (2026-12-03): `InfoPopover` no longer opens on keyboard focus (Enter/Space/click pin it, hover still opens, Escape closes); unit test updated. Re-check on `/fuel` in the browser
- [x] A11Y-2 not a bug: the `/stats` map has no click action outside the quiz (the focus tooltip is the whole interaction); checklist row 9 corrected. Still to check: `HazardMap` Enter popup
- [ ] Step 12: ⏳ owner screen-reader pass (NVDA, VoiceOver, TalkBack; flow 2 live region, 13 language voices, 17 touch), `forced-colors` check, news ticker pause + reduced motion, then the accessibility statement
- [ ] Decide: AA only vs selected AAA; native `<dialog>` vs custom trap; CI gate blocking or report-only
- [ ] Step 13 (planned 2026-12-09, built with AI chat B2): AI chat drawer on `ui/Modal`, one polite live region (start / finish only, never per token), reduced-motion cursor, drawer in `a11y.spec.ts` with a mocked SSE route, B3 admin queue roving focus + key legend; see `docs/accessibility-plan.md` Step 13
- [ ] A11Y-3 (found 2026-12-09, prod browser agent run, Lighthouse a11y 100 but by hand): language buttons (Українська / Русский / English) do not expose the selected one (`aria-pressed` / `aria-current`); the three text-size buttons are all named "A"; the recalls heading reads "Recalls(31)" with no space; the tab title starts in ua before switching to en
- [ ] I18N-1 (found 2026-12-09): ru plural "ведёт 31 кампаний" (should be "31 кампанию"); ru "Отзывы" for recalls reads as "Reviews", use "Отзывные кампании"; the recall intro says "RDW (EU) and US NHTSA" while the recall search helper says "EU (RDW) and Canada"
- [ ] Console (found 2026-12-09, prod): a CSP error blocks an inline script on every page (probably injected by Cloudflare: Rocket Loader / email obfuscation / Insights, check the CF dashboard) and one `ERR_BLOCKED_BY_RESPONSE.NotSameOrigin` image on `/cars/volkswagen/golf`; CLS 0.18 there
- [ ] Search result quality (found 2026-12-09, low priority): card snippets repeat the title; unrelated filler catalog cards under symptom queries (BYD Seagull, Haval M6); the "how to check a VIN" help card links to `/` instead of a `/read/*` guide; the "Tesla" make card is labelled "MODEL"; "Similar models" includes "Volkswagen Gol" and a junk "Volkswagen VW" entry and repeats "Other models of the make"
- [ ] Optional (portfolio / team use): document `components/ui` + the `@theme` tokens as a component library page (a `/design` admin route or Storybook, owner picks) and write `docs/frontend-architecture.md` for a new team member (layers, state rules, i18n packs, offline contracts, testing pyramid, a11y gates, security headers; links, no duplication of CLAUDE.md rules)

## Later, conditional

Checked and skipped: Derzhstat "Транспорт України" yearbook (2026-11-05) - national transport activity totals, no vehicle/fleet/accident data; see `docs/DATASETS_PLAN.md` "Skipped (with reason)".

SSR for `/:plate` only if organic search traffic matters · region as a real
indexed column if region filtering is needed · Drizzle v1 upgrade per the
trigger above · NestJS 12 bump when `nestjs-zod` supports it · TypeScript 7 when
`typescript-eslint` supports it · self-hosted GlitchTip if Sentry's free tier is outgrown · OpenTofu with only the pinned `cloudflare` provider (Cloudflare zone + R2, state in R2) if a staging env, a move to Hetzner or several servers, more people with Cloudflare access, or frequent Cloudflare rule changes appear.

✅ 2026-11-21: hero photos page with arrows/dots/swipe, thumbnail strip no longer scrolls (fixed height, skeleton in step), "Save as image" moved into the chips list. Write-up `docs/plan-done.md` "Hero photo carousel without a scrolling strip".

✅ 2026-11-24: phone-collapsed region tables (`MobileCollapse`), unofficial pdr-testy.com.ua tests link, "On this page" TOC (`PageToc`), About page refresh. Write-up `docs/plan-done.md` "Phone-collapsed tables, unofficial PDR tests, "On this page" TOC, About refresh".
✅ 2026-12-16: mail and code idempotency (Resend `Idempotency-Key` from the job key, stable digest keys, code `start` deduped inside the resend cooldown under an advisory lock). Write-up `docs/plan-done.md` "Mail and code idempotency".

## VPS disk: old Docker images pruned on every deploy (2026-11-21, awaiting deploy)

Admin Server tab showed 157.5 GB of 192.7 GB used. Found: 131.7 GB of Docker images (259, tagged sha images never pruned), DB 23 GB, `/opt/carsua` 3.3 GB. `prune_images` in `infra/vps/lib.sh` now keeps the 3 newest tags per `carsua-*` repo plus anything in use (details: `docs/deploy.md` "Disk usage and image cleanup").

- [x] After deploy (owner; admin Server tab 2026-11-21 shows 41.7 GB used of 192.7 GB, before 157.5 GB; `docker image ls` shows exactly 3 tags each for api, alpr and ingest, ~9.5 GB in total, and both api colours' images are marked in use, so the rollback image is kept): `df -h /` on the VPS shows about 45 GB used (before: 157 GB; if it did not drop, run the one-off `docker rmi` line from `docs/deploy.md`); `docker image ls --filter 'reference=ghcr.io/*/carsua-*'` lists at most 3 tags each for api, alpr, ingest; reload the admin Server tab and the Disk card matches. Rollback target still present: the idle api colour's container image.
- [ ] **Keep in mind for a new / rebuilt VPS:** image pruning is not a VPS setting, it lives in the repo (`prune_images` in `infra/vps/lib.sh`, called by `deploy-api.sh`, `deploy-ingest.sh`, `deploy-alpr.sh`), so a fresh VPS gets it with the first deploys. Nothing to configure by hand. But: (1) `lib.sh` must be rsynced before the first deploy script runs (the workflows do it); (2) the first deploy has no old images, so the prune is a no-op and disk starts at about 10 GB of images; (3) do not "fix" a full disk with `docker image prune -a` or `docker system prune -a` (ingest runs with `run --rm`, so its image looks unused and would be deleted; the idle blue/green image is the rollback target); (4) any new `carsua-*` service must call `prune_images` too (the matching `.claude/skills/` checklist); (5) size the disk for the DB plus about 10 GB images plus `/opt/carsua` (about 3.3 GB) plus the staging space for a `full` dump, not for image history; (6) if the new VPS uses a different registry owner or image prefix, change the `reference=ghcr.io/*/carsua-*` filter in `prune_images`.
- [ ] After the next monthly ingest: `n_dead_tup` of `registry.registrations` stays well under 20% of the rows; the DB does not grow beyond the new data (23 GB on 2026-11-21).

## Section share aliases `/s/...` + `/race` screenshot card (2026-11-20, deployed 2026-11-21)

Done: `/s/<plate|vin|alarms>/<section>` aliases (own preview + `og:url`, then SPA redirect), `PAGE_IMAGES` (`/race` → `/og-race.png`), sitemap-wide distinct `og:image` test. Conventions: `docs/features-reference.md` "Link previews".

- [ ] After deploy (owner): purge Cloudflare `/og-race.png` and plate pages; in Telegram share a **fresh** `https://carsua.app/s/<plate>/vin` and `/s/alarms/losses` and confirm they unfurl as separate previews (Telegram keeps its own cache, old `?section=` URLs may stay stale); check `/race` shows the game screenshot
- [x] Decided 2026-11-21: aliases stay for plate, VIN and `/alarms` sections only; catalog modals (3D, 360, MOT, race) keep `?section=`, no multi-segment alias
- [ ] After deploy v2.1456 (owner): alarms links are now `/s/losses` and `/s/map` (old `/s/alarms/<section>` still served); share a fresh `/s/losses` in Telegram. A `/s/alarms/losses` that unfurled as the map was Telegram's own cache: prod returned the losses tags for it (checked with a Telegram UA)
- [ ] Optional: per-section og cards for plate sections (today they reuse the plate card; a render per section multiplies the expensive card work)

## Atom feed (idea 2026-11-21, plan only, nothing built)

Research result: worth it only as one small feed. The release log (`packages/shared/src/releases/<yyyy-mm>.ts`, ua/ru/en, tagged `new|improved|data|fix`) is already feed-shaped and `SeoController` (`apps/api/src/spa/`) already serves `/sitemap.xml` + `/robots.txt`, so no migration, ingest or seed CSV. Weakness: a releases-only feed goes quiet whenever no features ship, so it needs content that changes without a release.

**Item types (one feed per language, `?lang=`, default ua):**

1. Releases: `new` items per day (irregular).
2. Read guides: `ARTICLES` entries by `published` date (rare).
3. Monthly stats post on the 1st (guaranteed pulse; from `/stats`, can also feed the digest mail).
4. Fresh SETAM auction lots, **batched** one item per day or week, not per lot (continuous; links to SETAM).
5. Optional heartbeat: data refresh events from `job_runs` / `/data-status` (thin items, maybe a separate feed).

**Out on purpose:** wanted / Garpun records (property of individuals, abuse risk), car news and stock news (third-party headlines, `/api/news*` is blocked in robots and `/news` is `noindex`; Yahoo endpoint is unofficial), per-plate / per-VIN feeds (enumerable, `noindex`).

**Decisions to keep:**

- Path must NOT be under `/api/` (`robots.txt` has `Disallow: /api/`): e.g. `/feed.xml`, served by `SeoController`.
- Atom, with a stable `id` per item; releases need a per-day anchor (`/releases#<date>`) and the page must scroll to it.
- `<link rel="alternate" type="application/atom+xml">` in the page head per language; list it in the "Agent discovery" section.
- Cache-Control + Cloudflare rule (see the matching `.claude/skills/` checklist "new `/api/*` endpoint (edge cache)", adapt for a non-`/api` route).
- UI-visible strings: "-" not an em dash.

**Steps:**

- [ ] 1. Pure serializer (`apps/api/src/feed/`): releases + guides, XML escaping, `new`-items-only filter, tests
- [ ] 2. Route in `SeoController`, per-language feeds, head `<link>`, release-day anchor on `/releases`
- [ ] 3. Edge cache + docs (`features-reference.md` "Sitemap, robots and rate limits", `checklists.md` docs-after-feature, release entry + `LATEST_RELEASE_DATE`)
- [ ] 4. Monthly stats post (generator shared with the digest mail if it fits)
- [ ] 5. Optional: batched auction-lots item (own caching) and a data-freshness feed
- [ ] After deploy (owner): validate the feed (W3C feed validator), subscribe in one reader, check `robots.txt` does not block it

## Admin logs (Vector + Loki + B2 archive) (plan 2026-11-26, steps 1-5 of 5 built)

Redacted VPS container logs (plates / VINs / emails / IPs partly masked) searchable in a new `/admin` Logs tab: Vector reads the Docker json-file logs (no Docker socket), Loki keeps 14 days, a daily gz archive goes to a separate Backblaze B2 bucket (90 days; R2 is full). No Prometheus, no Grafana for now. Design, security model and steps: `docs/logs-plan.md`.

- [x] 1. `packages/shared/src/log-redact.ts` + fixture-driven tests; `RedactingLogger` in the api
- Step 1 notes: fixture `packages/shared/src/__fixtures__/log-lines.txt` is `raw<TAB>expected` per line (# comments); generate the Vector `tests:` YAML from it in step 2. Redaction is idempotent (tested). Soviet/short-series plates are masked only in URL paths and `plate=`/`vin=`/`q=` params, not free text.
- [x] 2. `infra/`: `tag` in `x-logging`, `vector` + `loki` services, `vector.yaml` (with `vector test` from the fixture), `loki.yaml`, pins in "Version pins"
- Step 2 notes: built 2026-11-26. `vector.yaml` + `gen-vector-tests.mjs` (regenerates the `tests:` block; `--check` and `vector test` run in `ci.yml`): all 35 fixture cases pass in `timberio/vector:0.63.0-alpine`, plus the envelope / level / own-log-drop paths checked by hand. Rust regexes have no lookarounds, so VRL emulates them with lead / trail captures (one known edge: an e-mail or IPv6 followed by a word char is left whole where JS could backtrack to a shorter match). `loki.yaml` passes `-verify-config`. The Loki image has no shell or wget, so the loki service has no healthcheck (vector has one). `LOKI_UID` + `../lokidata` + `../logs` are already seeded in `lib.sh` (compose needs the var to parse). Still step 5: copy `vector.yaml` / `loki.yaml` to the VPS in the deploy, `up -d loki vector` in `deploy-api.sh`, `LOKI_URL` in `deploy-api.yml`.
- [x] 3. `apps/api/src/logs/` (`GET /api/admin/logs`, `/containers`; LogQL built server-side; the matching `.claude/skills/` checklist "new /api/* endpoint")
- Step 3 notes: built 2026-11-27. `GET /api/admin/logs?container&level(comma list)&q&from&to&limit&direction` and `/api/admin/logs/containers`; both `{ status: 'ok' | 'disabled' | 'unavailable', ... }` (`disabled` = no `LOKI_URL`, `unavailable` = Loki down / non-2xx / bad shape, always HTTP 200). Window defaults to the last hour and is clamped to 24 h keeping `to`; response echoes the clamped `from` / `to`; `limit` <= 500 (service asks Loki for limit + 1 to set `truncated`); `ts` has millisecond precision, so live polling should use `from = last ts` and drop already-seen lines. `q` is a case-insensitive literal (regex-escaped, masked with `redactLogText` first so a raw plate finds its masked form). Throttle `LOGS_ADMIN_THROTTLE` 60/min; audit line `admin logs query {admin, logql, from, to, ...}` logged through the redacting logger. Shared: `adminLogsQuerySchema` / `adminLogsResponseSchema` / `adminLogContainersResponseSchema`, `LOG_LEVELS`, `LOG_MAX_*` in `account.ts`.
- [x] 4. Web `AdminLogsTab` (filters, live polling, URL state), i18n pack keys, release note
- Step 4 notes: built 2026-11-27. `apps/web/src/routes/admin/logs/` (`AdminLogsTab`, `use-admin-logs-actions`, `helpers`, test); `'logs'` tab before `links`. Filters live in URL params (`container`, `level`, `q`, `range` 15m/1h/6h/24h/custom, `from`/`to`, `live=1`; all re-validated in `parseFilters`). Presets send only `from = now - window` (`adminLogsRequest`, resolved at fetch time so the query key is stable). Live = `refetchInterval` 5 s, limit 500, asks `from = newest ts` and merges via `mergeLiveLines` (drops same ts+container+message); disabled for a custom range. `admin.logs.*` keys are in the existing `admin` pack (owner `src/routes/admin/` covers the subfolder). Release v2.1531 (2026-11-27).
- [x] 5. `backup.sh logs` mode + cron, deploy wiring, docs (`features-reference.md`, `security-checklist.md`, `deploy.md`, `plan-done.md`)
- Step 5 notes: built 2026-11-27, nothing run on Docker / the VPS. `backup.sh logs` reads `logs-archive.env` (exit 0 with a warning if missing), ping var `HC_PING_LOGS`; cron `50 3 * * *` added to the `bootstrap.sh` cron file (an existing VPS needs it re-run or the line added by hand). `deploy-api.sh` does `up -d ... loki vector`; `deploy-api.yml` rsyncs `vector.yaml` / `loki.yaml` and writes `LOKI_URL` (`infra/**` was already in `paths`). Write-up: `docs/plan-done.md`.
- [x] ✅ Admin logs built end to end (steps 1-5); write-up in `docs/plan-done.md` "Admin logs - Vector + Loki + B2 archive"
- [x] ✅ Backblaze B2 link added to the admin Dashboards tab; About security entry updated (`docs/plan-done.md` "Admin Dashboards: Backblaze B2 link")
- After deploy (owner, nothing here is run by the agent; done 2026-11-27 unless unticked):
  - [x] Backblaze B2: private bucket `carsua-logs` (EU Central), SSE-B2 on, custom lifecycle rule (hide after 90 days, delete 1 day later), Write Only application key scoped to the bucket (2FA is on for the account)
  - [x] On the VPS: `/opt/carsua/env/logs-archive.env` created and the 03:50 cron line added to `/etc/cron.d/carsua-backup`
  - [ ] Optional: healthchecks.io check for `HC_PING_LOGS` (skipped for now; add the URL to `logs-archive.env` later)
  - [x] Deploy API run (PR #278, then the `cap_add: [DAC_OVERRIDE]` fix in #279); `loki` and `vector` up, `vector` healthy, `/opt/carsua/logs` holds `2026-11-27.ndjson.gz`
  - [x] Masking in Loki checked on prod 2026-11-27: the `admin logs query` audit line holds `AA****BB` in its LogQL, no raw plate. Archive file checked 2026-11-28: `zcat /opt/carsua/logs/2026-11-27.ndjson.gz | grep -c AA1234BB` printed 0
  - [x] Ran `backup.sh logs` 2026-11-28: `2026-11-27.ndjson.gz` is in B2 (914 KB), a second run uploads nothing. Fix needed first: the write-only key cannot list, so `rclone copy --immutable` got 401; now `copyto --no-check-dest` + `logs/.sent/` markers. Still to see: local files older than 3 days are gone (first on 2026-12-01)
  - [x] B2 key cannot delete or download (`rclone deletefile` and `rclone copy B2:carsua-logs/<file> .` both 401, 2026-11-28); the key was rotated afterwards (its secret had been pasted in screenshots)
  - [x] Loki unreachable from outside (`curl -m 5 http://<vps-ip>:3100/ready` timed out, 2026-11-27)
  - [x] Logged-out request gets 401 on `/api/admin/logs` (2026-11-27)
  - [ ] A signed-in non-admin gets 403 on `/api/admin/logs` (covered by the controller test, not yet tried on prod)
  - [x] `/admin?tab=logs` on prod: lines load, a line expands to JSON, Copy works, search highlighting (2026-11-27). Not yet looked at: the live toggle, reload keeping the URL filters
  - [ ] After a week: check real log volume (Loki disk, B2 size) against the 0.2-1 GB / 90 days estimate in `docs/logs-plan.md`

## Registry-learned VIN decoder `vin_patterns` (built 2026-12-15, deployed and filled on prod)

Done: migration 0119, `scripts/src/vin-patterns.ts` (part of `db:refresh-derived`), `vinPattern` in `GET /api/vin/:vin`, `VinPatternCard` + `pattern` fallback source. Details: `docs/features-reference.md` "Registry-learned decoder", `docs/deploy.md` (migration 0119 note).

- [x] After deploy (2026-12-15, VPS): ran `tsx src/vin-patterns.ts` once in the ingest image, it wrote 38547 VIN patterns covering 6640692 registered cars
- [x] After deploy (2026-12-15, prod): `carsua.app/Y8YBCRD20K0000059` (NHTSA has no record) shows the registry pattern block (make/model, body, typical years 2021-2026, "179 cars" note) and the `≈ реєстр` source
- [ ] Look at: a trailer prefix gives make "ПГ" and model "BCRD" (registry junk: the model is the VDS code) and typical years 2021-2026 next to a registry year of 2019; decide whether to hide pattern models that look like a raw VDS code

## Upfitter base models СКС / АП (plan 2026-12-17)

`СКС HI30-ПС` is a Hyundai i30 converted by ТОВ «Спец-Ком-Сервіс» (own WMI `Y69SKS`, ~16k cars). A curated code table maps upfitter model codes to the base car: catalog make `/cars/sks`, "на базі …" chip and base-car model sections. Design and per-session steps: [docs/upfitters-plan.md](docs/upfitters-plan.md).

- [x] Step 1 shared table + tests · [x] 2 catalog taxonomy + report · [x] 3 API + SPA · [x] 4 web cards · [x] 5 catalog page, docs, deploy notes
- [x] Local check before merge: `pnpm db:refresh-catalog` (15-25 min, container carplates-v2-postgres-1, never db:seed), `pnpm dev`, open `/KA8072HH` (chip, i30 specs and photos, raw text `СКС HI30-ПС`) and `/cars/sks/rds` (base line, base-car sections, no broken logo on `/cars/sks`)
- [ ] After deploy (VPS, owner): the ingest image must be the new one (taxonomy + `upfitters.ts`), then `run-ingest.sh catalog` and check `ingest-status.sh` (`catalog | ok`); the api reloads the catalog hourly (or restart the running colour once). **Found 2026-12-18:** Data status shows `catalog` = **timeout** (run #831, 2026-12-17 22:14-23:14 UTC+2, `timeoutMin: 60`, last ok 2026-10-30) although the СКС pages already render (the base comes from `upfitters.ts` in code). Re-run once with the new image and note the duration; if it times out again find what slowed it before raising `timeoutMin` (comment in `jobs.ts` says 15-25 min). The admin "Run refresh" button also rebuilds the catalog (`catalog-build.ts` is in `derived-refresh.ts`) but runs every derived script, so it is not a catalog-only button; a `catalog` entry in `REQUESTABLE_JOBS` + a second button would be (owner decides).
- [ ] After deploy (Cloudflare, owner): purge the `<host>/cars` and `<host>/api/catalog/` prefixes after the api reload (Custom purge, Prefix)
- [x] After deploy (prod, checked by the owner 2026-12-18): `carsua.app/cars/sks/rds` shows the "на базі Renault Duster" line, the base car's photo and 5 291 cars; `/KA8072HH` shows the chip, i30 specs and photos, raw text still `СКС HI30-ПС`; `/cars/sks` hub (17 models) has no broken logo. The empty grey square before the `/cars/sks/rds` title was the missing СКС logo placeholder: it now shows the base car's logo (`spec.brand`, release v2.2002; check it on prod after the next deploy).
- [ ] **Sentry `traceLifecycle` (found on prod 2026-12-18, privacy):** the web console warns ``beforeSendTransaction`and`ignoreTransactions`are ignored with`traceLifecycle: 'stream'` (enabled by default)`: since the `@sentry/react` 11.27.0 bump (Phase U) our URL / plate scrubber `scrubSentryEvent` on `beforeSendTransaction` (`apps/web/src/lib/telemetry.ts`) may not run, so plates in transaction names / URLs could reach Sentry (sample rate 0.1). Fix: `traceLifecycle: 'static'` in `Sentry.init` (or move the scrubbing to `beforeSendSpan`), a test that the option is set, then look at a plate page's newest transaction in Sentry. Check `apps/api/src/instrument.ts` (`beforeSendTransaction: scrubApiEvent`) for the same warning in the API logs. `docs/security-wiki.md` D57 assumes the hook runs.

## Bus families БАЗ / Еталон: wiki photos + family names (plan 2026-12-17)

`АІ4852ОО` is a `БАЗ А079.14` bus with no photo or wiki text: `wikiAliases.ts` has no БАЗ / ЕТАЛОН rule (~20.5k + ~2.7k registry rows). Plan: wiki aliases, a re-scrape, and a curated family-name chip («Еталон», «Дельфін»). ua-export.com is a local research aid only (nothing stored or shown). Mini-tasks of under 150k tokens each, one per session: [docs/bus-families-plan.md](docs/bus-families-plan.md).

- [ ] A research report (A1-A4) · [ ] B wiki aliases (B1-B3) · [ ] C re-scrape photos and specs (C1-C3) · [ ] D family-name chip (D1-D4) · [ ] E browser check and docs (E1-E2)

## Rules / skills compliance audit (2026-12-18): owner checks left

Code done, summary in `docs/plan-done.md` ("Rules / skills compliance audit"); details in `docs/rules-audit-plan.md`.

- [ ] Manual checks (owner): OPUS memory stays flat over two translations (item 1); `pnpm preview:prod` reloads exactly once after a rebuild (item 3); smoke fx / stocks / alarms / market / losses / admin usage+logs / a plate photo after the `fetchJson` move (item 6)
- [ ] After deploy (item 5): watch the next `deploy-api` log, the smoke step must print `smoke ok healthz db /healthz -> 200` before `api-<colour> is live`; the new `/healthz` check also needs the VPS to pick up the new `deploy-api.sh` (it is piped from the workflow, so the first deploy after merge already runs it)
