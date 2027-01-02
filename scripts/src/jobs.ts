/** Scheduled ingest jobs (docs/SCHEDULE.md). The crontab (`infra/vps/ingest.cron`) only says WHEN; what runs and its time limit live here. */

export type Job = {
  /** Shell command, run from `scripts/` (the ingest image has `tsx` on PATH). */
  command: string
  /** Hard limit; the process group is killed past it and the run is logged `timeout`. */
  timeoutMin: number
}

export const JOBS = {
  news: { command: 'tsx src/news.ts', timeoutMin: 15 },
  social: { command: 'tsx src/social.ts', timeoutMin: 20 },
  wanted: { command: 'tsx src/wanted.ts', timeoutMin: 15 },
  // Garpun wanted plates (~20 k rows, seconds): after `wanted` (04:40); a skipped day loses resolved history like `wanted`.
  'wanted-plates': { command: 'tsx src/wanted-plates.ts', timeoutMin: 10 },
  // SETAM auction lots (newest 2 monthly CSVs, ~1 000 vehicle lots, seconds). Idempotent and nothing is lost on a skipped day (lots
  // are snapshots, a later run catches up); the first VPS run needs `--all` once for the history (docs/SCHEDULE.md).
  auctions: { command: 'tsx src/auctions.ts', timeoutMin: 15 },
  // Prozorro.Sale vehicle auctions (docs/prozorro-sale-auctions-plan.md): reads the feed from the newest stored change minus 1 day (~370 records a
  // day on average (1 400 on busy days), 4-14 requests, seconds). A skipped day is caught up by the next run; after an outage of weeks the cursor still resumes where it stopped.
  // The first VPS run needs the history once: `tsx src/prozorro.ts --from 2017-04-01` (docs/SCHEDULE.md).
  'prozorro-auctions': { command: 'tsx src/prozorro.ts', timeoutMin: 45 },
  // Debtors register (~800 MB ZIP, 11 M rows streamed once) -> debt category / issuer / bailiff office of each SETAM lot's proceeding. Only OPEN
  // proceedings are listed, so a lot is covered when a run happens while its proceeding is open: weekly. Upserts, never deletes.
  'auction-proceedings': { command: 'tsx src/auction-proceedings.ts', timeoutMin: 60 },
  // Theft rate per model (docs/data-insights-plan.md): wanted_vehicles (daily) against the registered fleet, joined through catalog_alias; a few
  // million rows read + ~100 000 wanted records, minutes. Weekly, Sunday after auction-proceedings; a registry ingest rebuilds it too (db:refresh-derived).
  'theft-stats': { command: 'tsx src/theft-stats.ts', timeoutMin: 30 },
  // Patrol Police road-crash XLSX (docs/road-safety-plan.md): a new NN.YYYY.xlsx appears monthly; a year is replaced in one transaction and a
  // run with nothing newer rewrites the same numbers. Hazardous-section CSVs (data.gov.ua) change about once a year. Re-export the seed CSVs
  // locally after a real change (pnpm export:dtp:csv).
  'dtp-patrol': { command: 'tsx src/dtp-patrol.ts', timeoutMin: 20 },
  'dtp-hazards': { command: 'tsx src/dtp.ts', timeoutMin: 20 },
  // Manual only (no cron entry): first load of the road-safety tables from the seed CSVs baked into the image (the only seed-data the
  // image carries, .dockerignore); insert-only, safe to repeat. Then the two jobs above keep them current.
  'dtp-seed': { command: 'tsx src/dtp-csv.ts', timeoutMin: 5 },
  // Manual only (no cron entry): first load of the open-data round 3 tables from the seed CSVs baked into the image (docs/REAL_WORLD_DATA_PLAN.md):
  // Traficom Finland fleet aggregates (registry.fi_vehicle_stats, ~1 MB gz) and EU OBFCM real-world fuel (registry.fuel_real_world, ~100 KB gz).
  // Upserts (ON CONFLICT DO UPDATE), safe to repeat; the VPS has no pnpm, so this is the VPS twin of ingest:traficom:csv / ingest:obfcm:csv.
  'traficom-seed': { command: 'tsx src/traficom.ts --from-csv seed-data/fi-vehicle-stats.csv.gz', timeoutMin: 10 },
  'obfcm-seed': { command: 'tsx src/obfcm.ts --from-csv seed-data/fuel-real-world.csv.gz', timeoutMin: 10 },
  // Manual only (no cron entry): upserts the committed EPA / EEA fuel reference CSV (~4 MB gz) — needed once after migration 0126 so
  // the city / highway columns get values; the VPS twin of ingest:fuel:csv.
  'fuel-seed': { command: 'tsx src/fuel-economy.ts --from-csv seed-data/fuel-economy.csv.gz', timeoutMin: 20 },
  // Manual only (no cron entry): loads the committed wiki-images CSV (~2 MB gz, baked into the image) into the already filled
  // registry.wiki_image after photos were fetched locally, so the VPS makes no Wikimedia requests. `--keep-ok`: a photo the live API
  // stored is never replaced by a `not_found` row. Safe to repeat; the VPS twin of ingest:wiki-images:csv.
  'wiki-images-seed': {
    command: 'tsx src/wiki-images.ts --from-csv seed-data/wiki-images.csv.gz --keep-ok',
    timeoutMin: 20
  },
  // Manual only (no cron entry): load the committed generation chains and Wikipedia specs after they were scraped and reviewed locally.
  // Each REPLACES its whole table (registry.model_generations / model_spec_wiki; nothing else writes them), so run generations first.
  'generations-seed': {
    command: 'tsx src/generations.ts --from-csv seed-data/model-generations.csv.gz',
    timeoutMin: 5
  },
  'wikispecs-seed': { command: 'tsx src/wikispecs.ts --from-csv seed-data/wikispecs.csv.gz', timeoutMin: 5 },
  // Manual only (no cron entry), safe after every deploy: loads the 3dtuning / oem-links / alarm-history seed CSVs (baked into the image) into
  // the tables that are still EMPTY; a table with rows is skipped.
  'seed-if-empty': { command: 'tsx src/seed-if-empty.ts', timeoutMin: 5 },
  // Manual only (no cron entry yet): downloads the MIT siren dataset CSVs from GitHub and replaces registry.alarm_history_daily in one transaction
  // (the seed CSV is not in the image). Run once after the migration 0098 deploy; a daily refresh cron is not built.
  'alarm-history': { command: 'tsx src/ingest-alarm-history.ts', timeoutMin: 10 },
  // Daily (04:50): pages russianwarship.rip /statistics (~1,700 daily records) into registry.war_losses_daily (upsert, safe to repeat). The API itself
  // fetches only /statistics/latest every 6 h, so run this once by hand after the migration 0100 deploy; the cron repairs gaps and shows on /data-status.
  losses: { command: 'tsx src/ingest-losses.ts', timeoutMin: 10 },
  // Daily (05:10): DREAM recovery projects (dream.gov.ua public API) into registry.dream_projects. Incremental (only projects changed since the newest stored one);
  // run `ingest:dream --full` once by hand after the migration 0102 deploy (~16,000 calls, about 15 min).
  dream: { command: 'tsx src/ingest-dream.ts', timeoutMin: 30 },
  // Brand pronunciation (docs/brand-pronounce-plan.md): ~110 catalog makes x 3 Wikipedia leads (+ Wikidata sitelinks), 0.4 s apart = about 6 min uncached; replaces the rows of
  // every catalog make in one transaction, so a failed run keeps the previous ones. Monthly is plenty (leads rarely change); overrides CSV ships in the image.
  'brand-pronounce': { command: 'tsx src/ingest-brand-pronounce.ts', timeoutMin: 30 },
  // Wikipedia photo colour filter (docs/wiki-recolor-plan.md): nightly batch of 1 500 photos, most-registered models first, `--rps 1` (the Commons
  // rate limit; measured 2.6 s per photo = about 65 min, timeout 120). Resumable: only never-scanned or older-`algo` photos are picked, so the backlog (~22 000 files) was cleared
  // by a local scan + `pg_dump` restore on 2026-11-08 and nightly runs only handle new / algo-bumped photos (near no-ops). Also deletes orphaned paint rows. Needs the SegFormer model (~15 MB, cached in scripts/.data/wiki-paint/hf-cache = the ingest-data mount).
  'wiki-paint': { command: 'tsx src/wiki-paint.ts --limit 1500 --rps 1', timeoutMin: 120 },
  // Extra Commons photos per model (docs/wiki-recolor-plan.md step 7: colour-matched hero + photo strip): nightly batch of 80 models, most-registered first, `--rps 1`
  // (up to 20 photos analysed per model, about 50 s each model = about 70 min, timeout 100). Resumable: a model is skipped once recorded in wiki_image_candidate_scan at the current paint algo.
  // Shares the SegFormer model cache with wiki-paint. Candidates store no mask (colour only).
  'wiki-candidates': { command: 'tsx src/wiki-candidates.ts --limit 80 --rps 1', timeoutMin: 100 },
  // Recall registers that refresh themselves (no seed CSV involved): RDW campaigns are upserted by reference code (seconds, the model links are
  // replaced wholesale), Transport Canada replaces both tables after a ~200 MB download (`--refresh`: never trust a cached copy). The seed CSVs
  // are still re-exported by hand (`pnpm export:rdw-recalls:csv`, `export:ca-recalls:csv`) after review.
  'rdw-recalls': { command: 'tsx src/rdw-recalls.ts', timeoutMin: 20 },
  'ca-recalls': { command: 'tsx src/ca-recalls.ts --refresh', timeoutMin: 45 },
  // NHTSA recalls + owner complaints from the ODI bulk files (~400 MB download, streamed): replaces the three nhtsa_* tables in one
  // transaction, so a failed run keeps the previous snapshot. The files change daily, the content slowly: weekly.
  'nhtsa-odi': { command: 'tsx src/nhtsa-odi.ts', timeoutMin: 60 },
  // Real work ~monthly (new CKAN month; ~2-3 h, a first load on an empty ingested_resources ~6 h); other runs no-op after one
  // API call (ingest-full.ts). /archive = /opt/carsua/archive on the host.
  plates: { command: 'tsx src/ingest-full.ts --archive /archive', timeoutMin: 720 },
  // Manual only (no cron entry): rebuilds registry.stats_region_facet (regional fleet = the road-safety per-100k map, /stats map modes) when
  // a `plates` run has not (the table is empty until the first refreshDerived); a single transaction-sized aggregate over current_registration.
  'region-facet': { command: 'tsx src/region-facet-stats.ts', timeoutMin: 60 },
  // Manual only (no cron entry): rebuilds registry.stats_raion (the raion level of the /stats map; also reloads geo.raion and the KOATUU
  // crosswalk) when a `plates` run has not: after a new crosswalk, or to pick up newer road hazards and auction lots.
  'raion-stats': { command: 'tsx src/raion-stats.ts', timeoutMin: 60 },
  // Manual only (no cron entry): rebuilds registry.stats_region_brand (the biggest brand per region: `/stats?logos=1` map markers) when a
  // `plates` run has not (empty until the first refreshDerived; the API then answers `{"regions":[]}` and the map shows no logos).
  'region-brand': { command: 'tsx src/region-brand-stats.ts', timeoutMin: 60 },
  // Manual only (no cron entry): `run-ingest.sh catalog` rebuilds the catalog_* tables (15-25 min on the real registry; the tables are
  // replaced in one transaction at the end, so a timeout leaves the previous catalog intact), e.g. after changing catalog-overrides.csv.
  catalog: { command: 'tsx src/catalog-build.ts', timeoutMin: 60 },
  // Manual only (no cron entry; docs/ai-chat-plan.md section 4): rebuilds the vector index app.ai_chunks from the ai-corpus markdown (baked into the
  // image). Hash-based: only new or changed chunks are embedded (local model; the 60 help chunks take about 5 s once the weights are cached in
  // scripts/.cache/models = the `ingest-cache` mount on the VPS, so the deploy uid can write it). Run after the corpus changes and as a deploy step; touches no registry.* table.
  'ai-index': { command: 'tsx src/ai-index.ts', timeoutMin: 30 },
  // Manual only (no cron entry): queued from the admin UI (registry.job_requests, infra/vps/run-queued-job.sh); rebuilds every derived rollup in turn
  // (derived-refresh.ts). No full run has been timed on the real registry: catalog alone takes 15-25 min, so 120 min is a generous guess; tighten after the first run.
  'derived-refresh': { command: 'tsx src/refresh-derived.ts', timeoutMin: 120 }
} as const satisfies Record<string, Job>

export type JobName = keyof typeof JOBS

export function isJobName(name: string): name is JobName {
  return Object.hasOwn(JOBS, name)
}

/** Env var holding a job's healthchecks.io ping URL: `plates` -> `HC_PING_PLATES`. */
export function pingEnvVar(job: string): string {
  return `HC_PING_${job.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`
}
