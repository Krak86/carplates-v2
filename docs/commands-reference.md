# Commands reference (ingest / data / ALPR)

Moved out of CLAUDE.md to save tokens each session. Read the relevant section only; grep, don't read whole.

## Ratings (safety / fuel)

```bash
pnpm ingest:euroncap   # scrape/refresh Euro NCAP ratings (no public API — see PLAN.md)
pnpm ingest:euroncap:csv   # load real Euro NCAP ratings from the committed CSV — seconds, no scraping
pnpm export:euroncap:csv   # re-dump the DB table to that CSV — run after every real re-scrape
pnpm ingest:jncap      # scrape/refresh JNCAP (Japan, NASVA) ratings (no public API — see PLAN.md)
pnpm ingest:jncap:csv  # load real JNCAP ratings from the committed CSV — seconds, no scraping
pnpm export:jncap:csv  # re-dump the DB table to that CSV — run after every real re-scrape
pnpm ingest:cncap      # ingest C-NCAP (China, CATARC) ratings via its own JSON API — see PLAN.md
pnpm ingest:cncap:csv  # load real C-NCAP ratings from the committed CSV — seconds, no fetching
pnpm export:cncap:csv  # re-dump the DB table to that CSV — run after every real re-ingest
pnpm ingest:kncap      # ingest KNCAP (Korea, MOLIT/KoROAD) ratings via its own JSON API — see PLAN.md
pnpm ingest:kncap:csv  # load real KNCAP ratings from the committed CSV — seconds, no fetching
pnpm export:kncap:csv  # re-dump the DB table to that CSV — run after every real re-ingest
pnpm ingest:iihs       # scrape/refresh IIHS (US, insurance-industry-funded) ratings — see PLAN.md
pnpm ingest:iihs:csv   # load real IIHS ratings from the committed CSV — seconds, no scraping
pnpm export:iihs:csv   # re-dump the DB table to that CSV — run after every real re-scrape
pnpm export:model-families:csv   # review CSV of ZAZ/Daewoo raw (brand, model) → modelFamily() family → scripts/.data/model-families.csv (not seeded)
pnpm report:upfitters   # СКС / АП upfitter coverage: model codes by car count, mapped to a base car (UPFITTER_MODELS) or not, mapped %; --top N, --all. Read-only
pnpm ingest:fuel      # fuel/CO2 reference data: EPA (fueleconomy.gov zip) + EEA (DiscoData SQL API, 2010+, grouped
                       # server-side) -> registry.fuel_economy; --only epa|eea, --dry-run, --refresh. See PLAN.md
pnpm ingest:fuel:csv  # load the committed fuel CSV (4 MB gz) — seconds, no downloads
pnpm export:fuel:csv  # re-dump the table to that CSV — run after every real re-ingest
                       # VPS: commit the CSV, let deploy-ingest finish, then `bash run-ingest.sh fuel-seed` (docs/deploy.md)
```

## Reviews, videos, 3D / 360°, news

```bash
pnpm ingest:infocar   # crawl infocar.ua's brand/model/version catalog (both trees, ~25 min cold, 1 req/s, robots-aware,
                       # HTML cached in scripts/.data/infocar/) -> registry.infocar_versions; --brand kia, --limit N,
                       # --dry-run, --refresh. Links + facts only. See PLAN.md "Car reviews"
pnpm ingest:infocar:csv  # load the committed infocar CSV (85 KB gz) — seconds, no crawling
pnpm export:infocar:csv  # re-dump the table to that CSV — run after every real re-crawl
pnpm ingest:infocar:videos  # crawl infocar.ua's /video/ listings per brand (1 req/s, ~10 s/page, a few hours cold, robots-aware,
                       # HTML cached in scripts/.data/infocar/) -> registry.car_videos (YouTube links + facts only);
                       # --brand toyota, --limit N, --dry-run, --refresh. See PLAN.md "Car reviews"
pnpm ingest:infocar:videos:csv  # load the committed videos CSV (185 KB gz) — seconds, no crawling
pnpm export:infocar:videos:csv  # re-dump the table to that CSV — run after every real re-crawl
pnpm ingest:edrive    # e-drive.com.ua owner posts per make/model/generation (its own JSON API, 1 req/s, ≥1 call per
                       # generation: hours cold) -> registry.owner_posts; --brand kia --model ceed, --limit N, --max-pages N,
                       # --dry-run. Links + facts only
pnpm ingest:edrive:csv   # load the committed e-drive posts CSV — seconds, no crawling
pnpm export:edrive:csv   # re-dump the table to that CSV — run after every real re-crawl
pnpm ingest:sketchfab  # Sketchfab Data API search per infocar-catalog make/model (anonymous, 1 req/s, ~25 min cold, JSON
                       # cached in scripts/.data/sketchfab/) -> registry.car_models_3d (embeddable 3D car models, facts + links
                       # only; shown as the "🧊 3D view" chip/modal on result cards); --brand kia --model ceed, --limit N,
                       # --dry-run, --refresh. Needs ingest:infocar(:csv) first
pnpm ingest:sketchfab:csv   # load the committed Sketchfab CSV — seconds, no searching
pnpm export:sketchfab:csv   # re-dump the table to that CSV — run after every real re-crawl
pnpm ingest:carshow360  # carshow360.net 360° galleries from its gallery sitemap (1-2 requests, no page crawl) -> registry.car_models_360
                       # (shown as the "🔄 360° view" chip/modal on result cards, every generation/trim as a chip); --add-url <gallery url>,
                       # --enrich (slow title fetch, 5 s apart, backs off), --retry-failed (ONLY ids in scripts/.data/carshow360/failed.json,
                       # where every 5xx/52x/timeout is logged), --dry-run
pnpm ingest:carshow360:csv   # load the committed carshow360 CSV (24 KB gz) — seconds, no fetching
pnpm export:carshow360:csv   # re-dump the table to that CSV — run after every real re-ingest
pnpm ingest:winner360  # Winner Imports (stock.winner.ua) dealer-stock interior 360° panoramas: ONE request to its public JSON endpoint -> registry.winner_360
                       # (the "Alt. interior" tab of the 360° modal, viewer = Winner's own /360.php?photo_recid= page, embedded); live inventory, so each run
                       # replaces the set (rows that left the stock are deleted); --dry-run. No CSV seed — re-run on demand
pnpm ingest:topgear   # TopGear UK editorial reviews (topgear.com/car-reviews/<make>/<model>, sitemap -> ~1,040 pages, 1 req/s, ~20-25 min cold,
                       # robots-aware, HTML cached in scripts/.data/topgear/) -> registry.topgear_reviews; --brand kia (TopGear make
                       # slug), --limit N, --dry-run, --refresh. Score + link + meta blurb only. See PLAN.md "Step 2c"
pnpm ingest:topgear:csv   # load the committed TopGear CSV (71 KB gz) — seconds, no crawling
pnpm export:topgear:csv   # re-dump the table to that CSV — run after every real re-crawl
pnpm ingest:news      # poll the RSS feeds listed in scripts/news-sources.json (edit that file to add/disable feeds; rows of a disabled feed are deleted on the next run; `onlyCategories`/`excludeUrls` filter
                       # whole-site feeds by category / link regex) -> registry.news_items, tagged brand/model/year from the headline, robots.txt-checked; idempotent,
                       # run on demand or from a scheduler (every ~6 h); --source id, --dry-run, --list. See PLAN.md "Step 2d"
pnpm ingest:social    # brand + parent-group YouTube channel uploads from each channel's public RSS feed (no key, no quota, 54 channels = 50 makes + 4 groups, 1 req/s ≈ 1 min)
                       # -> registry.social_posts; channels are SOCIAL_CHANNELS in packages/shared/src/socialChannels.ts (shown in the "Videos" section of result cards, under the infocar model videos
                       # "Official channel" strip; GET /api/social?brand=; prints each feed's real channel title next to the configured name — a mismatch = wrong id);
                       # --channel audi|group:gm, --dry-run, --list. Run daily like ingest:news
pnpm ingest:press     # itc.ua + mezha.ua "test drive" tag listings (Ukrainian listing paged until empty; each article's hreflang
                       # editions fetched too: itc uk+ru, mezha uk+en; ~310 articles, ~10 min cold, 1 req/s, robots-aware, HTML cached
                       # in scripts/.data/press/) -> registry.press_reviews (link + title + blurb per language; brand found in the
                       # titles/tags, model matched at lookup); --source itc|mezha, --limit N, --dry-run, --refresh. Needs ingest:infocar(:csv)
pnpm ingest:press:csv  # load the committed press CSV — seconds, no crawling
pnpm export:press:csv  # re-dump the table to that CSV — run after every real re-crawl
```

## Wikimedia photos, YouTube fallback

```bash
pnpm ingest:wiki-images  # pre-warm registry.wiki_image (Wikimedia hero photos, metadata only; hotlinked): per model ONE Commons title
pnpm ingest:wiki-candidates  # extra Commons photos per model (colour only, no masks) for the colour-matched hero + strip; most-registered first, resumable (wiki_image_candidate_scan). `--limit N --brand X --model X --per-model 20 --rps 1 --dry-run`; ~0.6 min per model. Nightly job `wiki-candidates` (01:45, 80 models)
                       # search + batched imageinfo (50/req) + English lead-image fallback; models >= --min-cars (default 1000),
                       # most cars first, resumable; --brand kia, --limit N, --rps 1|2, --dry-run, --refresh. Every failed request
                       # (429/5xx/timeout) is listed in scripts/.data/wiki-images/failed.json; --retry-failed [--all] replays them
                       # --aliased: only models with a packages/shared wikiAliases.ts alias (VAZ 21104 -> VAZ-2110, ZAZ T13110 -> Sens,
                       # Mercedes "E 270 CDI" -> E-Class ...), any size, redone even if stored not_found; add new rules there
                       # --all-kinds: trucks etc. too (default: passenger cars only), e.g. --all-kinds --brand краз --min-cars 1;
                       # --brand X also takes "X <model>" brands (registry rows like "краз 63221"); stored not_found needs --retry-not-found
pnpm ingest:wiki-images:csv  # load the committed wiki-images CSV (112k rows, seconds)
pnpm export:wiki-images:csv  # re-dump ok + not_found rows to that CSV — run after every real pre-warm
pnpm wiki-images:coverage    # photo coverage by tier, by group and weighted by registered cars
                             # (the result-card hero reads this table via GET /api/wiki/image; article text = GET /api/wiki, fetched only when the section is opened)
pnpm ingest:youtube-videos   # YouTube Data API fallback for models infocar has NO video for -> registry.youtube_videos (links + facts;
                       # needs GOOGLE_API_KEY in apps/api/.env). Staged like wiki-images: gap models only, most cars first, --min-cars
                       # (default 1000), resumable (registry.youtube_model_runs), stops at --daily-units (default 9000 of the 10,000/day
                       # quota, Pacific day) or on quotaExceeded — re-run daily. --list (gap list + days estimate, no API calls),
                       # --brand/--model, --limit N, --dry-run, --refresh. See PLAN.md "Step 2a"
pnpm ingest:youtube-videos:csv   # load the committed YouTube videos CSV — seconds, no API calls (partial seed from 2026-10-06: 881 videos / 110 models)
pnpm export:youtube-videos:csv   # re-dump the table to that CSV — run after every real run
```

## ua-export.com research report (dev only)

Local research aid for `docs/bus-families-plan.md`: which model codes and family names lack wiki photos. Nothing from the site goes into the DB or the app.

```bash
pnpm report:ua-export --top 80  # registry count + wiki_image status per site product -> console + scripts/.data/ua-export/report.csv (gitignored)
                                # read-only SQL; uncached pages are crawled at 0.5 rps (1075 URLs, ~36 min, resumable).
                                # --limit N = first N URLs (overwrites report.csv). Never run two crawls at once
```

## GIS: KOATUU -> raion crosswalk (`docs/gis-plan.md`)

```bash
pnpm --filter @carplates/scripts build:koatuu-raion  # rewrites scripts/seed-data/koatuu-raion.csv.gz + prints coverage from
                                # current_registration (read-only SQL); downloads the code lists into scripts/.data/koatuu-raion/ once
                                # renamed settlements: scripts/src/koatuu-raion-hand-list.ts (add only codifier-checked entries)
```

## VehiclesDB, derived rollups, bundles

```bash
pnpm ingest:vehiclesdb   # VehiclesDB (CC BY 4.0) make/model catalog: download dist/vehicles.csv -> registry.vdb_models (markets + popularity
                       # decile; result-card chips via GET /api/vdb); --dry-run, --refresh. See DATASETS_PLAN.md
pnpm ingest:vehiclesdb:csv   # load the committed VehiclesDB CSV (305 KB gz) — seconds, no download (part of ingest:ratings:csv)
pnpm export:vehiclesdb:csv   # re-dump the table to that CSV — run after every real re-ingest
pnpm ingest:rdw   # RDW (Dutch register, CC0) specs -> registry.rdw_specs: min/median/max power, capacity, unladen+gross mass, CO2, top speed, towing, seats, doors, dimensions per make/model/year, aggregated
                  # server-side by RDW's SODA API (one joined query per make, cached in scripts/.data/rdw/; ~1 h cold). Flags: --make SKODA,
                  # --min-vehicles N (default 50), --dry-run, --refresh. Result-card "Specs" block via GET /api/rdw.
                  # Also fills price_by_fuel (migration 0050) for the value panel's per-fuel table; a new aggregate column needs --refresh (~1 h) + export:rdw:csv
pnpm ingest:dtp:csv  /  export:dtp:csv   # seed-data/dtp-*.csv.gz (road-safety tables; part of ingest:ratings:csv). On the VPS: `run-ingest.sh dtp-seed`
pnpm ingest:rdw:csv   # load the committed RDW seed (seed-data/rdw-specs.csv.gz) — seconds, no download (part of ingest:ratings:csv)
pnpm export:rdw:csv   # re-dump the table to that CSV — run after every real re-ingest
pnpm ingest:rdw-recalls   # RDW recall campaigns (CC0) -> registry.rdw_recalls + rdw_recall_models; ~21k small rows read page by page (seconds). --dry-run. Block "Recalls" via GET /api/rdw/recalls
pnpm ingest:rdw-recalls:csv   # load the committed seed (seed-data/rdw-recalls.csv.gz) — part of ingest:ratings:csv
pnpm export:rdw-recalls:csv   # re-dump both tables to that CSV — run after every real re-ingest
pnpm ingest:open-ev   # Open EV Data (MIT) -> registry.open_ev; one ~130 KB JSON, 118 variants (seconds). --dry-run. Block "Electric" via GET /api/ev
pnpm ingest:open-ev:csv   # load the committed seed (seed-data/open-ev.csv.gz) — part of ingest:ratings:csv
pnpm export:open-ev:csv   # re-dump the table to that CSV — run after every real re-ingest
pnpm ingest:mot --dir <folder with the DVSA ZIPs>   # UK MOT (DVSA anonymised results, OGL v3) -> registry.mot_*: streams dft_test_result_<Y>.zip + dft_test_item_<Y>.zip (+ lookup.zip), or the 2024+ dft_test_{result,item}_extracts_<Y>.zip (+ loose dft_item_group/detail_extract.csv) of every year >= 2019 found in the folder
                  # (default ~/Downloads/UK_MOT; needs 7-Zip for the Zip64 2024+ ZIPs; older Deflate64 ones also work with Info-ZIP `unzip` (Git for Windows) or Windows tar.exe). Raw tests are never stored: only counts per make/model/model year/mileage band.
                  # ~12 min for three years and ~1.6 GB of RAM. Flags: --merge (ADD the run's years onto the tables instead of replacing them; refuses a year already pooled — see features-reference "Adding a year"), --years 2022,2023, --dry-run (aggregate + print sizes, no DB write), --reuse-aggregate (load scripts/.data/mot/aggregate.json again), --refresh-census.
                  # pnpm 12 forwards a literal `--`: put no `--` before the flags. Download: https://data.dft.gov.uk/anonymised-mot-test/test_data/dft_test_result_<Y>.zip, …/dft_test_item_<Y>.zip, …/anonymised-mot-test/lookup.zip. Block "Common faults" via GET /api/mot. Replaces all six mot_* tables.
pnpm ingest:mot:csv   # load the committed seed (seed-data/mot.csv.gz) — seconds, no ZIPs (part of ingest:ratings:csv)
pnpm export:mot:csv   # re-dump the tables to that CSV — run after every real re-ingest
pnpm ingest:ca-recalls   # Transport Canada recalls (OGL) with NO US twin -> registry.ca_recalls + ca_recall_models; downloads ~200 MB CSV + NHTSA flat file (cached in scripts/.data/ca-recalls/), ~10 s. --dry-run, --refresh. Block "Recalls" via GET /api/ca/recalls
pnpm ingest:nhtsa-odi   # NHTSA recalls + owner complaints (public domain, ODI bulk ZIPs ~400 MB, cached in scripts/.data/nhtsa-odi/) -> registry.nhtsa_recalls + nhtsa_recall_models + nhtsa_complaint_stats; ~2 min, ~1.1 GB peak. --dry-run, --dir <folder with the ZIPs>, --force. Blocks "Recalls" via GET /api/nhtsa/*
pnpm ingest:wanted   # National Police wanted-vehicles feed (data.gov.ua, CC BY, ~36 MB) -> registry.wanted_vehicles; upserts, marks records that left the feed as resolved (= history), so run it daily. --dry-run, --file <json>. Block "Wanted" via GET /api/wanted
pnpm ingest:auctions   # SETAM auction lots of seized property (data.gov.ua, CC BY) -> registry.auction_lots (cars / trucks only, plate / VIN / make parsed from the title; winner never stored). Default = newest 2 monthly CSVs (daily job), --all = full backfill (~1 min), --files N, --dry-run, --file <csv>
pnpm ingest:wanted-history   # stolen.in.ua history backfill of FOUND cars (see WANTED_PLAN.md): --from YYYY-MM --to YYYY-MM (no range = last 2 months), --no-details (month cards only), --dry-run. 1 req/s, resumable (registry.wanted_scrape_ids)
pnpm ingest:wanted-history:csv   # load the committed seed (seed-data/wanted-history{,-ids,-pages}.csv.gz) instead of re-scraping stolen.in.ua (hours)
pnpm export:wanted-history:csv   # re-dump the scraped rows + resume tables to those CSVs - run after every real backfill
pnpm ingest:generations   # car generations (Wikidata + Wikipedia) for the top 300 registry models -> registry.model_generations; ~10 min, cached in scripts/.data/generations/. --limit N, --only "brand model", --dry-run (prints table + coverage), --refresh. Chip via GET /api/generations
pnpm ingest:generations:csv   # load the committed seed (seed-data/model-generations.csv.gz) — part of ingest:ratings:csv. On the VPS: `run-ingest.sh generations-seed`, then `wikispecs-seed`
pnpm export:generations:csv   # re-dump the table to that CSV — run after every real re-ingest
pnpm ingest:brand-origin   # vehicle origin (ORIGIN_PLAN.md): Wikidata (CC0) brand country / founded / HQ / ownership -> registry.brand_origin_period + brand_ownership, keyed on brandSlug(); cached in scripts/.data/brand-origin/. --report (no write), --dry-run, --refresh, --top N, --show skoda,volvo. Overrides: scripts/src/brand-origin-overrides.ts
pnpm ingest:brand-pronounce   # brand pronunciation (docs/brand-pronounce-plan.md): Wikipedia en/uk/ru lead wikitext + scripts/src/brand-pronounce-overrides.csv -> registry.brand_pronunciation for every catalog make; cached in scripts/.data/brand-pronounce/; --dry-run / --refresh. Probe: pnpm --filter @carplates/scripts brand-pronounce:probe [--list].
pnpm ingest:brand-pronounce:csv   # load the committed seed (seed-data/brand-pronunciation.csv.gz; replaces the table) — part of ingest:ratings:csv
pnpm export:brand-pronounce:csv   # re-dump the table to that CSV — run after every real re-ingest or overrides edit
pnpm ingest:brand-origin:csv   # load the committed seed (seed-data/brand-origin.csv.gz + brand-ownership.csv.gz; replaces both tables) — part of ingest:ratings:csv
pnpm export:brand-origin:csv   # re-dump both tables to those CSVs — run after every real re-ingest
pnpm ingest:wmi   # VIN world-manufacturer identifiers (NHTSA vPIC) -> registry.wmi_prefix; ~2.7k calls cached in scripts/.data/wmi/ (resumable; NHTSA 403s a throttled IP after a few hundred calls, use a VPN or wait). --dry-run, --refresh. vPIC lacks many non-US WMIs (TMB, JTD, XTA): the API falls back to packages/shared/src/wmi.ts
pnpm ingest:wmi:csv   # load the committed seed (seed-data/wmi.csv.gz; replaces the table) — part of ingest:ratings:csv
pnpm ingest:3dtuning   # 3DTuning car pages (public sitemap, cached in scripts/.data/tuning3d/) -> registry.tuning_links for "Customize in 3D". --dry-run, --refresh, --match-report [--top N] (match rate of our catalog against the pages, read-only)
pnpm fetch:zakon-font   # download the ZAKON typeface (Zakon-Regular/Bold.otf, mincult.gov.ua) into apps/web/public/fonts/zakon/ (gitignored); idempotent, --force; CI runs it before the web build (`deploy-web.yml`), so prod has the font
pnpm ingest:oem-links   # official OEM configurator links (Morgan, Lucid, Koenigsegg, Aston Martin, Lamborghini) -> registry.oem_links; `pnpm ingest:oem-links:csv` loads the committed seed
bash infra/vps/run-ingest.sh seed-if-empty   # VPS: loads the 3dtuning / oem-links / alarm-history seed CSVs into EMPTY tables only (also runs on deploy)
pnpm ingest:3dtuning:csv   # load the committed seed (seed-data/3dtuning-links.csv.gz; replaces the table) - part of ingest:ratings:csv; `pnpm export:3dtuning:csv` rewrites it
pnpm ingest:model-plants   # hand-curated model plants (scripts/seed-data/model-plants.csv, a Wikipedia source per row) -> registry.model_plant; validates, replaces the table, --dry-run. Edit the CSV by hand; part of ingest:ratings:csv. No export command (the CSV is the seed)
pnpm export:wmi:csv   # re-dump the table to that CSV — run after every real re-ingest
pnpm ingest:wikispecs   # Wikipedia spec catalogue (stage K: dimensions, drive, engines with power) for every row of model_generations -> registry.model_spec_wiki; en -> ru -> uk -> de -> home edition per block, dimensions NULL where RDW has the model; ~1 h cold, cached in scripts/.data/wikispecs/ (resumable). --limit N models, --only "make_key model_key", --dry-run (coverage table), --refresh. Title pins: scripts/src/wikispecs-overrides.csv
pnpm ingest:wikispecs:csv   # load the committed seed (seed-data/wikispecs.csv.gz) — part of ingest:ratings:csv
pnpm export:wikispecs:csv   # re-dump the table to that CSV — run after every real re-ingest
pnpm ingest:ca-recalls:csv   # load the committed seed (seed-data/ca-recalls.csv.gz) — part of ingest:ratings:csv
pnpm export:ca-recalls:csv   # re-dump both tables to that CSV — run after every real re-ingest
pnpm ingest:news:csv  /  export:news:csv  # seed-data/news-items.csv.gz — feeds only hold the latest N items, so the accumulated history is worth keeping (part of ingest:ratings:csv)
pnpm ingest:social:csv  /  export:social:csv  # seed-data/social-posts.csv.gz — same, for the channel feeds (part of ingest:ratings:csv)
pnpm ingest:recall-texts:csv  /  export:recall-texts:csv  # seed-data/recall-texts.csv.gz — the NLLB translations of recall texts (GPU-hours to redo); load AFTER the recalls CSVs, last step of ingest:ratings:csv
                       # Not seeded on purpose: missed_lookups (user telemetry), stats_* (db:refresh-derived), registrations (ingest:full), app.* (accounts)
pnpm ingest:winner360:csv  /  export:winner360:csv  # seed-data/winner360.csv.gz — snapshot of the dealer stock for offline setup; a live ingest:winner360 replaces it (part of ingest:ratings:csv)
pnpm ai:check   # every AI model / engine pin vs its upstream (Hugging Face, GitHub, PyPI); report only, --out report.md; a failed lookup says "unknown". GITHUB_TOKEN avoids the anonymous GitHub limit, GEMINI_API_KEY adds the Gemini row. Weekly in CI: ai-models.yml keeps one issue
pnpm ai:index   # embed help / catalog / recall / mot docs into app.ai_chunks (pgvector); re-run after a corpus or dictionary change; on the VPS: bash /opt/carsua/compose/run-ingest.sh ai-index
pnpm ai:golden   # 34 golden semantic-search queries against the dev DB (scripts/src/ai-golden-set.ts)
pnpm ai:golden:export   # misses promoted in the admin Vectors triage queue, printed as paste-ready GOLDEN entries (read-only, never writes ai-golden-set.ts)
pnpm ai:bakeoff   # local chat model (LM Studio :1234) vs Gemini on 30 questions, needs pnpm dev; writes scripts/.cache/ai-chat-bakeoff/ (docs/local-llm-plan.md)
pnpm ai:bakeoff --tools # tool-calling test of the local model only (no Gemini), needs pnpm dev and LM Studio; writes <model>-tools.md there
bash llm-bench.sh prompts.jsonl   # on the VPS only: speed check of the local model, infra/vps/llm-bench.sh (copy steps: docs/local-llm-plan.md, session 2)
pnpm ingest:mot-reasons:translate   # UK MOT reasons without a hand-written label -> packages/shared/src/motReasonLabels.generated.ts. --import . builds it from the owner-reviewed scripts/mot-reasons-{en,ru,uk}.tsv (no model, no DB); --export-en f.tsv writes the English side; with no flag it translates the missing codes with local NLLB (weak for Ukrainian), --dump f.md --limit N previews. Then pnpm format + build shared, reindex with ai:index
pnpm ingest:rdw-recalls:translate   # local-model (NLLB, GPU) translation of recall texts -> rdw_recall_texts; resumable, --max-minutes N / --limit N --offset N / --make --model / --langs / --dump f.md. See DATASETS_PLAN "Stage D follow-up 2"
pnpm ingest --skip-refresh | --backfill-plates --if-pending   # load only (no current_registration/stats/derived refresh) | backfill only while a load left scripts/.data/backfill-pending.
                            # ingest/ingest:full refresh only when rows were inserted ("nothing new to load" otherwise); the VPS jobs are scripts/src/jobs.ts + SCHEDULE.md
pnpm db:refresh-vdb-stats   # rebuild registry.stats_vdb (the /stats "Markets" panel) from the registry + vdb_models
pnpm db:refresh-derived     # rebuild ALL rollups computed from current_registration: fuel-stats + safety-stats + vdb-stats
                            # (scripts/src/derived-refresh.ts — add new rollups of that kind there). `ingest` runs it itself
                            # after the registry refresh unless given --skip-derived; ingest:full refreshes once at its end;
                            # ingest:all skips it in ingest:full and runs it after the CSV loads. ingest:ratings:csv /
                            # ingest:vehiclesdb alone do NOT — run this after them
pnpm db:refresh-catalog     # rebuild registry.catalog_alias / catalog_model / catalog_make (migration 0081; passenger cars only) for /cars/:make/:model: every raw brand/model pair through catalogSlugs, the 'In Ukraine' rollup in one grouping-sets scan (about 3 min on the real DB; writes only the catalog_* tables); manual fixes in scripts/src/catalog-overrides.csv; part of db:refresh-derived
pnpm db:refresh-origin-stats # rebuild registry.stats_origin (passenger cars by model year, brand home country and VIN assembly country; migration 0076) for the /stats "Where cars come from" panel; part of db:refresh-derived. Re-run after ingest:brand-origin / ingest:wmi too
pnpm db:refresh-weight-stats # rebuild registry.stats_weight (heaviest/lightest models per vehicle group; migrations 0051-0053) from the registry
                             # + rdw_specs (scripts/src/weight-stats.ts); part of db:refresh-derived. Run after a registry or RDW ingest
pnpm db:refresh-spec-stats   # rebuild registry.stats_spec (highest/lowest power, engine, height, length, fuel tank; migration 0063) and registry.stats_distribution (fleet histograms of power, hp/tonne, engine size for the card percentile bars; migration 0070); part of db:refresh-derived
pnpm --filter scripts build:logo-images   # gitignored apps/web/assets-src/kind/logos/*.png -> public/logos/*.webp (max 700 px, q75); WebP only
pnpm db:refresh-fuel-stats   # rebuild registry.stats_fuel (the /fuel page rollup) from the registry + fuel_economy;
                             # run after any registry ingest or ingest:fuel (ingest:all does it last)
pnpm ingest:ratings:csv   # db:migrate, then all five *:csv rating loads + the fuel, RDW, infocar, infocar-videos, e-drive, sketchfab, carshow360, topgear, press and wiki-images CSVs concurrently — each writes
                          # its own table only, doesn't touch registrations
pnpm ingest:all        # db:migrate, then ingest:full + ingest:ratings:csv concurrently — each writes a
                       # disjoint table (registrations/current_registration/stats_by_* vs. one ratings/fuel_economy
                       # table apiece) — then db:refresh-derived (fuel/safety/vdb rollups), which needs both finished
```

## ALPR (self-hosted plate recognition)

```bash
pnpm alpr:build     # build the self-hosted ALPR (own-model plate recognition) Docker image
pnpm alpr:up        # run it on :8088 (sets ALPR_LOCAL_URL=http://localhost:8088 in apps/api/.env to use it)
pnpm alpr:down      # stop it
pnpm asr:build      # build the speech-to-text service (services/asr, Rust; runs its cargo tests)
pnpm asr:up         # run it on :8089 (asr:down stops it)
pnpm asr:test       # black-box limits + one synthetic clip per language (needs asr:build)
pnpm asr:record     # record the phrases of the quality check; asr:bench measures text, time and memory
node services/alpr/scripts/eval.mjs   # run services/alpr/eval/images/* through the running container → eval/results.json (+ recall if eval/labels.csv)
node services/alpr/scripts/eval.mjs --shrink   # same, but photos re-encoded like the web's shrinkImage → results.shrink.json + reads that differ (SHRINK_MAX / SHRINK_Q override); don't run while the app is in use
                              # (gitignored photos; rebuild with alpr:build after editing services/alpr/)
```

`services/alpr/` = FastAPI + `fast-alpr` (ONNX, CPU-only, MIT). Also serves `POST /recognize/vin` (RapidOCR lines + boxes; API ranks
them with `extractVins` in `packages/shared/src/vin-read.ts`, WMI table in `packages/shared/src/wmi.ts`) — see docs/plan-done.md
"VIN photo search" and PLAN.md "Own ALPR model".

## Speech service (voice input, `docs/voice-plan.md`)

```bash
pnpm asr:build      # build the image (compiles Rust, runs its tests, downloads the pinned models)
pnpm asr:up         # run it on 127.0.0.1:8089
pnpm asr:down       # stop it
curl --data-binary @clip.wav "http://127.0.0.1:8089/transcribe?lang=uk"   # uk | ru | en; 16 kHz mono 16-bit WAV
ffmpeg -i clip.m4a -ar 16000 -ac 1 -c:a pcm_s16le clip.wav                # convert a recording to that format
```

## MCP endpoint (local test)

With `pnpm dev` running (the corpus must be indexed for `search_knowledge`, `pnpm ai:index`):

```
npx @modelcontextprotocol/inspector --cli http://localhost:3000/api/mcp --transport http --method tools/list
npx @modelcontextprotocol/inspector --cli http://localhost:3000/api/mcp --transport http --method tools/call --tool-name registry_stats --tool-arg topic=monthly
claude mcp add --transport http carsua-local http://localhost:3000/api/mcp
curl -s -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' localhost:3000/api/mcp -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

`MCP_ENABLED=false` answers 404. Remove the local connector with `claude mcp remove carsua-local`. Tests: `pnpm --filter @carplates/api test src/mcp`.

## Load test

```bash
pnpm load-test --sample 5000 --out plates.txt   # needs DATABASE_URL: block-sample plates from current_registration
pnpm load-test --plates plates.txt              # stepped run (5/20/50/100 users, 60 s each); stops at p95 > 1 s or 1% 5xx; 429s are excluded
```

Run it against a **local** api started with `THROTTLE_DISABLED=true` (ignored in production). On the VPS: bundle with esbuild and run the `.mjs` in a `node:24-alpine` container against a throwaway api (`--base-url http://loadtest-api:3100 --allow-remote`). Procedure and measured results: `docs/deploy.md` "Load testing".

## New machine: one-command setup, real data, sync, smoke

Full guide, flags and the env inventory: [local-setup.md](local-setup.md). The commands (all Node/tsx, Docker for the services, no Python):

- `pnpm setup:demo [--skip cms,alpr,asr,logs] [--no-live] [--no-ai] [--reload-csv]`: case 1. Checks the host, starts Postgres, Redis, Mailpit, Loki + Vector, Strapi, ALPR and the speech service, creates missing env files (never touches an existing one), migrates, seeds ~1000 demo plates only into an empty registry, loads every seed CSV, the light keyless live feeds and the AI index. Real data present = nothing seeded, no CSV loaded.
- `pnpm setup:real [--skip …] [--no-ai] [--reload-csv]`: case 2, no scraping. Same services and env files, seed CSVs first, then `ingest:full` (hours, resumable), `db:refresh-derived`, AI index. Empties the registry only when it is provably the demo seed.
- `pnpm sync:real [--dry-run] [--only registry,feeds,external,scrape] [--all] [--history] [--export] [--no-ai]`: add-on to case 2; manifest `scripts/src/local/sources.ts` (a new root `ingest:*` script must be in it or in its `NOT_SYNCED` list).
- `pnpm dev:all` (web + api + admin + landing), `pnpm local:down` (stops the Docker services, keeps data), `pnpm smoke:local [--api url]` (every GET of the API's OpenAPI doc + service pings; fails on any 5xx except a typed 503).

## First-time setup with real data

Recommended: `pnpm install && pnpm setup:real && pnpm dev:all` (it wraps `db:up`, `db:migrate`, the seed CSVs and `ingest:full`). Without the wrapper: `pnpm install && pnpm db:up && pnpm ingest:all && pnpm dev` (hours, ~20 GB; `ingest:all` runs `db:migrate` itself). It loads the
registry plus **every** committed seed CSV (`ingest:ratings:csv`: ratings, fuel, reviews, videos, 3D/360, VehiclesDB, RDW, recalls, MOT,
generations, brand origin, WMI, model plants, news/social, wanted history, DTP, recall translations) and rebuilds the derived rollups. Each ingest
writes a disjoint table; the run only shrinks wall-clock once `scripts/.data/*.zip` is cached (a fresh clone is bottlenecked on the ~20 GB CKAN download).
Minimal variant (registry + the five crash-test sources only):
`pnpm install && pnpm db:up && pnpm db:migrate && pnpm ingest:full && pnpm ingest:euroncap:csv && pnpm ingest:jncap:csv && pnpm ingest:cncap:csv && pnpm ingest:kncap:csv && pnpm ingest:iihs:csv && pnpm dev`.

Afterwards, once by hand and optional, the live feeds that have no seed (the VPS cron runs them daily/monthly, see SCHEDULE.md):
`pnpm ingest:wanted`, `ingest:wanted-plates`, `ingest:auctions --all`, `ingest:prozorro`, `ingest:auction-proceedings [--dry-run --file x.zip]`, `ingest:news`, `ingest:social`, `ingest:dtp:patrol`,
`ingest:rdw-recalls`, `ingest:ca-recalls`. Env variables and API keys: [local-setup.md](local-setup.md) "Env inventory".

## WordPress plugin (`apps/wp-carsua`)

`pnpm local:wp` (repo root) builds the zip and runs it on a local copy of the demo site, http://localhost:9410 ([local-setup.md](local-setup.md) "Demo WordPress").

Own npm and Composer lockfiles, outside the pnpm workspace. Needs Node and Docker; no local PHP or Composer. Run inside `apps/wp-carsua`:

```bash
npm ci && npm run php:install   # JS + PHP dev tools
npm run check                   # JS/SCSS lint, build, PHPCS, PHPStan, PHPUnit (PHP 8.1)
npm run playground              # WordPress 7.2 on http://127.0.0.1:9400/carsua-check/ (run `npm run build` first)
npm run build && npm run zip    # dist/carsua.zip (what ships), unpacked to dist/unpacked/
npx playwright install chromium # once
npm run test:e2e                # Playground on :9401 with the unpacked zip and the carsua stub (after build + zip)
npm run i18n                    # .pot, update .po, compile .l10n.php
npm run php:audit               # composer audit (High/Critical fail); CI also runs the npm audit gate
```

`npm run playground` mounts `tests/playground/` as mu-plugins: every request to carsua.app is answered by a stub (demo page `/carsua-regions/`; `?carsua_stub=down` / `up` on any page imitates an outage).

## Quality / coverage

`pnpm export:contracts` rewrites `contracts/schemas/*.json` (JSON Schemas from the shared Zod schemas, list in `scripts/src/export-contracts.ts`). Run it after changing one of those schemas and commit the result; `pnpm test` fails when they are stale.

```bash
pnpm test:coverage   # all Vitest projects with v8 coverage; writes coverage/lcov.info (git-ignored) and prints a summary
pnpm test:int        # api Postgres integration project (*.int.test.ts); needs `pnpm db:up`, uses the dedicated DB carplates_test (TEST_DATABASE_URL overrides)
pnpm e2e             # Playwright smoke (e2e/): needs `pnpm build`, `pnpm db:up` and one-time `pnpm --filter @carplates/e2e install:browsers`; boots the built api on :3217 against carplates_test
pnpm e2e:a11y        # only the accessibility specs (axe, reflow, dialog focus; 130 runs); CI runs them in .github/workflows/a11y.yml
pnpm e2e:fast        # fast loop: chromium only, no retries; add a spec and a page, e.g. `pnpm e2e:fast a11y -g stats` or `pnpm e2e:fast reflow -g stats` (rebuild with `pnpm build` only after apps/web or packages changed)
pnpm e2e:report      # open the last Playwright HTML report
```

`pnpm lint:arch` checks import cycles and package borders (about 11 s). `pnpm test:mutation` changes `plate.ts` / `vin-read.ts` / `regions.ts` on purpose and reports changes no test notices (about 30 s, HTML report in `packages/shared/reports/mutation/`).

Fuzz tests (`*.fuzz.test.ts`, fast-check, in `packages/shared` and `apps/api`) already run inside `pnpm test` on a pinned seed. A longer local hunt (rebuild shared first, the api reads its `dist/`): `pnpm --filter @carplates/shared build && FUZZ_RUNS=50000 FUZZ_SEED=$RANDOM pnpm --filter @carplates/shared --filter @carplates/api test`. `FUZZ_RUNS=0` skips every fuzz suite. Details: `docs/features-reference.md` "Testing", `docs/pentest-lab.md` "After a change".

`e2e` reuses the `test:int` DB guard and seed (`e2e/scripts/start-server.ts`), then serves `apps/web/dist` from the api (NODE_ENV=development, throttle off). Port 3217 because 3100 is Loki. Specs import `test` from `e2e/fixtures/test.ts`, which injects the Caddyfile CSP (`infra/Caddyfile`) and exposes `problems` (console/page errors, CSP violations). Run one spec: `pnpm e2e --project=chromium search`. The api's NHTSA hosts point at a closed local port (fast 502, no network). In CI the `integration` job runs `pnpm build` + `pnpm e2e` with `E2E_SUITE=smoke` (26 runs, no a11y specs) after `test:int`, skipped on docs-only PRs (`infra/ci/e2e-needed.sh`); every run uploads the `playwright-report` artifact (HTML report + traces). The a11y specs run in `a11y.yml` (3 workers via `E2E_WORKERS`, which `playwright.config.ts` reads; `ci.yml` stays on 1) (PRs touching `apps/web`, `packages/shared` or `e2e`, weekly Monday, manual; not a required check, does not gate deploys). Neither is part of `pnpm test`.
`test:int` creates `carplates_test` if missing, migrates, loads the synthetic seed, and aborts unless the DB name is `carplates_test` with under 100k registrations. It is not part of `pnpm test`.

## Security checks

```bash
pnpm pentest         # 11 scripted probes + ZAP active scan against a throwaway DB and a localhost API (needs Docker; --skip-build reuses dist/)
pnpm pentest:zap     # only the ZAP part: baseline by default, --mode active for attack payloads (localhost only)
```

Details and the probe list: [pentest-lab.md](pentest-lab.md). CI runs the ZAP baseline weekly (`zap-baseline.yml`). The host audit (Lynis + docker-bench)
is `infra/vps/host-audit.sh`, a monthly cron on the VPS only (security-wiki step 25), not in CI.

CI runs the integration project in `.github/workflows/quality.yml` and sends the result to SonarQube Cloud (`sonar-project.properties`). Needs the repo secret `SONAR_TOKEN` (GitHub Actions only, never in an `.env`); Sonar's Automatic Analysis must be off.
