# Local setup on a new machine

One page for a fresh machine: how to bring up every service and app with one command, with test data or with the full real
registry, how to keep real data current, and every environment file, variable and GitHub secret with its scope, default and what
happens when it is missing. **Nothing here needs a key**: a feature without its key answers "not configured" (a typed 503 or an
empty block), never a crash. `pnpm smoke:local` checks that claim.

| Command            | What you get                                                                                                       | Time                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| `pnpm setup:demo`  | Case 1: every Docker service + env files + ~1000 synthetic plates + all committed seed CSVs + light live feeds     | minutes (+ first image builds) |
| `pnpm setup:real`  | Case 2: the same services + all seed CSVs + the **full real registry** (20M+ plates) from data.gov.ua, no scraping | hours, resumable               |
| `pnpm sync:real`   | Add-on to case 2: new registry months, live feeds, re-downloaded external datasets; crawlers only on request       | minutes to hours by group      |
| `pnpm dev:all`     | web, api, admin (Angular) and landing (Astro) in one terminal                                                      | seconds                        |
| `pnpm smoke:local` | calls every GET route of the running API and pings the other services; fails on any 5xx except a typed 503         | about a minute                 |
| `pnpm local:down`  | stops all Docker services (keeps the data volumes)                                                                 | seconds                        |

## Prerequisites

- **Node 24** (`.nvmrc`, `engines >=24 <25`), **pnpm 12** (`corepack enable`), **Git**.
- **Docker Desktop** (Windows, macOS) or Docker Engine with the Compose v2 plugin, running, with **8 GB or more** of memory
  (Postgres + Strapi + the ALPR image). The setup checks this and says what is missing.
- Disk: demo 5 GB; real data **40 GB or more** (the database alone is about 23 GB once the derived views are built, plus the cached
  data.gov.ua ZIPs in `scripts/.data`).
- [7-Zip](https://www.7-zip.org) only for the UK MOT ZIPs, which are a manual download; the seed CSV already carries that data.
- No Python on the host: the ALPR service has its own Docker image.
- Shell hygiene: make sure `NODE_ENV` is **not** `production` in your shell (the setup warns; `pnpm dev` and the web tests misbehave).

## Case 1: demo data (`pnpm setup:demo`)

```bash
pnpm install
pnpm setup:demo        # Docker + env files + migrate + demo plates + seed CSVs + light live feeds
pnpm dev:all
```

What it does, in order (each step prints `✓`, `⚠` or `✗`; only Docker core, migrations and the demo seed can stop the run):

1. **Checks** Node, pnpm, Docker, Docker memory, free disk, `NODE_ENV`.
2. **Docker services**: Postgres 18 + pgvector + PostGIS, Redis, Mailpit (core, always); Loki + Vector (`logs`); the Strapi CMS (`cms`, builds once, a
   few minutes); the ALPR container (`alpr`, the first build downloads the model weights, 5 to 10 minutes); the speech service (`asr`, the first build compiles Rust and downloads the models). A group that fails only warns.
3. **Env files**: creates `apps/api/.env`, `apps/web/.env` and `apps/landing/.env.local` **only when missing** (a file that exists is
   never read or changed). The API file is the example plus a block that points at the services that came up (`REDIS_URL`, `LOKI_URL`,
   `ALPR_LOCAL_URL`, `ASR_LOCAL_URL`, `MAIL_TRANSPORT=smtp` for Mailpit, `PUBLIC_SITE_URL=http://localhost:5173`, and two demo fakes `AI_CHAT_FAKE=true` and
   `ALARM_MOCK=true`). The landing file points `CMS_URL` and `CARSUA_API_URL` at the local CMS and API instead of production.
4. **Migrations** (`pnpm db:migrate`).
5. **Registry guard**: counts `registry.registrations`. Empty: seeds ~1000 synthetic plates (`pnpm db:seed`). Demo rows already there: kept.
   **Real data (millions of rows or any `ingested_resources`): nothing is seeded and no seed CSV is loaded** (`--reload-csv` overrides the CSV part).
6. **Seed CSVs** (`pnpm ingest:ratings:csv`, all of `scripts/seed-data`: crash-test ratings, fuel, recalls, catalog, reviews, 3D models,
   road safety, stolen-car history, MOT, ...) and the derived rollups (`pnpm db:refresh-derived`).
7. **Light live feeds** (keyless, seconds to minutes, each best-effort): news, social, wanted, wanted-plates, auctions, prozorro-auctions, losses.
8. **AI search index** (`pnpm ai:index`, downloads a ~120 MB embedding model once).

Flags: `--skip cms,alpr,asr,logs` · `--no-live` · `--no-ai` · `--reload-csv`. Safe to repeat. Search a seeded plate (`ВЕ7116АА` or `BE7116AA`), a
multi-registration plate (`КА0001АА`) or a real 17-character VIN.

## Case 2: real data (`pnpm setup:real`)

```bash
pnpm install
pnpm setup:real        # hours; Ctrl+C is safe, run it again to resume
pnpm dev:all
```

Steps 1 to 4 as in case 1, then:

1. **Demo rows removed** if (and only if) the registry is provably the demo seed (at most 5000 rows and no `ingested_resources` row). Real rows are never touched.
2. **Seed CSVs first**, so every ratings, recalls and catalog card works within minutes while the registry loads.
3. **Registry ingest** (`scripts/src/ingest-full.ts`): every data.gov.ua CKAN year 2013-2026, the archived pre-redaction 2026 snapshot (best-effort,
   skipped with a warning if that source is down) and the 2026 plate backfill. ZIPs are cached in `scripts/.data`; `registry.ingested_resources`
   makes a re-run skip what is loaded, so an interrupted run **resumes**. This is the only fatal data step.
4. **Derived rollups** (`pnpm db:refresh-derived`: catalog 15 to 25 minutes on the real registry, plus the stats views) and the AI index.

Flags: `--skip cms,alpr,asr,logs` · `--no-ai` · `--reload-csv`. No scraping happens in this case; only committed CSVs and official downloads. A
faster taste without the full run: `pnpm ingest -- --year 2024 --limit 100000`. `pnpm ingest:all` still exists and does the same data work
without the Docker and env steps.

## Sync real data (`pnpm sync:real`)

Run after case 2, as often as you like. Every source is best-effort with its own time limit (the VPS cron limits for feeds); a failure only
warns. `pnpm sync:real --dry-run` prints the plan with rough times first. The manifest is `scripts/src/local/sources.ts`.

```bash
pnpm sync:real --dry-run            # the plan, nothing runs
pnpm sync:real                      # registry + feeds + external (default)
pnpm sync:real --only feeds         # one or more groups: registry, feeds, external, scrape
pnpm sync:real --only scrape --export   # the slow crawlers, then re-export their seed CSVs
pnpm sync:real --all --history      # everything, plus the first-time backfills of auctions, prozorro and dream
```

| Group      | What                                                                                                                                                                                                                                                                               | Typical time                     |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `registry` | `registry`: new CKAN months (a no-op when nothing is new)                                                                                                                                                                                                                          | seconds, hours after a new month |
| `feeds`    | `news`, `social`, `wanted`, `wanted-plates`, `auctions`, `prozorro-auctions`, `losses`, `auction-proceedings` (~800 MB), `dream`, `dtp-patrol`, `dtp-hazards`, `rdw-recalls`, `ca-recalls` (~200 MB), `nhtsa-odi` (~400 MB), `theft-stats`                                         | minutes to an hour               |
| `external` | open datasets re-downloaded in full: `fuel`, `rdw` (~1 h, resumable), `open-ev`, `vehiclesdb`, `generations`, `wikispecs`, `wmi`, `brand-origin`, `brand-pronounce`, `alarm-history`, `winner360`, `carshow360`                                                                    | about 1.5 hours                  |
| `scrape`   | crawlers, 1 request per second, opt in: `euroncap`, `jncap`, `cncap`, `kncap`, `iihs`, `infocar`, `infocar:videos`, `edrive`, `press`, `topgear`, `honda-videos`, `sketchfab`, `3dtuning`, `oem-links`, `wiki-images`, `youtube-videos` (needs `GOOGLE_API_KEY`), `wanted-history` | many hours                       |

`--history` adds `auctions-history`, `prozorro-history` and `dream-history` (docs/SCHEDULE.md: the feeds otherwise read only their newest days).
`--export` re-exports the seed CSV of every source that succeeded; review the diff, bump `refreshedOn` in
`apps/web/src/routes/data-status/datasets.ts`, then commit. After registry, external or scrape changes the derived rollups are rebuilt; the AI index is refreshed at the end (`--no-ai` skips it).

**Not synced on purpose** (a root `ingest:*` script must be in the manifest or in this list; `sources.test.ts` enforces it):
`ingest` (a step of `ingest:full`), `ingest:all`, `ingest:wiki-paint` and `ingest:wiki-candidates` (nightly SegFormer batches, VPS cron only),
`ingest:mot`, `ingest:traficom` and `ingest:obfcm` (need a file downloaded by hand; the seed CSV loads the result), `ingest:model-plants`,
`ingest:wikispecs:curated` (hand-curated CSVs, loaded with the seeds), and `ingest:rdw-recalls:translate`, `ingest:ca-recalls:translate`, `ingest:mot-reasons:translate` (NLLB machine translation, a
maintainer step; the translations ship in the seed CSVs).

## Run and check

- `pnpm dev:all`: web http://localhost:5173, API http://localhost:3000 (Swagger at `/api/docs`), admin http://localhost:4200,
  landing http://localhost:4321. The pieces alone: `pnpm dev` (web + api), `pnpm dev:ng`, `pnpm dev:landing`, `pnpm dev:console` (:3200).
- `pnpm smoke:local` (API must be running; `--api <url>`, `--timeout <s>`, `--concurrency <n>`): GETs every operation of the API's own OpenAPI
  document with sample values and pings web, admin, landing, CMS, ALPR and Mailpit. **Pass** = any answer below 500 or a typed JSON 503.
  **Fail** = any other 5xx, a timeout or a connection error. For a complete run without 429s start the API with `THROTTLE_DISABLED=true`.
  A keyless run (no `.env` at all) is the reference: it passed with 0 failures on 133 operations, three of them answering the typed 503
  (`/api/photos`, `/api/alarms`, `/api/ria-check/{plate}`).
- `pnpm local:down` stops the Docker services and keeps the data. `pnpm db:down` removes the containers; **`pnpm db:reset` (`down -v`) deletes the
  database volume**, so on a machine with real data do not run it without a dump (docs/deploy.md "Restore from R2").

## What runs where

| Service                          | Port       | URL                                                       | Group    | Needed for                                                                       |
| -------------------------------- | ---------- | --------------------------------------------------------- | -------- | -------------------------------------------------------------------------------- |
| Postgres 18 + pgvector + PostGIS | 5432       | `postgres://carplates:carplates@localhost:5432/carplates` | core     | everything                                                                       |
| Redis                            | 6379       | `redis://localhost:6379`                                  | core     | shared throttler counters, mail queue (optional)                                 |
| Mailpit                          | 1025, 8025 | http://localhost:8025                                     | core     | reading sign-in codes and mails                                                  |
| Loki + Vector                    | 3100       | http://localhost:3100                                     | `logs`   | admin Logs tab                                                                   |
| Strapi CMS                       | 1337       | http://localhost:1337/admin                               | `cms`    | landing content, admin CMS pages                                                 |
| ALPR                             | 8088       | http://localhost:8088                                     | `alpr`   | photo recognition, VIN OCR, face blur                                            |
| API (host)                       | 3000       | http://localhost:3000                                     | -        | the app                                                                          |
| Web (host)                       | 5173       | http://localhost:5173                                     | -        | the app UI                                                                       |
| Admin (host)                     | 4200       | http://localhost:4200                                     | -        | Angular admin (proxies `/api` to 3000)                                           |
| Vue admin (host)                 | 5174       | http://localhost:5173/admin-vue/ (or :5174/admin-vue/)    | -        | `pnpm dev:vue` (not in `dev:all`); the web dev server proxies `/admin-vue` to it |
| Landing (host)                   | 4321       | http://localhost:4321                                     | -        | Astro site (reads the local CMS and API)                                         |
| Console (host)                   | 3200       | http://localhost:3200                                     | -        | Next console (`pnpm dev:console`, not in `dev:all`; 3100 is local Loki)          |
| Speech service                   | 8089       | http://localhost:8089                                     | `asr`    | speech-to-text for voice input                                                   |
| Demo WordPress                   | 9410       | http://localhost:9410                                     | `wp`     | `pnpm local:wp` only (`wp-web`, `wp`, `wp-db`)                                   |
| .NET partner portal              | 8092       | http://localhost:8092/partners                            | `dotnet` | `pnpm dotnet:docker`; needs `pnpm dev` (API, sign-in)                            |

A first admin: sign in once with the email code (printed in the API log, or in Mailpit), then
`UPDATE app.users SET role = 'admin' WHERE email = 'you@example.com';` (docs/logins.md). The local Strapi admin asks for its first admin on its first visit.
The dev CMS secrets are placeholders in `infra/docker-compose.yml`; never reuse them.

## Local chat model (LM Studio, optional)

The AI chat can answer from the site's own texts with a small model on your machine instead of, or beside, Gemini.

1. In LM Studio download Google's QAT file of Gemma 4 E2B (`gemma-4-E2B_q4_0-it.gguf`, the one production pins).
2. Load **only** that model (the API sends no model name) and start the server (port 1234).
3. In `apps/api/.env` set `AI_CHAT_MODE` (`local`, `local_first` or `gemini_first`), set `LOCAL_LLM_URL` only if the server
   is not on `http://localhost:1234`, and remove `AI_CHAT_FAKE=true` (the fake wins over every mode). The modes that call Gemini
   also need `GEMINI_API_KEY`.
4. Restart `pnpm dev`. The chat needs the search index (`pnpm ai:index`): with no matching text the local model is not asked.

## Env inventory

Nothing below is required to run locally. "Required" means required to **deploy** (production) unless a column says otherwise.

### Local files

| File                       | Created by       | Required | What it holds                                                                                               | Without it                                      |
| -------------------------- | ---------------- | -------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `apps/api/.env`            | `setup:*` (once) | no       | API variables below; read by `pnpm dev` at process start (restart after editing)                            | defaults; every keyed feature is off            |
| `apps/web/.env`            | `setup:*` (once) | no       | `VITE_*` (public, bundled into the JS); read by Vite at dev/build start                                     | no Maps embed key, telemetry, Disqus            |
| `apps/landing/.env.local`  | `setup:*` (once) | no       | `CMS_URL`, `CARSUA_API_URL` (+ the landing names below)                                                     | landing reads production (needs the network)    |
| `apps/console/.env.local`  | by hand          | no       | the console variables below ("Next console"); read by `pnpm dev:console` at start                           | sign-in and every page fail with a config error |
| `infra/docker-compose.yml` | in the repo      | -        | dev credentials and placeholder secrets of the containers (Postgres `carplates:carplates`, Strapi dev keys) | -                                               |
| `scripts/.data`, `.cache`  | ingest runs      | -        | downloaded ZIPs, HTML caches, embedding model; git-ignored, safe to delete (re-downloads)                   | -                                               |
| `secrets/`                 | by hand          | no       | local-only material, git-ignored; never commit                                                              | -                                               |

The setup never edits an existing env file. To use the local services with a file you already have, add the lines yourself:
`REDIS_URL=redis://localhost:6379`, `LOKI_URL=http://localhost:3100`, `ALPR_LOCAL_URL=http://localhost:8088`, `ASR_LOCAL_URL=http://localhost:8089` (voice input; read from session 4 of
`docs/voice-plan.md`), `MAIL_TRANSPORT=smtp`,
`PUBLIC_SITE_URL=http://localhost:5173`.

### API variables

Every variable the app reads. API: validated in [apps/api/src/env.ts](../apps/api/src/env.ts) (a bad value stops the boot).
In production the same names are GitHub Environment `production` secrets / variables, written to the VPS by `deploy-api.yml` (list and
setup order: [docs/deploy.md](deploy.md) "Secrets and variables"). **Bold** = required in production.

| Variable                                                                                           | Default                                           | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                                         | `development`                                     | `production` turns on the boot checks below                                                                                                                                                                                                                                                                                                                                                                                                                |
| `PORT`                                                                                             | `3000`                                            | API port                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **`DATABASE_URL`**                                                                                 | dev Postgres                                      | Production refuses the dev credentials; CI builds it from `POSTGRES_PASSWORD`. Scripts read it too                                                                                                                                                                                                                                                                                                                                                         |
| `WEB_DIST_DIR`                                                                                     | unset                                             | Built web app the API serves (unset in dev: Vite serves it). `/web/current` on the VPS                                                                                                                                                                                                                                                                                                                                                                     |
| `CONTAINER_STATUS_FILE`                                                                            | unset                                             | Container list of the admin Server tab (unset in dev: no card). Fixed to `/status/containers.json` in `docker-compose.prod.yml`                                                                                                                                                                                                                                                                                                                            |
| **`PUBLIC_SITE_URL`**                                                                              | `http://localhost:3000`                           | Public https origin: link previews, sitemap, robots, magic links. Not localhost in production                                                                                                                                                                                                                                                                                                                                                              |
| `NHTSA_BASE_URL`, `NHTSA_SAFETY_RATINGS_BASE_URL`                                                  | NHTSA vPIC / `api.nhtsa.gov`                      | VIN decode and 5-star ratings (keyless, proxied)                                                                                                                                                                                                                                                                                                                                                                                                           |
| `PLATE_RECOGNIZER_CLOUD_TOKEN`, `PLATE_RECOGNIZER_CLOUD_ENABLED`, `…_URL`, `…_MONTHLY_BUDGET`      | off, 2000 / month                                 | Paid cloud OCR fallback: needs the token **and** `ENABLED=true`                                                                                                                                                                                                                                                                                                                                                                                            |
| `ALPR_LOCAL_URL`, `ALPR_API_KEY`                                                                   | unset                                             | Self-hosted ALPR container. Same `ALPR_API_KEY` on both sides (sent as `x-alpr-key`); the ALPR container exits without a key (the dev compose file opts out with `ALPR_ALLOW_NO_KEY=1`; the API refuses to boot in production without it)                                                                                                                                                                                                                  |
| `SHARES_R2_ENDPOINT`, `SHARES_R2_BUCKET`, `SHARES_R2_ACCESS_KEY_ID`, `SHARES_R2_SECRET_ACCESS_KEY` | bucket `carsua-shares`                            | Private R2 bucket for shared photo links; all three + `ALPR_LOCAL_URL` or `POST /api/shares` answers 503                                                                                                                                                                                                                                                                                                                                                   |
| `RIA_CHECK_ENABLED`, `RIA_CHECK_BASE_URL`                                                          | `false`, `https://auto.ria.com`                   | AUTO.RIA "check a car" fallback for plates missing from the registry                                                                                                                                                                                                                                                                                                                                                                                       |
| `PIXABAY_API_KEY`, `PIXABAY_BASE_URL`                                                              | unset                                             | "What it might look like" photos; unset = 503                                                                                                                                                                                                                                                                                                                                                                                                              |
| `ALARM_API_KEY`, `ALARM_BASE_URL`, `ALARM_POLL_SECONDS`, `ALARM_MOCK`                              | unset, `https://api.ukrainealarm.com`, 40, off    | Air-raid alerts (Ukraine Alarm), polled server-side; no key = `/api/alarms` 503; `ALARM_MOCK=true` serves fake alerts in dev                                                                                                                                                                                                                                                                                                                               |
| `CARAPIS_API_KEY`, `CARAPIS_BASE_URL`, `MARKET_UA_ENABLED`, `MARKET_SHOW_BUDGET`                   | unset, `https://api.carapis.com/apix/api`, on, on | "Cars for sale" listings (CarAPIS, 100 requests/day free); no key = block off                                                                                                                                                                                                                                                                                                                                                                              |
| `WIKI_IMAGE_SOURCE`                                                                                | `commons`                                         | Hero image strategy: `commons` (year-aware) or `wiki` (article lead image)                                                                                                                                                                                                                                                                                                                                                                                 |
| `GOOGLE_CLIENT_ID`                                                                                 | unset                                             | Google sign-in (public, not a secret)                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `TELEGRAM_BOT_TOKEN` (secret), `TELEGRAM_BOT_USERNAME`                                             | unset                                             | Telegram sign-in; BotFather `/setdomain` (https only)                                                                                                                                                                                                                                                                                                                                                                                                      |
| **`AUTH_SECRET`**                                                                                  | dev-only fallback                                 | ≥ 32 chars, keys the HMAC of email codes (`openssl rand -base64 48`)                                                                                                                                                                                                                                                                                                                                                                                       |
| **`MAIL_TRANSPORT`**                                                                               | `log`                                             | `log` (dev), `smtp` or `resend`; production refuses `log`                                                                                                                                                                                                                                                                                                                                                                                                  |
| `RESEND_API_KEY`, `SMTP_URL`                                                                       | unset, `smtp://localhost:1025`                    | Resend key (required for `resend`) / Mailpit or any SMTP provider                                                                                                                                                                                                                                                                                                                                                                                          |
| `MAIL_FROM`, `MAIL_REPLY_TO`, `MAIL_FROM_NEWS`                                                     | `carsua.app <no-reply@localhost>`                 | Sender, reply-to mailbox, and the digest sender (its domain must be verified in Resend)                                                                                                                                                                                                                                                                                                                                                                    |
| `CONTACT_TO`                                                                                       | falls back to `MAIL_REPLY_TO`                     | Private inbox for the `/contact` form                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `DIGEST_ENABLED`                                                                                   | `false`                                           | Monthly "what's new" mail on the 1st to opted-in users. Never turn on against dev/stage data                                                                                                                                                                                                                                                                                                                                                               |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                                                       | unset                                             | Cloudflare Turnstile on "send code"; no secret = check skipped (dev only; required in production)                                                                                                                                                                                                                                                                                                                                                          |
| `ACCOUNT_DELETION_GRACE_DAYS`, `SESSION_TTL_DAYS`                                                  | `14`, `30`                                        | Restore window of a deleted account; sliding session lifetime. Not passed by CI (defaults apply in production)                                                                                                                                                                                                                                                                                                                                             |
| `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST`                               | unset, unset, `https://eu.posthog.com`            | Admin Statistics tab (HogQL). Our project is on the **EU** cloud (project 348169, since 2026-11-13): production sets `https://eu.posthog.com` via the `POSTHOG_API_HOST` repository variable (CI passes it), the same as the code default. Not the ingest host `eu.i.posthog.com`                                                                                                                                                                          |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`                                                       | unset, unset                                      | Admin Statistics tab, Cloudflare card: daily requests, cache share and unique IPs (30 days). Unique visitors are by IP at the edge, so bots are counted; PostHog counts browsers                                                                                                                                                                                                                                                                           |
| `SENTRY_ORG_SLUG`                                                                                  | unset                                             | Only builds the Sentry dashboard link on the admin Statistics tab                                                                                                                                                                                                                                                                                                                                                                                          |
| `ENABLE_TELEMETRY`, `SENTRY_DSN`, `SENTRY_TRACES_SAMPLE_RATE`                                      | off, unset, `0.1`                                 | API Sentry is inert unless `NODE_ENV=production`, the flag **and** the DSN are set                                                                                                                                                                                                                                                                                                                                                                         |
| `CMS_URL`, `CMS_DRAFTS_TOKEN`                                                                      | unset                                             | Vue admin drafts proxy (`GET /api/admin/cms/:type`, admin session only, read-only): the internal Strapi URL (production: `http://cms:1337`, written by `sync-env.sh`; dev: `http://localhost:1337`) and a **read-only** Strapi content API token (find on the 4 content types; not the `builds` token). Either unset = the route answers 503                                                                                                               |
| `CMS_STORY_CREATE_TOKEN` (needs `CMS_URL`)                                                         | unset                                             | Vue admin story quick-create (`POST /api/admin/cms/data-stories`, admin session only, the one CMS write): a Strapi **Custom** token with only `create` on Data stories (not the read-only drafts token, not `builds`; make it in the local CMS admin, Settings, API Tokens, after `pnpm cms:up` rebuilt the image: `create` is listed only once the CMS has the route). The draft is created unpublished in the `uk` locale. Unset = the route answers 503 |
| `TRUST_PROXY`                                                                                      | `false`                                           | `true` only behind Caddy/Cloudflare (per-IP limits read `X-Forwarded-For`)                                                                                                                                                                                                                                                                                                                                                                                 |
| `REDIS_URL`                                                                                        | unset                                             | `redis://[:password@]host:6379`: shared throttler counters (production: `redis` service, set by "Deploy API"). Unset = in-memory counters; Redis down = falls back to them. Dev: `docker compose -f infra/docker-compose.yml up -d redis`                                                                                                                                                                                                                  |
| `THROTTLE_DISABLED`, `ENABLE_SWAGGER`                                                              | `false`                                           | Load tests only (ignored in production); Swagger at `/api/docs` is on in dev, off in production unless enabled                                                                                                                                                                                                                                                                                                                                             |
| `GIT_SHA`                                                                                          | unset                                             | Set per deploy by CI                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `AI_CHAT_MODE`                                                                                     | `gemini`                                          | Who answers the AI chat: `gemini`, `local`, `gemini_first`, `local_first` ([local-llm-plan.md](local-llm-plan.md) "Modes"). An unknown value acts as `gemini`; without `GEMINI_API_KEY` the last two act as `local`.                                                                                                                                                                                                                                       |
| `LOCAL_LLM_URL`                                                                                    | `http://localhost:1234`                           | Root of the local model server, without `/v1` (LM Studio in dev, llama-server in production, fixed in `docker-compose.prod.yml`). Unused when the mode is `gemini`.                                                                                                                                                                                                                                                                                        |
| `AI_CHAT_LOCAL_TIMEOUT_MS`                                                                         | `15000`                                           | `local_first`: how long to wait for the local model's first word before Gemini answers (1000-60000).                                                                                                                                                                                                                                                                                                                                                       |

Web build (`apps/web/.env`, read by Vite at dev/build start; **public**, bundled into the JS): `VITE_API_BASE` (leave empty: same origin),
`VITE_GOOGLE_MAPS_EMBED_KEY` (restrict to your referrer in Google Cloud), `VITE_DISQUS_SHORT_NAME`, `VITE_ENABLE_TELEMETRY`,
`VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, `VITE_SENTRY_DSN`, `VITE_GIT_SHA` (set by CI).
In GitHub these are **repository** variables (Settings → Secrets and variables → Actions → Variables), not Environment `production` ones: the web build job runs
without the environment, so an Environment-scoped value arrives empty. Details: [docs/deploy.md](deploy.md) "Environment vs repository scope".

App version (footer, About, What's new): not an env var. `vite.config.ts` defines `__APP_VERSION__` as `v2.<commit count of origin/stage or stage>` at build time and falls back to plain `v2` when no git history is available. `deploy-web` checks out with `fetch-depth: 0` for this; a shallow clone gives `v2`.

Scripts only (shell or `apps/api/.env`; none are needed for `pnpm ingest:all`): `GOOGLE_API_KEY` (YouTube Data API v3 for `ingest:youtube-videos`),
`SKETCHFAB_TOKEN` (optional, raises the Sketchfab rate limit), `CLOUDFLARE_TUNNEL_TOKEN` (`pnpm tunnel --hostname`), `SHRINK_MAX` / `SHRINK_Q`
(ALPR `eval.mjs --shrink`), `HC_PING_<JOB>` (healthchecks.io ping URLs for the VPS cron jobs, in `/opt/carsua/env/ingest.env`).

The weekly "AI model updates" workflow (`ai-models.yml`) can also list Gemini models: it reads an optional **Repository secret**
`GEMINI_API_KEY` (that job has no `environment:`, so the `production` secret is not visible to it).

CI-only GitHub secrets (never read by the app): `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`, `POSTGRES_PASSWORD`,
`CF_ORIGIN_CERT`, `CF_ORIGIN_KEY`, `CF_API_TOKEN`, `CF_ZONE_ID`, `CF_ANALYTICS_TOKEN` (maps to the API's `CLOUDFLARE_API_TOKEN`), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`,
`BACKUP_BUCKET`, `HC_PING_BACKUP` and the `HC_PING_*` list in docs/deploy.md.

How env vars reach the VPS: CI writes them to `/opt/carsua/env/*.env` and compose only reads those files, so changing a GitHub secret does nothing until the matching workflow is re-run. A **new API env var** needs three edits: `apps/api/src/env.ts`, the `env:` block and the `emit` list in `.github/workflows/deploy-api.yml` (details and inspection commands in docs/deploy.md).

Also read by the API, with defaults that rarely need a change: `DB_POOL_MAX` (10), `DB_CONNECT_TIMEOUT_MS` (5000), `DB_IDLE_TIMEOUT_MS` (30000), `DB_STATEMENT_TIMEOUT_MS` (30000), `DB_IDLE_IN_TX_TIMEOUT_MS` (30000) and `DB_LOCK_TIMEOUT_MS` (5000) (pool and session limits; 0 disables a timeout, ingest scripts do not use them); `PLATE_RECOGNIZER_CLOUD_URL` and `PLATE_RECOGNIZER_MONTHLY_BUDGET` (2000) for the paid cloud OCR; `MCP_ENABLED` (on; `false` answers 404 on `/api/mcp`); `AI_MODEL_CACHE_DIR` (embedder weights: unset in dev = `scripts/.cache/models`, which `pnpm ai:index` fills; `/app/models` in the image); and the Racer multiplayer limits `RACE_LOBBY_MAX`, `RACE_ROOMS_MAX`, `RACE_PER_IP_MAX`, `RACE_CONNECTS_PER_MINUTE`, `RACE_IDLE_SECONDS`, `RACE_IDLE_GRACE_SECONDS`, `RACE_RACE_IDLE_SECONDS`, `RACE_RACE_MAX_SECONDS`, `RACE_CHALLENGE_SECONDS`, `RACE_DECLINE_COOLDOWN_SECONDS`, `RACE_INCOMING_MAX`, `RACE_FINISH_KM`, `RACE_REROLL_SECONDS` (all optional, defaults in `packages/shared/src/race.ts`; docs/features-reference.md "Test-drive racer").

### Landing build variables (`apps/landing/src/env.ts`)

Read at build / dev start, never shipped to the browser. Locally in `apps/landing/.env.local`; on Cloudflare Pages as project variables.

| Variable         | Default                                                  | Meaning                                                                                    |
| ---------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `CONTENT_SOURCE` | `live`                                                   | `offline` makes every loader return an empty collection without a request (GitHub CI only) |
| `SITE_URL`       | `https://data.carsua.app` (dev: `http://localhost:4321`) | canonical origin, sitemap                                                                  |
| `APP_URL`        | `https://carsua.app` (dev: `http://localhost:5173`)      | every link from the landing to the main app                                                |
| `CMS_URL`        | `https://cms.carsua.app`                                 | Strapi; `setup:*` sets `http://localhost:1337` when the CMS is up                          |
| `CMS_API_TOKEN`  | unset                                                    | the `builds` token (secret, optional); without it the public role is used                  |
| `CARSUA_API_URL` | `https://carsua.app`                                     | our API for brands and region stats; `setup:*` sets `http://localhost:3000`                |
| `BRANDS_LIMIT`   | `30`                                                     | how many of the biggest makes get a brand page                                             |

An empty local CMS builds fine (empty states). An unreachable CMS or API fails the **build**, not the dev server's other pages.

### Strapi CMS (`apps/cms`)

In Docker the dev values are fixed in `infra/docker-compose.yml`. Variables the app reads: `HOST`, `PORT`, `PUBLIC_URL`, `APP_KEYS`,
`API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `TRANSFER_TOKEN_SALT`, `JWT_SECRET`, `ENCRYPTION_KEY`, `DATABASE_CLIENT`, `DATABASE_URL` or
`DATABASE_HOST` / `DATABASE_PORT` / `DATABASE_NAME` / `DATABASE_USERNAME` / `DATABASE_PASSWORD` / `DATABASE_SCHEMA`, `DATABASE_SSL*`,
`DATABASE_POOL_MIN` / `DATABASE_POOL_MAX` / `DATABASE_CONNECTION_TIMEOUT`, `IS_PROXIED`, `WEBHOOKS_POPULATE_RELATIONS`, `CMS_CHECK_PORT`.
Production values come from the `STRAPI_*` and `CMS_R2_*` GitHub secrets below; media on Cloudflare R2 is configured by `deploy-cms.yml`.

### Next console (`apps/console/src/lib/env.ts`)

Read on the server only (no `NEXT_PUBLIC_`), parsed on first use so `next build` needs none of them. Locally in a git-ignored `apps/console/.env.local` (created by hand; `setup:*` does not write it). In production `docker-compose.prod.yml` sets the three URLs and `/opt/carsua/env/console.env` holds the secrets, rendered from the `CONSOLE_*` Environment `production` secrets; see [deploy.md](deploy.md) "Next console on the VPS".

| Variable                                   | Kind                 | Required | Meaning                                                                                                                                        |
| ------------------------------------------ | -------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_URL`                          | plain                | yes      | the console origin (`https://console.carsua.app`; locally `http://localhost:3200`); the Google redirect URI is `<it>/api/auth/callback/google` |
| `BETTER_AUTH_SECRET`                       | **sensitive**        | yes      | >= 32 chars (`openssl rand -base64 32`); encrypts the session cookie, changing it signs everybody out                                          |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | **sensitive**        | yes      | the console's own Google OAuth client (not the site's `GOOGLE_CLIENT_ID` from the API table)                                                   |
| `API_URL`                                  | plain                | yes      | origin of `apps/api` (`https://carsua.app`; locally `http://localhost:3000`)                                                                   |
| `CONSOLE_SERVICE_TOKEN`                    | **sensitive**        | yes      | >= 32 chars, **the same value** as the API's `CONSOLE_SERVICE_TOKEN` (GitHub secret above); sent as `x-service-token`                          |
| `CMS_URL`, `CMS_PREVIEW_TOKEN`             | plain, **sensitive** | no       | Strapi origin and a Read-only content API token named `console-preview`; unset = `/preview` says "not configured"                              |

### GitHub secrets and variables

**Scope matters.** A job with `environment: production` sees Environment and Repository values; a job without it (the web **build** job, CI)
sees **Repository** values only. Where to click: Repository = Settings > Secrets and variables > Actions > Repository secrets / Variables;
Environment = Settings > Environments > `production` > Environment secrets / variables. How to generate each value and what breaks if
one is lost: [deploy.md](deploy.md) ("Where to get what", "Secrets and variables", "Owner checklist for the CMS").
A changed secret does nothing until the workflow that writes it is re-run.

| Name(s)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Scope and kind                                | Required                                        | Read by                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Repository **secret**                         | recommended (Docker Hub 429s)                   | ci, a11y, every image build                         |
| `SONAR_TOKEN`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Repository **secret**                         | no (SonarQube Cloud)                            | quality                                             |
| `VITE_API_BASE` (leave empty), `VITE_DISQUS_SHORT_NAME`, `VITE_ENABLE_TELEMETRY`, `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, `VITE_SENTRY_DSN`, `VITE_GOOGLE_MAPS_EMBED_KEY`                                                                                                                                                                                                                                                                                                                                                       | Repository **variable** (public once bundled) | no                                              | deploy-web build                                    |
| `VPS_HOST`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Environment `production` **secret**           | yes                                             | every deploy-\*                                     |
| `VPS_USER` (= `deploy`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Environment `production` **variable**         | yes                                             | every deploy-\*                                     |
| `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `AUTH_SECRET`, `ALPR_API_KEY`, `TURNSTILE_SECRET_KEY`, `CF_ORIGIN_CERT`, `CF_ORIGIN_KEY`, `CF_AOP_CERT`                                                                                                                                                                                                                                                                                                                                                                                   | Environment `production` **secret**           | yes                                             | deploy-api (`POSTGRES_PASSWORD` also deploy-ingest) |
| `RESEND_API_KEY` or `SMTP_URL`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Environment `production` **secret**           | one of them (prod refuses `MAIL_TRANSPORT=log`) | deploy-api                                          |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `HC_PING_BACKUP`                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Environment `production` **secret**           | for backups                                     | deploy-api (`R2_ENDPOINT` also deploy-cms)          |
| `CF_API_TOKEN`, `CF_ZONE_ID`, `CF_ANALYTICS_TOKEN`                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Environment `production` **secret**           | no (cache purge / admin card)                   | deploy-api, deploy-web                              |
| `CONTACT_TO`, `TELEGRAM_BOT_TOKEN`, `PLATE_RECOGNIZER_CLOUD_TOKEN`, `PIXABAY_API_KEY`, `CARAPIS_API_KEY`, `CONSOLE_SERVICE_TOKEN`, `CMS_DRAFTS_TOKEN`, `CMS_STORY_CREATE_TOKEN`, `ALARM_API_KEY`, `POSTHOG_PERSONAL_API_KEY`, `SENTRY_DSN`, `GEMINI_API_KEY`, `SHARES_R2_ACCESS_KEY_ID`, `SHARES_R2_SECRET_ACCESS_KEY`                                                                                                                                                                                                           | Environment `production` **secret**           | no: unset = that feature off                    | deploy-api                                          |
| `PUBLIC_SITE_URL`, `MAIL_TRANSPORT`, `MAIL_FROM`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Environment `production` **variable**         | yes                                             | deploy-api (`PUBLIC_SITE_URL` also deploy-web)      |
| `MAIL_REPLY_TO`, `MAIL_FROM_NEWS`, `DIGEST_ENABLED`, `MAIL_QUEUE`, `GRAPHQL_ENABLED`, `GOOGLE_CLIENT_ID`, `TELEGRAM_BOT_USERNAME`, `TURNSTILE_SITE_KEY`, `AGE_RECIPIENT`, `BACKUP_BUCKET`, `AI_DAILY_BUDGET`, `GEMINI_CHAT_MODEL`, `AI_CHAT_MODE`, `AI_CHAT_LOCAL_TIMEOUT_MS`, `PLATE_RECOGNIZER_CLOUD_ENABLED`, `RIA_CHECK_ENABLED`, `MARKET_UA_ENABLED`, `MARKET_SHOW_BUDGET`, `PHOTO_VEHICLE_CHECK`, `PHOTO_MODEL_GUESS`, `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST`, `SENTRY_ORG_SLUG`, `ENABLE_TELEMETRY`, `SHARES_R2_BUCKET` | Environment `production` **variable**         | no                                              | deploy-api                                          |
| `STRAPI_DB_PASSWORD`, `STRAPI_APP_KEYS`, `STRAPI_API_TOKEN_SALT`, `STRAPI_ADMIN_JWT_SECRET`, `STRAPI_TRANSFER_TOKEN_SALT`, `STRAPI_JWT_SECRET`, `STRAPI_ENCRYPTION_KEY`, `CMS_R2_ACCESS_KEY_ID`, `CMS_R2_SECRET_ACCESS_KEY`, `CMS_HOOK_PAGES_URL`                                                                                                                                                                                                                                                                                | Environment `production` **secret**           | for the CMS deploy                              | deploy-cms                                          |
| `CMS_R2_BUCKET`, `CMS_R2_PUBLIC_URL`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Environment `production` **variable**         | for the CMS deploy                              | deploy-cms                                          |
| `CONSOLE_BETTER_AUTH_SECRET`, `CONSOLE_GOOGLE_CLIENT_ID`, `CONSOLE_GOOGLE_CLIENT_SECRET` (`CONSOLE_SERVICE_TOKEN` above is read too)                                                                                                                                                                                                                                                                                                                                                                                             | Environment `production` **secret**           | for the console deploy                          | deploy-console                                      |
| `WP_DB_PASSWORD`, `WP_DB_ROOT_PASSWORD`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Environment `production` **secret**           | for the WordPress demo deploy                   | deploy-wp                                           |
| `CONSOLE_CMS_PREVIEW_TOKEN`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Environment `production` **secret**           | no: unset = `/preview` says "not configured"    | deploy-console                                      |
| `HC_PING_NEWS`, `HC_PING_SOCIAL`, `HC_PING_WANTED`, `HC_PING_WANTED_PLATES`, `HC_PING_AUCTIONS`, `HC_PING_PROZORRO_AUCTIONS`, `HC_PING_AUCTION_PROCEEDINGS`, `HC_PING_PLATES`, `HC_PING_DTP_PATROL`, `HC_PING_DTP_HAZARDS`, `HC_PING_RDW_RECALLS`, `HC_PING_CA_RECALLS`, `HC_PING_NHTSA_ODI`, `HC_PING_WIKI_PAINT`, `HC_PING_CONTAINERS`                                                                                                                                                                                         | Environment `production` **secret**           | no: unset = job not monitored                   | deploy-ingest                                       |

`GITHUB_TOKEN` is built in. Hand-made files on the VPS (not GitHub): `/opt/carsua/env/logs-archive.env` (B2 log archive, docs/deploy.md "Admin logs"),
`/opt/carsua/env/*.env` are written by CI (never edit them by hand).

### Cloudflare Pages and other hosted services

- **Cloudflare Pages** (landing): project variables `SITE_URL`, optional `APP_URL`, `CMS_URL`, `CARSUA_API_URL`, `BRANDS_LIMIT`, `NODE_VERSION`,
  and the **Secret** `CMS_API_TOKEN` (the table above); setup in [deploy.md](deploy.md) "Astro landing on Cloudflare Pages".
- **Cloudflare** (DNS, WAF, Turnstile, R2), **Resend**, **PostHog**, **Sentry**, **healthchecks.io**, **Google Cloud** (sign-in, Maps embed),
  **Telegram BotFather**: accounts and keys only needed in production, set up in [deploy.md](deploy.md) "Where to get what" and [logins.md](logins.md).

## Without keys: what each feature does

| Missing                                          | Behaviour                                                                                           |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Google / Telegram sign-in config                 | the sign-in popover says it is not configured; email sign-in works (code in the API log or Mailpit) |
| `PIXABAY_API_KEY`                                | "What it might look like" photos: typed 503, the block hides                                        |
| `PLATE_RECOGNIZER_CLOUD_TOKEN`, `ALPR_LOCAL_URL` | photo recognition: typed 503; with the ALPR container up and `ALPR_LOCAL_URL` set it works locally  |
| `ASR_LOCAL_URL`                                  | voice input off: `/api/speech/status` says disabled, `/api/speech/transcribe` answers a typed 503   |
| `ALARM_API_KEY`                                  | `/api/alarms`: typed 503 (`ALARM_MOCK=true` serves fake alerts, set by the setup)                   |
| `RIA_CHECK_ENABLED`                              | AUTO.RIA fallback off: `/api/ria-check` answers a typed 503                                         |
| `CARAPIS_API_KEY`                                | "Cars for sale" block off                                                                           |
| `GEMINI_API_KEY`                                 | AI chat disabled (`AI_CHAT_FAKE=true` answers from a canned fake, set by the setup)                 |
| `SHARES_R2_*`                                    | shared photo links: typed 503                                                                       |
| `TURNSTILE_*`                                    | the bot check is skipped (dev only; required in production)                                         |
| `CONTACT_TO` / `MAIL_REPLY_TO`                   | the contact form is disabled                                                                        |
| `POSTHOG_*`, `CLOUDFLARE_*`, `SENTRY_*`          | admin Statistics cards say "not connected"; no telemetry                                            |
| `LOKI_URL`                                       | admin Logs tab: "logs are not configured"                                                           |
| `REDIS_URL`                                      | in-memory throttle counters; Redis down at runtime degrades to them, never to a 5xx                 |
| Postgres restarted while the API runs            | the API logs `postgres pool: idle client lost` and reconnects on the next query                     |

## Demo WordPress (`pnpm local:wp`, on demand)

A local copy of wp.carsua.app on http://localhost:9410, not part of any setup (compose profile `wp`). Needs Node and Docker only.
It builds `apps/wp-carsua` into `dist/carsua.zip`, starts `wp-db`, `wp` and `wp-web` (the production images plus a small Caddy,
`infra/wp-local.Caddyfile`), installs WordPress if needed, then installs and activates the plugin. `infra/wp-mu-plugins` is mounted
read-only, so an edit there shows on the next request; after a plugin code change run the command again.
The "Site admin" link in the admin bar opens the local web app (http://localhost:5173/admin, needs `pnpm dev`).

- Login: `admin` / `carsua-local` at http://localhost:9410/wp-admin/ (throwaway, localhost only, no Cloudflare Access).
- WP-CLI: `docker compose -f infra/docker-compose.yml --profile wp run --rm wp-cli wp …` (in Git Bash set `MSYS_NO_PATHCONV=1`).
- Stop: `pnpm local:down`. Start over (deletes only the local WordPress): `docker compose -f infra/docker-compose.yml --profile wp rm -sf wp-web wp wp-db`,
  then `docker volume rm carplates-v2_wp_files carplates-v2_wp_db`. Do **not** use `down -v`: it also deletes the Postgres volume.
- A new image tag updates PHP, not WordPress: core stays in the `wp_files` volume (as on the VPS).
- Differences from production: no TLS, CSP or blocked paths from `infra/Caddyfile`; WordPress cannot call itself, so Site Health reports loopback errors and WP-Cron does not run. The favicon from carsua.app does not load (its `Cross-Origin-Resource-Policy: same-site`), though its tags are in the page.

## Reset and troubleshooting

- **Port already in use** (5432, 6379, 1025, 8025, 1337, 8088, 8089, 3100): the setup warns which port; stop the other program, or the other Postgres.
- **Docker is not running**: the setup stops at the check; start Docker Desktop and run it again.
- **ALPR build is slow**: the first build downloads and verifies the model weights (5 to 10 minutes); later builds use the cache. `--skip alpr` leaves it out.
- **Speech build is slow**: the first build compiles Rust and downloads about 40 MB of models. `--skip asr` leaves it out.
- **An interrupted `setup:real`**: run it again; it resumes. Check progress with `SELECT count(*) FROM registry.registrations`.
- **Start from scratch** (loses everything in the local database): `pnpm db:reset`, then `pnpm setup:demo` or `pnpm setup:real`. Never on a machine whose
  database you cannot rebuild; count `registry.registrations` first (millions = real data).
- **Edited `.env`, nothing changed**: the API and Vite read it at process start only; restart `pnpm dev`.
- **Landing shows production content or fails to build**: check `apps/landing/.env.local` (`CMS_URL`, `CARSUA_API_URL`) and that the CMS container is up.
- **Smoke fails on a route**: open it with the printed status; a 5xx without a typed 503 means a feature does not fail open (fix it, add a test).
