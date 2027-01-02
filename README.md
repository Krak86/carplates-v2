# carplates-v2

Ukrainian vehicle lookup by **plate number** or **VIN**. Rebuild of
[carsua.app](https://carsua.app).

## Relation to v1

v2 is the spiritual successor of [Krak86/carplates](https://github.com/Krak86/carplates) (v1, kept as-is). Same idea
(look up a Ukrainian car by plate, offline-first PWA, mobile-first), rebuilt around data we own instead of third-party APIs.

|                   | v1                                            | v2                                                                                                                                                                                                                                           |
| ----------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plate data        | Remote services (RIA Auto API, PlatesMania)   | State open-data registry ingested into our own Postgres                                                                                                                                                                                      |
| VIN               | NHTSA decode                                  | NHTSA (proxied) + offline VIN-prefix fallback, VIN anatomy, equipment map                                                                                                                                                                    |
| Photo recognition | Plate Recognizer (paid ANPR API)              | On-device + optional self-hosted ALPR / OCR (plates and VINs)                                                                                                                                                                                |
| Extras            | Chat (Disqus), car ads                        | Crash-test ratings (6 sources), fuel economy, EU specs (RDW), value estimate, wanted check, news, reviews, 3D/360° views, test-drive game, AI chat assistant (outside EU/UK/CH; own local model + Gemini), air raid alerts, WordPress plugin |
| Auth              | Google / Facebook OAuth2                      | Google, email and Telegram sign-in, own session cookie                                                                                                                                                                                       |
| Frontend          | React 16, Redux + Saga, Material UI, Webpack  | React 19, Vite, Tailwind v4, Zustand, TanStack Query                                                                                                                                                                                         |
| Backend / hosting | Azure Functions + Table Storage, GitHub Pages | NestJS + Fastify, Drizzle + Postgres, self-hosted                                                                                                                                                                                            |
| Tests / CI        | Jest, Cypress, Azure DevOps                   | Vitest, pnpm monorepo                                                                                                                                                                                                                        |

- Plate data: the state open-data registry ([data.gov.ua](https://data.gov.ua/dataset/06779371-308f-42d7-895e-5a39833375f0)) → Postgres
- VIN data: [NHTSA vPIC](https://vpic.nhtsa.dot.gov/api/vehicles/decodevin) (proxied), presented as an Overview
  (VIN anatomy, equipment map with airbags/drive/seats, engine and origin cards, grouped details) or Raw data
- Crash-test safety ratings, six sources: [NHTSA](https://api.nhtsa.gov/SafetyRatings) (proxied,
  US-spec) · [Euro NCAP](https://www.euroncap.com) (scraped, EU-spec) ·
  [JNCAP](https://www.nasva.go.jp/mamoru/en/) (scraped, JDM-domestic) · [C-NCAP](https://www.c-ncap.org.cn)
  (scraped, China-market) · [KNCAP](https://www.kncap.org) (scraped, Korea-market) ·
  [IIHS](https://www.iihs.org) (scraped, US, insurance-industry-funded)
- Fuel economy / CO2 reference data: [EPA](https://www.fueleconomy.gov) (US) + [EEA](https://www.eea.europa.eu) (EU, WLTP/NEDC)
  → `registry.fuel_economy`, shown as a badge on the result card and on `/fuel`; `/safety` ranks all crash-test sources
- Reviews & test drives: links to [infocar.ua](https://www.infocar.ua) test drives and owner reviews matched to the
  car's make/model/year (from a crawled catalog, `registry.infocar_versions`; owner reviews also get a year-filtered
  link), [ITC.ua](https://itc.ua/ua/tag/test-drayv-ua/) and [Mezha](https://mezha.ua/tag/test-drayv/) tech-press test drives of the car's model (every language edition: UA/RU, UA/EN; `registry.press_reviews`), [e-drive.com.ua](https://e-drive.com.ua) owner posts for the car's generation, [TopGear](https://www.topgear.com/car-reviews)
  UK editorial reviews (score out of 10 + blurb, English; `registry.topgear_reviews`) and a DRIVE2 search link — links
  only, nothing copied. infocar videos play from YouTube on demand, followed by the latest uploads of the make's (and its parent group's) official YouTube channel (`pnpm ingest:social`, `registry.social_posts`; titles, thumbnails and links only); community 3D models ([Sketchfab](https://sketchfab.com))
  open in a "3D view" modal, and [CarShow360](https://carshow360.net) 360° exterior/interior galleries (every generation/trim of the make/model, links only) in a "360° view" modal
- Result-card hero photo: served from our stored Wikimedia cache first (`/api/wiki/image`, year-aware Commons search; live Commons/Wikipedia lead image only as a fallback, then a per-kind placeholder); a "DB" / "Wiki live" label shows the source and an "Update photo" button re-fetches it (`?refresh=true`); the Wikipedia article text loads only when its section is opened
- Background layers on every page (button in the header, online only, session-only): car photos (default), a Google Maps
  view (the plate's region capital on a result page, else Ukraine), or a live YouTube stream — NASA ISS "Earth from space",
  street/traffic cams or a city view (low quality on purpose, selectable; disabled on data-saver/≤3G). Advanced search shows an OpenStreetMap view of the chosen region
- Auto news: recent Ukrainian/Russian/English auto-news headlines (infocar, eauto, autoua, novyny.live, Car and Driver, Motor1, Carscoops…) (links out, no article text) polled from RSS feeds listed in `scripts/news-sources.json` (`pnpm ingest:news`, `registry.news_items`) — a self-scrolling strip on the homepage, a 📰 News section on result cards (make+model, then make news; Ukrainian UI shows Ukrainian-language items only) and a desktop-only side panel that fades in on scroll; a `/news` archive page lists everything paged (10 per page) with outlet filter chips, date sort and title search, state kept in the URL
- Side widgets (desktop ≥ 1400 px, online, appear after the first scroll on a plate result): recent auto-news on the right; on the left recent [Bluesky](https://bsky.app) posts about the car (keyword search, links out) above the share price of the listed company behind the make ([Yahoo Finance](https://finance.yahoo.com) chart data, 1D/1M/1Y, proxied and cached by the API). The Social section also searches [Stack Exchange](https://mechanics.stackexchange.com) (Motor Vehicle Maintenance & Repair) and [Lemmy](https://lemmy.world) straight from the browser (keyless, links out); on screens ≥ 1760 px they appear as a second widget column beside Bluesky and the news
- Accounts (optional): **Sign in with Google** (button in the header; own session cookie, no third-party auth service), a **Features** page (extras opt-ins; hidden until a feature is built, nothing is charged), account deletion, an **admin** page (accounts + the features they asked for, and a **Statistics** tab with anonymous lookup/sign-in counts and PostHog analytics), **favorites/history sync** across devices (local IndexedDB stays the source of truth; capped at 100 / 200), and a **/settings** page (default layer, saved streams, background presets, up to 10 favorite labels) that follows the account. Admins are made directly in the DB. Everything account-related is online-only and is not precached by the PWA
- **Free test drive** (desktop only, online only): a promo banner beside the result card (a small 🎮 button on narrower desktops) opens a pseudo-3D racer in a modal — drive your car along a hilly road with traffic. The engine is ported from [javascript-racer](https://github.com/jakesgordon/javascript-racer) (MIT, Jake Gordon); the cars are renders of CC-BY/CC0 3D models (credited on the About page), the backdrops are the owner's photos, and the scenery and sound effects are generated in code, and a looped 8-bit background track (Pixabay Content License, credited on About) plays by default with its own on/off switch (the original's OutRun sprites and licensed music are not used). Car colour (starts as the registry colour) and body type (starts from the vehicle kind) are set from the car; scenery, backdrop, lanes, traffic and resolution start random on each opening; everything changes live; sound effects are off by default; the plate is printed on the car and a billboard; the settings are shareable as a link (`?section=race&tab=…`). A km counter shows the distance driven in the session. The game is also a standalone page, **Test drive** (`/race`, in the sidebar): no plate needed — a random famous car, with an example per car type (sedan, hatchback, SUV, …) to pick. The game is a lazy chunk (~10 KB gzip) fetched only after a confirmation and kept out of the PWA precache
- **Online races** (2026-12-13): the racer has a Multiplayer lobby (random names, generated avatars), challenge / accept or an invite link, a race on a shared seeded road with bumps, standings and rejoin, and practice races against a bot. Own WebSocket gateway `apps/api/src/race/` (`/api/race/ws`, Redis store + bus); plan and results in `docs/race-multiplayer-plan.md`
- **Estimated value** chip on the result card (`~ € X–Y`): Dutch new price (RDW) × a depreciation curve, plus a Ukrainian import-customs breakdown (duty, excise, VAT) in EUR/USD/UAH at [NBU](https://bank.gov.ua) rates (`GET /api/fx`). An estimate, never a market price; computed per request, no ingest of its own
- **Weight rankings**: heaviest / lightest models per vehicle group (passenger, truck, bus, motorcycle, trailer) on `/stats` and the homepage, and 🏋️ / 🪶 chips on the result card (`registry.stats_weight`, `pnpm db:refresh-weight-stats`)
- **Spec rankings**: highest / lowest passenger-car models by power, engine, height, length and fuel tank on `/stats` (`registry.stats_spec`, `pnpm db:refresh-spec-stats`)
- **Car generations** (Wikidata CC0 + Wikipedia): a chip like "XV40 · 2006–2011" on the card and the VIN page (`registry.model_generations`, `pnpm ingest:generations`), and a **Generation specs** section from Wikipedia (engines with power, drive and gearbox, gap dimensions where RDW has no row; `registry.model_spec_wiki`, `pnpm ingest:wikispecs`)
- Every /stats, /fuel and /safety section has a ❓ explanation with its sources; the collapse-all button shows on plate / VIN pages only
- **Copy all info / export** (clipboard, txt, md, csv, docx, pdf): the lookup plus RDW specs, VehiclesDB, the reviews catalog, the value breakdown with charts, and NBU rates
- Skeleton placeholders while the stats pages and homepage stats load; the About page lists every data source with its icon
- Cross-market and EU data (separate, removable blocks): [VehiclesDB](https://github.com/vehiclesdb/vehiclesdb) chips (CC BY 4.0; where the model is also sold, popularity, "also known as") and a collapsible **Specs** block from [RDW](https://opendata.rdw.nl) (CC0, "EU (NL) data": power, mass, dimensions, consumption, NL list price, fuel/colour mix as min/median/max), also shown on the VIN page as "typical for this model"; VIN decode fields are translated to UA/RU with the English original beside them
- Light/dark theme, AR plate scan (shareable `?section=ar` link), click the plate/VIN to copy it, plate and VIN photo search (VIN: on-device barcode, else self-hosted OCR; found VINs are outlined on the photo and listed as chips), VIN decode with an offline VIN-prefix fallback for cars NHTSA does not know (labelled "≈" fields), link previews for shared plate/VIN URLs
- Installable PWA with offline mode: recent results, history and favorites stay available without a connection; `/install` explains it
- Company news (Yahoo Finance) next to the share price, and passwordless email / Google / Telegram sign-in with a `/profile` page
- **Size & parking** section and a size-class chip (`?section=size&tab=schema|parking|garage|norms`): dimensions merged from RDW / Wikipedia / VIN, a to-scale drawing, parking-place and garage fit checks against the Ukrainian norms (ДБН, ПДР)
- **Semantic search** (no LLM, local embeddings): other text in the home search field (a car model, a topic, "Golf 100 тис гальма") returns the nearest catalog models, recalls (EU RDW, Canada), help pages and UK MOT "Common faults" cards from a pgvector index (`ai_chunks`, own Postgres image with pgvector; `pnpm ai:index`, `pnpm ai:golden`, `GET /api/search/semantic`); also a "Similar models" card and a "Search recalls" field on the model page, and an admin Vectors tab. Details: docs/features-reference.md "Semantic search"
- **Wanted (stolen) check** by plate or VIN from the National Police open data (`pnpm ingest:wanted`, `registry.wanted_vehicles`, `GET /api/wanted`); a red chip shows only when something is listed. Live data, not part of the seed CSVs
- **What's new** page (`/releases`): day-by-day change log in ua/ru/en, linked from the sidebar and the PWA update bar ("Update & see what's new"); a header bell shows a dot for unseen updates and a dropdown of the latest ones
- Result-card sections link to each other (row "jump" arrows, Specs group links, "?" explainers on header chips); the About page lists the features and every data source

- **WordPress plugin** for partner sites (`apps/wp-carsua`: plate / VIN check and brands-by-region blocks), demo at [wp.carsua.app](https://wp.carsua.app)
- **AI chat model routing**: Gemini and our own Gemma 4 model on the server (`AI_CHAT_MODE`, [docs/local-llm-plan.md](docs/local-llm-plan.md))
- **Voice**: speak into the search field and the AI chat (speech-to-text on our own server, `services/asr`, audio not kept), and listen to chat replies with the browser's voices
- **Partner portal** (`services/dotnet`, Blazor, [carsua.app/partners](https://carsua.app/partners)): API keys with higher limits on the public API and MCP, and a day-by-day usage chart
- **AI and models** page (`/ai`): every model and AI service, where it runs and which features use it
- **Fun cards** (`/fun-cards`): novelty documents with an always-on SPECIMEN mark; face picker, auto colour and photo background replacement run on the device
- **Container monitoring**: statuses and details on `/admin`, email alerts and `GET /readyz`
- **Car history and checks**: dated model recalls on the registration timeline, a check of the seller's mileage against Finnish inspection readings, and city / highway consumption (EPA)
- **US recalls and owner complaints** come from NHTSA bulk files in our own Postgres (`pnpm ingest:nhtsa-odi`, weekly); VIN decoding stays live
- **Ukrainian buses and trucks**: wiki photos, article text and curated family names («Еталон», «Дельфін»)
- **Atom feed** of new features and guides: `/feed.xml` (`?lang=ru`, `?lang=en`)

pnpm monorepo · Node 24 · React 19 + Vite 8 · NestJS 12 + Fastify · Drizzle + Postgres 18.

## Quick start

Prerequisites: **Node 24** (`>=24 <25`), **pnpm 12**, **Docker** running with 8 GB or more of memory. Nothing else: no key, no Python on the host
(the ALPR service has its own image), no env file to write by hand. Real data needs 40 GB or more of free disk.

```bash
pnpm install
pnpm setup:demo        # case 1: every Docker service + test data + all seed CSVs, minutes
# or
pnpm setup:real        # case 2: the same + the full real registry (20M+ plates), hours, safe to interrupt and re-run
pnpm dev:all           # web :5173 · api :3000 · admin :4200 · landing :4321
pnpm smoke:local       # checks that no route answers a 5xx (works without any key)
pnpm sync:real         # later, after case 2: new months, live feeds, re-downloaded external datasets (--dry-run shows the plan)
```

Both setups start Postgres, Redis, Mailpit, Loki + Vector, the Strapi CMS and the ALPR container (each group can be left out with
`--skip cms,alpr,asr,logs`), create the missing env files, migrate and load the data. Plate/VIN search, stats, sign-in by email code (printed in the API log
or in Mailpit) and every seeded dataset need no key; keys only switch on the extras listed under "Optional features" below. Details, flags,
the env and GitHub-secrets inventory and troubleshooting: **[docs/local-setup.md](docs/local-setup.md)**.

Search a seeded plate (`ВЕ7116АА` or its Latin spelling `BE7116AA`), a multi-registration plate (`КА0001АА`), or a real 17-char VIN.

### What the data steps load

`ingest:all` runs `ingest:full` (the registry, hours) and `ingest:ratings:csv` (all seed CSVs in `scripts/seed-data/`, minutes,
no scraping) concurrently, then `db:refresh-derived`. The seed CSVs fill: Euro NCAP / JNCAP / C-NCAP / KNCAP / IIHS ratings,
EPA + EEA fuel economy, infocar / ITC / Mezha / e-drive / TopGear / press reviews, infocar + Honda + YouTube videos, Sketchfab 3D
models, CarShow360 galleries, Winner Imports stock, Wikimedia hero photos, VehiclesDB, RDW specs + recalls, Transport Canada
recalls (+ NLLB recall translations), Open EV Data, UK MOT common faults, Wikidata generations + brand origin, Wikipedia
spec tables, VIN WMI prefixes, model plants, auto news + brand YouTube posts, stolen-car history (stolen.in.ua) and the DTP
road-safety tables. Per-command details: [docs/commands-reference.md](docs/commands-reference.md).

Not seeded on purpose (live feeds, run on a schedule on the VPS, see [docs/SCHEDULE.md](docs/SCHEDULE.md)): `ingest:wanted` (National Police
wanted vehicles), `ingest:wanted-plates` (Garpun), `ingest:auctions` (SETAM), `ingest:prozorro`, `ingest:auction-proceedings` (debtors register, reasons for SETAM lots), `ingest:news`, `ingest:social`,
`ingest:dtp:patrol`, `ingest:rdw-recalls`, `ingest:ca-recalls`, `ingest:nhtsa-odi`. `pnpm setup:demo` runs the light keyless ones once; `pnpm sync:real` runs all of them (and the external datasets), or run any by hand to fill its card locally.
Also not seeded: `registry.missed_lookups` (user telemetry), `stats_*` (rebuilt by `db:refresh-derived`) and `app.*` (accounts).

Manual alternative (the five rating loads only, no other seed data):

```bash
pnpm ingest:full && pnpm ingest:euroncap:csv && pnpm ingest:jncap:csv && pnpm ingest:cncap:csv && pnpm ingest:kncap:csv && pnpm ingest:iihs:csv
```

`ingest:full` chains three steps — see [scripts/src/ingest-full.ts](scripts/src/ingest-full.ts)
and [docs/plan-done.md](docs/plan-done.md)'s "2026 plate removal" section for what each does and why:

1. `pnpm ingest` — every CKAN year (2013-2026), largest datasets take minutes each
2. Downloads and ingests an archived pre-redaction 2026 snapshot (government order
   №67/ОД stripped plates from the live 2026 export from May 2026 — plates are present for 2013 – 29 April 2026; this restores them
   for the months it covers). Best-effort: skipped with a warning if that source
   is temporarily unreachable, the run isn't failed by it.
3. `pnpm ingest -- --backfill-plates` — reconstructs plates for the rest of the
   2026 rows by cross-referencing VIN + registration date across the full history

For a faster real-data taste without the full run, ingest a single year, optionally capped:

```bash
pnpm ingest -- --year 2024 --limit 100000
```

## Database objects

`pnpm db:migrate` creates everything — `registry.registrations` (full history),
`registry.euroncap_ratings`/`jncap_ratings`/`cncap_ratings`/`kncap_ratings`/`iihs_ratings`
(one plain table per scraped crash-test source — NHTSA has only a cache, it's
proxied live instead), `registry.ingested_resources` (idempotency
bookkeeping), the static `registry.plate_regions` lookup (populated by the
migration itself, no separate step), and every materialized view
(`current_registration` + ten `stats_by_*` rollups — all created `WITH NO
DATA`, i.e. empty until refreshed). **You don't need a separate refresh
step for a clean setup**: `db:seed`, `ingest`/`ingest:full`, and each
`ingest:*:csv` command refresh everything they touch as the last step of
their own run — the Quick start commands above are the complete recipe.

User-writable account data lives in its own **`app` schema** (`users`, `auth_identities`, `sessions`,
`user_features`, `user_saved_entries`, `user_settings`, `usage_events`, `shared_photos` for the private photo links; migrations `0034`–`0038`, `0088`–`0091`), separate from the derived, re-ingestable `registry` — `db:seed` and the ingests never touch it.
To make someone an admin (they must have signed in once):
`UPDATE app.users SET role = 'admin' WHERE email = 'you@gmail.com';`

A standalone refresh is only needed when you add data to an **already-seeded**
DB outside those commands:

- **Added a new `stats_by_*` materialized view** (a new
  `packages/db/migrations/NNNN_*.sql`, same shape as
  `0002_stats_rollups.sql`/`0004_stats_by_brand.sql`, + a line in
  `refreshStats()` in `packages/db/src/client.ts`) — `pnpm db:migrate` creates
  it empty; re-running the hours-long `ingest:full` just to populate it would
  be wasteful, so run `pnpm db:refresh-stats` instead. It rebuilds
  `current_registration` and every `stats_by_*` view from whatever's already
  in `registrations`, touching no source data — seconds, not hours.
- **Updated crash-test rating data** (`pnpm ingest:euroncap`/`ingest:jncap`/
  `ingest:cncap`/`ingest:kncap`/`ingest:iihs` picked up new/changed assessments) — each
  `registry.*_ratings` table is a plain table, written directly by that
  scraper's own upsert, so nothing needs refreshing; just re-run the matching
  `pnpm export:*:csv` afterward so the committed
  `scripts/seed-data/*-ratings.csv.gz` snapshot stays current for the next
  zero-scrape setup (see the `ingest:*:csv` commands above).

## Optional features (API keys)

Everything above (plate/VIN search) works with zero external keys. These
features are optional add-ons, each gated on its own key in `apps/api/.env` —
absent, the app runs fine and that one feature just answers "unavailable":

| Feature                          | Env var                                                                              | Get a free key at                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Find a plate by photo/camera     | `PLATE_RECOGNIZER_CLOUD_TOKEN`                                                       | [platerecognizer.com](https://platerecognizer.com)                                                                                                                     |
| "What it might look like" photos | `PIXABAY_API_KEY`                                                                    | [pixabay.com/api/docs](https://pixabay.com/api/docs/)                                                                                                                  |
| Sign in with Google              | `GOOGLE_CLIENT_ID`                                                                   | [console.cloud.google.com](https://console.cloud.google.com/apis/credentials)                                                                                          |
| Sign in with Telegram            | `TELEGRAM_BOT_TOKEN` + `TELEGRAM_BOT_USERNAME`                                       | [@BotFather](https://t.me/BotFather) (`/newbot`, then `/setdomain`, https only)                                                                                        |
| Email sign-in (code + link)      | `MAIL_TRANSPORT` (+ `RESEND_API_KEY` or `SMTP_URL`), `MAIL_FROM`, `AUTH_SECRET`      | [resend.com](https://resend.com) (3k mails/month free) · Brevo, Postmark, SES via SMTP                                                                                 |
| Bot check on "send code"         | `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`                                        | [dash.cloudflare.com → Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) (free)                                                                          |
| Own-model plate recognition      | `ALPR_LOCAL_URL` (+ `ALPR_API_KEY`)                                                  | no account: `pnpm alpr:build && pnpm alpr:up` (see "Self-hosted ALPR" below)                                                                                           |
| Shared photo links               | `SHARES_R2_ENDPOINT` + `SHARES_R2_ACCESS_KEY_ID` + `SHARES_R2_SECRET_ACCESS_KEY`     | Cloudflare R2 private bucket (needs `ALPR_LOCAL_URL` too, for the face blur); docs/deploy.md                                                                           |
| Admin live analytics             | `POSTHOG_PERSONAL_API_KEY` + `POSTHOG_PROJECT_ID`                                    | [posthog.com](https://posthog.com) → personal API key, scope `query:read`                                                                                              |
| Admin edge traffic (Cloudflare)  | `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ZONE_ID`                                        | Cloudflare token with only Zone > Analytics > Read on the zone (GraphQL Analytics, free plan); production maps it from the `CF_ANALYTICS_TOKEN` + `CF_ZONE_ID` secrets |
| Error reporting (API / web)      | `ENABLE_TELEMETRY=true` + `SENTRY_DSN` / `VITE_ENABLE_TELEMETRY` + `VITE_SENTRY_DSN` | [sentry.io](https://sentry.io)                                                                                                                                         |
| AUTO.RIA fallback for old plates | `RIA_CHECK_ENABLED=true`                                                             | no key (unofficial endpoint, 5 calls / 90 s per IP, so off by default)                                                                                                 |
| Contact form inbox               | `CONTACT_TO` (or `MAIL_REPLY_TO`)                                                    | any mailbox; neither set = the form is disabled                                                                                                                        |

Add whichever you want to `apps/api/.env` (see `apps/api/.env.example`), then
restart `pnpm dev` — both are read once at process start, so editing `.env`
alone while the dev server is already running has no effect.

Google sign-in needs an OAuth client of type **Web application** (no client secret is used): add
`http://localhost:5173` and `http://localhost:3000` as Authorized JavaScript origins (redirect URIs stay empty / unused),
put the client id in `GOOGLE_CLIENT_ID`, and — while the consent screen is in Testing — add your Google account as a
test user. Without the id the sign-in popover just says it is not configured.

One more optional add-on lives in the web app: `VITE_GOOGLE_MAPS_EMBED_KEY` in
`apps/web/.env` (see `apps/web/.env.example`) switches the "Nearby services" map
from a keyless Google Maps embed to the official Embed API. Vite reads it at
build/dev start, so restart `pnpm dev` after changing it.

Production-only API settings: `PUBLIC_SITE_URL` (real origin — used by link previews, `/sitemap.xml` and `/robots.txt`) and
`TRUST_PROXY=true` (only behind Caddy/Cloudflare, so per-IP rate limits see the client IP). Deploy checklist: `PLAN.md` "Deploy-time
security checklist".

### Environment reference

Every variable the app reads (API, web build, landing, CMS, scripts), its default and what happens without it, plus every GitHub secret and variable with its scope: [docs/local-setup.md](docs/local-setup.md) "Env inventory". The API variables are validated in [apps/api/src/env.ts](apps/api/src/env.ts); a bad value stops the boot. Bold = required in production.

### Cloudflare analytics token (optional, admin card)

Shows daily requests, cache share and unique IPs on the admin Statistics tab (GraphQL Analytics, free plan). Unique visitors are counted by IP at the edge, so bots and API clients are included; PostHog counts browsers, expect the Cloudflare number to be several times higher.

1. Cloudflare dashboard → Manage account → **Account API tokens** → Create Token → Custom token. One policy: scope **Specified Domains → carsua.app**, permission **Zone Analytics: Read** (group "Analytics & Logs"), nothing else. Expiry 1 year; no IP filter.
2. Zone ID: Domains → carsua.app → Overview → right sidebar, "API" (the **Zone** ID, not the Account ID).
3. Local: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ZONE_ID` in `apps/api/.env`. Production: add the GitHub environment secret `CF_ANALYTICS_TOKEN` (`CF_ZONE_ID` already exists and is reused), then re-run `deploy-api`. The existing `CF_API_TOKEN` is a different token, do not overwrite it.

Unset = the card says "not connected" and the API makes no calls. Answers are cached 10 minutes.

### Self-hosted ALPR (optional)

`pnpm alpr:build && pnpm alpr:up` runs `services/alpr` (FastAPI + `fast-alpr` ONNX, CPU-only; plate reading, VIN OCR via RapidOCR,
face blur `/anonymize` with a committed YuNet model) on `:8088`. Set `ALPR_LOCAL_URL=http://localhost:8088` in `apps/api/.env`
(the dev compose file runs without a key; to test auth set the same `ALPR_API_KEY` in its `environment:` and in `apps/api/.env`). Without it the local recognize route answers 503.
The image build downloads the non-committed model weights (photo-guess towers, plate detector, plate OCR) and checks each against a sha256 in `services/alpr/car_models.lock.json`; a mismatch fails the build, and the running container needs no network. A `fast-alpr` pip bump may need that lock re-pinned (see [docs/features-reference.md](docs/features-reference.md), "Model files, one pinned fetch").

### Production setup from scratch

Server, Cloudflare, R2 backups, GitHub Environment, first deploy, DB restore, cron jobs and shared-photo bucket: [docs/deploy.md](docs/deploy.md)
(follow "Where to get what" then "First-time setup (in this order)"). Roles and sign-in set-up: [docs/logins.md](docs/logins.md).

## Offline / PWA

The app is an installable PWA (`vite-plugin-pwa`). The service worker is only
generated by a production build — test it with `pnpm build` and then serve the
built web app through the API, not with `pnpm dev` — `pnpm preview:prod` builds and does exactly that (port 3000, stop `pnpm dev` first). Saved results live in
IndexedDB (200 plates / 200 VINs, 30 days; favorites never expire) and are
marked out of date via `GET /api/stats/version` after a re-ingest. The region map also has a raion level (passenger cars by
registration address, data to the end of 2025; raion codes from [Zenodo](https://zenodo.org/records/18863103), CC BY 4.0).

## Testing through a Cloudflare tunnel

`pnpm tunnel` does it all: `db:up` + `db:migrate`, `pnpm build`, a `cloudflared` quick tunnel, the API serving the built SPA with
`PUBLIC_SITE_URL` set to the tunnel URL (and `TRUST_PROXY=true`), smoke checks through the public URL, then prints the manual steps
for _that_ URL. Needs [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
(`winget install --id Cloudflare.cloudflared`) and a free port 3000 (stop `pnpm dev`). Flags: `--skip-build`, `--no-db`, `--port`,
`--hostname dev.example.com` (named tunnel with a stable URL; needs `CLOUDFLARE_TUNNEL_TOKEN`).

Manual afterwards (a quick-tunnel URL changes every run): add the URL to the Google OAuth client's **Authorized JavaScript origins**
(Cloud Console → Credentials), BotFather `/setdomain` → the tunnel host (one domain per bot — restore the real one after), and the
host to the Turnstile widget's hostnames.

## Workspace

| Package           |                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared` | plate normalization, regions, Zod schemas                                                                                                                                                                                                                                                                                                                                                                                   |
| `packages/db`     | Drizzle schema + client + SQL migrator                                                                                                                                                                                                                                                                                                                                                                                      |
| `packages/ai`     | local multilingual-e5-small embedder (`embed()`), used by the semantic search index                                                                                                                                                                                                                                                                                                                                         |
| `apps/api`        | NestJS + Fastify — plate/VIN/safety-ratings endpoints, auth + paid-feature opt-ins, Swagger, SPA host + meta injection                                                                                                                                                                                                                                                                                                      |
| `apps/web`        | Vite + React + React Router                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/admin-ng`   | Angular operations admin (`/admin-ng/`)                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/admin-vue`  | Vue content admin (`/admin-vue/`)                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/console`    | Next.js admin console (`console.carsua.app`)                                                                                                                                                                                                                                                                                                                                                                                |
| `apps/cms`        | Strapi CMS for articles and data stories                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/landing`    | Astro data stories site (`data.carsua.app`)                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/wp-carsua`  | WordPress partner plugin                                                                                                                                                                                                                                                                                                                                                                                                    |
| `services/alpr`   | Python plate / VIN photo recognition                                                                                                                                                                                                                                                                                                                                                                                        |
| `services/asr`    | Rust speech-to-text service (TinyASR) behind voice input                                                                                                                                                                                                                                                                                                                                                                    |
| `services/dotnet` | .NET 10 / Blazor partner portal (`/partners`)                                                                                                                                                                                                                                                                                                                                                                               |
| `scripts`         | `seed.ts`, `ingest.ts`, `ingest-full.ts`, `refresh-stats.ts`, `euroncap.ts`/`jncap.ts`/`cncap.ts`/`kncap.ts`/`iihs.ts` (crash-test rating scrapers), `infocar.ts`/`edrive.ts`/`press.ts`/`topgear.ts`/`sketchfab.ts`/`carshow360.ts` (review, owner-post, 3D-model and 360°-gallery catalogs — links + facts only), `news.ts`/`social.ts` (RSS auto-news and brand YouTube-channel feeds — links + facts only, no CSV seed) |

See [CLAUDE.md](CLAUDE.md) for conventions and [PLAN.md](PLAN.md) for the roadmap.

## Security and testing

- **Tests:** `pnpm test` (Vitest unit), `pnpm test:int` (API integration against a dedicated `carplates_test` Postgres, runs in CI), `pnpm e2e` (Playwright), property-based fuzz tests (random seed weekly), `pnpm lint:arch` (import cycles and package borders), `pnpm test:mutation` (local mutation testing), coverage to SonarQube Cloud.
- **Pentest:** `pnpm pentest` runs 11 scripted probes plus a ZAP active scan against a throwaway local stack; ZAP baseline also runs weekly in GitHub CI
  ([docs/pentest-lab.md](docs/pentest-lab.md)). Localhost only, never the live site.
- **Supply chain and images:** Trivy image scans, ESLint injection rules, sandboxed third-party embeds, signed provenance + SBOM for released images,
  verified weekly and before deploy.
- **Host:** monthly Lynis + docker-bench audit on the VPS (not in CI).
- **Twelve-Factor** status per factor: [docs/twelve-factor.md](docs/twelve-factor.md). Everything above, with threat model and steps:
  [docs/security-wiki.md](docs/security-wiki.md), [docs/security-checklist.md](docs/security-checklist.md), [SECURITY.md](SECURITY.md).

## Scripts

`pnpm setup:demo · setup:real · sync:real · dev:all · smoke:local · local:down` (new machine, [docs/local-setup.md](docs/local-setup.md)) ·
`pnpm dev · preview:prod · build · lint · type-check · test · test:int · test:coverage · pentest · pentest:zap · format` ·
`pnpm db:up · db:down · db:reset · db:migrate · db:seed · db:refresh-stats · db:refresh-weight-stats · db:refresh-spec-stats · db:refresh-origin-stats · ingest · ingest:full` ·
`pnpm ingest:euroncap · ingest:euroncap:csv · export:euroncap:csv` ·
`pnpm ingest:jncap · ingest:jncap:csv · export:jncap:csv` ·
`pnpm ingest:cncap · ingest:cncap:csv · export:cncap:csv` ·
`pnpm ingest:kncap · ingest:kncap:csv · export:kncap:csv` ·
`pnpm ingest:iihs · ingest:iihs:csv · export:iihs:csv` ·
`pnpm ingest:fuel · ingest:fuel:csv · export:fuel:csv · db:refresh-fuel-stats` ·
`pnpm ingest:infocar · ingest:infocar:csv · export:infocar:csv` (+ `:videos` variants) ·
`pnpm ingest:edrive · ingest:edrive:csv · export:edrive:csv` ·
`pnpm ingest:press · ingest:press:csv · export:press:csv` (~10 min cold, 1 req/s) ·
`pnpm ingest:topgear · ingest:topgear:csv · export:topgear:csv` (~20–25 min cold, 1 req/s) ·
`pnpm ingest:news` (RSS auto-news; feeds in `scripts/news-sources.json`; `--source`, `--dry-run`, `--list`; no CSV seed — schedule it) ·
`pnpm ingest:social` (brand + parent-group YouTube channel uploads from public RSS feeds, no key; `--channel`, `--dry-run`, `--list`; no CSV seed — schedule it, see [docs/SCHEDULE.md](docs/SCHEDULE.md)) ·
`pnpm ingest:sketchfab · ingest:sketchfab:csv · export:sketchfab:csv` ·
`pnpm ingest:carshow360 · ingest:carshow360:csv · export:carshow360:csv` (sitemap only; `--enrich`, `--retry-failed`) ·
`pnpm ingest:vehiclesdb · ingest:vehiclesdb:csv · export:vehiclesdb:csv · db:refresh-vdb-stats · db:refresh-derived` (VehiclesDB cross-market catalog, CC BY 4.0; `db:refresh-derived` rebuilds the fuel/safety/markets rollups) ·
`pnpm ingest:ratings:csv · ingest:all` ·
`pnpm --filter scripts build:kind-images` (re-encode `apps/web/assets-src/kind/*.jpg` → `public/kind/*.{avif,webp}`) ·
`pnpm --filter scripts build:logo-images` (re-encode gitignored originals `apps/web/assets-src/kind/logos/*.png` → `public/logos/*.webp`, max 700px; WebP only — AVIF fringes under `mix-blend-multiply`)

## License

MIT

### Email sign-in locally

All sign-in methods (email, Google, Telegram), linking, sudo mode and admin promotion: [docs/logins.md](docs/logins.md).

Email sign-in works out of the box: with the default `MAIL_TRANSPORT=log` the code and magic link are printed in the API log.
The optional monthly "what's new" mail (opt-in on `/profile`) is off unless `DIGEST_ENABLED=true`; preview it at `/api/dev/emails/digest` and send yourself a test from the admin Users tab. `MAIL_FROM_NEWS` sets a separate sender.
To see real HTML mails run `docker compose -f infra/docker-compose.yml up -d mailpit`, set `MAIL_TRANSPORT=smtp` and open
<http://localhost:8025>. Template previews (dev only): <http://localhost:3000/api/dev/emails>. For the magic link to open the
Vite app set `PUBLIC_SITE_URL=http://localhost:5173`. Production refuses to boot without `AUTH_SECRET` (≥ 32 chars), a real
`PUBLIC_SITE_URL` and `MAIL_TRANSPORT=smtp|resend`; send from a subdomain (`mail.carsua.app`) with SPF + DKIM from the provider and a DMARC record.
The `/contact` form mails `CONTACT_TO` (a private inbox, never shown on the site) through the same transport; it falls back to `MAIL_REPLY_TO`, and with neither set the form is disabled. Anonymous senders confirm their address with an emailed code, so locally read it from the API log or Mailpit. Locally set it with `MAIL_TRANSPORT=smtp` (Mailpit) or `log` (prints to the API log).
