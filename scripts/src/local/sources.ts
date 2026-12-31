import { JOBS, type JobName } from '../jobs.js'

/**
 * Every data command a local setup or `pnpm sync:real` may run besides the committed seed CSVs, in run order within its group.
 * `sources.test.ts` keeps it complete: a new root `ingest:*` script is either listed here or in `NOT_SYNCED` with a reason.
 */

export const SOURCE_GROUPS = ['registry', 'feeds', 'external', 'scrape'] as const
export type SourceGroup = (typeof SOURCE_GROUPS)[number]

export type Source = {
  id: string
  group: SourceGroup
  /** The root `package.json` script this entry stands for (checked by the drift test). */
  covers: string
  command: string
  cwd: 'root' | 'scripts'
  timeoutMin: number
  /** Rough minutes on a warm machine; only for `--dry-run` and the docs. */
  minutes: number
  /** Part of the light live-feed step of `setup:demo`. */
  demo?: boolean
  /** Root script that re-exports this source's seed CSV (`sync:real --export`). */
  exportScript?: string
  note?: string
}

type Extra = { minutes: number; demo?: boolean; exportScript?: string; note?: string }

/** A scheduled job (`jobs.ts`): its command and time limit are the ones the VPS cron uses. */
const job = (name: JobName, group: SourceGroup, covers: string, extra: Extra): Source => ({
  id: name,
  group,
  covers,
  command: JOBS[name].command,
  cwd: 'scripts',
  timeoutMin: JOBS[name].timeoutMin,
  ...extra
})

/** A root pnpm script; the time limit is generous (3x the estimate, at least 15 min) because a cold cache is slower. */
const script = (covers: string, group: SourceGroup, extra: Extra): Source => ({
  id: covers.replace(/^ingest:/, ''),
  group,
  covers,
  command: `pnpm ${covers}`,
  cwd: 'root',
  timeoutMin: Math.max(15, extra.minutes * 3),
  ...extra
})

export const SOURCES: readonly Source[] = [
  // The registry itself: every CKAN year + the pre-redaction 2026 snapshot + plate backfill. Hours on the first run, one API call when nothing is new.
  {
    id: 'registry',
    group: 'registry',
    covers: 'ingest:full',
    command: 'tsx src/ingest-full.ts --skip-derived',
    cwd: 'scripts',
    timeoutMin: JOBS.plates.timeoutMin,
    minutes: 5,
    note: 'hours on the first run, a no-op when no new month is out'
  },

  // Live feeds (the VPS cron jobs). `demo` ones are light (seconds to minutes) and keyless, so `setup:demo` runs them too.
  job('news', 'feeds', 'ingest:news', { minutes: 2, demo: true, exportScript: 'export:news:csv' }),
  job('social', 'feeds', 'ingest:social', { minutes: 5, demo: true, exportScript: 'export:social:csv' }),
  job('wanted', 'feeds', 'ingest:wanted', { minutes: 1, demo: true }),
  job('wanted-plates', 'feeds', 'ingest:wanted-plates', { minutes: 1, demo: true }),
  job('auctions', 'feeds', 'ingest:auctions', { minutes: 1, demo: true }),
  job('prozorro-auctions', 'feeds', 'ingest:prozorro', { minutes: 2, demo: true }),
  job('losses', 'feeds', 'ingest:losses', { minutes: 2, demo: true }),
  job('auction-proceedings', 'feeds', 'ingest:auction-proceedings', { minutes: 25, note: '~800 MB download' }),
  job('dream', 'feeds', 'ingest:dream', { minutes: 5 }),
  job('dtp-patrol', 'feeds', 'ingest:dtp:patrol', { minutes: 3, exportScript: 'export:dtp:csv' }),
  job('dtp-hazards', 'feeds', 'ingest:dtp', { minutes: 2, exportScript: 'export:dtp:csv' }),
  job('rdw-recalls', 'feeds', 'ingest:rdw-recalls', { minutes: 2, exportScript: 'export:rdw-recalls:csv' }),
  job('ca-recalls', 'feeds', 'ingest:ca-recalls', {
    minutes: 15,
    exportScript: 'export:ca-recalls:csv',
    note: '~200 MB download'
  }),
  job('nhtsa-odi', 'feeds', 'ingest:nhtsa-odi', { minutes: 5, note: '~400 MB download' }),
  job('theft-stats', 'feeds', 'db:refresh-theft-stats', { minutes: 10, note: 'after wanted; needs the registry' }),

  // Open datasets and APIs re-downloaded in full (no page crawling). Their seed CSVs already hold a recent copy.
  script('ingest:fuel', 'external', { minutes: 5, exportScript: 'export:fuel:csv', note: 'EPA + EEA' }),
  script('ingest:rdw', 'external', {
    minutes: 60,
    exportScript: 'export:rdw:csv',
    note: 'Dutch RDW open data, resumable'
  }),
  script('ingest:open-ev', 'external', { minutes: 2, exportScript: 'export:open-ev:csv' }),
  script('ingest:vehiclesdb', 'external', { minutes: 3, exportScript: 'export:vehiclesdb:csv' }),
  script('ingest:generations', 'external', { minutes: 15, exportScript: 'export:generations:csv', note: 'Wikidata' }),
  script('ingest:wikispecs', 'external', { minutes: 30, exportScript: 'export:wikispecs:csv', note: 'Wikipedia' }),
  script('ingest:wmi', 'external', { minutes: 5, exportScript: 'export:wmi:csv', note: 'NHTSA vPIC' }),
  script('ingest:brand-origin', 'external', { minutes: 3, exportScript: 'export:brand-origin:csv', note: 'Wikidata' }),
  script('ingest:brand-pronounce', 'external', {
    minutes: 6,
    exportScript: 'export:brand-pronounce:csv',
    note: 'Wikipedia leads'
  }),
  script('ingest:alarm-history', 'external', {
    minutes: 3,
    exportScript: 'export:alarm-history:csv',
    note: 'GitHub CSVs'
  }),
  script('ingest:winner360', 'external', { minutes: 1, exportScript: 'export:winner360:csv', note: 'one request' }),
  script('ingest:carshow360', 'external', { minutes: 1, exportScript: 'export:carshow360:csv', note: 'sitemap only' }),

  // Crawlers: page by page, 1 request/s, slow. Opt in with `--only scrape`; `--export` refreshes the committed seed CSVs afterwards.
  script('ingest:euroncap', 'scrape', { minutes: 30, exportScript: 'export:euroncap:csv' }),
  script('ingest:jncap', 'scrape', { minutes: 20, exportScript: 'export:jncap:csv' }),
  script('ingest:cncap', 'scrape', { minutes: 10, exportScript: 'export:cncap:csv' }),
  script('ingest:kncap', 'scrape', { minutes: 10, exportScript: 'export:kncap:csv' }),
  script('ingest:iihs', 'scrape', { minutes: 40, exportScript: 'export:iihs:csv' }),
  script('ingest:infocar', 'scrape', { minutes: 25, exportScript: 'export:infocar:csv' }),
  script('ingest:infocar:videos', 'scrape', { minutes: 180, exportScript: 'export:infocar:videos:csv' }),
  script('ingest:edrive', 'scrape', { minutes: 180, exportScript: 'export:edrive:csv' }),
  script('ingest:press', 'scrape', { minutes: 10, exportScript: 'export:press:csv' }),
  script('ingest:topgear', 'scrape', { minutes: 50, exportScript: 'export:topgear:csv' }),
  script('ingest:honda-videos', 'scrape', { minutes: 5, exportScript: 'export:honda-videos:csv' }),
  script('ingest:sketchfab', 'scrape', {
    minutes: 25,
    exportScript: 'export:sketchfab:csv',
    note: 'SKETCHFAB_TOKEN is optional (higher rate limit)'
  }),
  script('ingest:3dtuning', 'scrape', { minutes: 5, exportScript: 'export:3dtuning:csv' }),
  script('ingest:oem-links', 'scrape', { minutes: 10, exportScript: 'export:oem-links:csv' }),
  script('ingest:wiki-images', 'scrape', {
    minutes: 90,
    exportScript: 'export:wiki-images:csv',
    note: 'Wikimedia Commons, resumable'
  }),
  script('ingest:youtube-videos', 'scrape', {
    minutes: 30,
    exportScript: 'export:youtube-videos:csv',
    note: 'needs GOOGLE_API_KEY (YouTube Data API); warns and skips without it'
  }),
  script('ingest:wanted-history', 'scrape', {
    minutes: 10,
    exportScript: 'export:wanted-history:csv',
    note: 'stolen.in.ua, the last 2 months'
  })
]

/** One-off backfills for `sync:real --history`: the first load of the feeds that otherwise only read their newest days (docs/SCHEDULE.md). */
export const HISTORY_STEPS: readonly Source[] = [
  {
    id: 'auctions-history',
    group: 'feeds',
    covers: 'ingest:auctions',
    command: 'tsx src/auctions.ts --all',
    cwd: 'scripts',
    timeoutMin: 30,
    minutes: 2
  },
  {
    id: 'prozorro-history',
    group: 'feeds',
    covers: 'ingest:prozorro',
    command: 'tsx src/prozorro.ts --from 2017-04-01',
    cwd: 'scripts',
    timeoutMin: 240,
    minutes: 60
  },
  {
    id: 'dream-history',
    group: 'feeds',
    covers: 'ingest:dream',
    command: 'tsx src/ingest-dream.ts --full',
    cwd: 'scripts',
    timeoutMin: 60,
    minutes: 15
  }
]

/** Root `ingest:*` scripts that `sync:real` deliberately does not run, each with the reason. */
export const NOT_SYNCED: Readonly<Record<string, string>> = {
  ingest: 'one step of `ingest:full` (the registry entry runs the whole chain)',
  'ingest:all': 'the all-in-one setup command; `setup:real` replaces it',
  'ingest:wiki-paint': 'nightly photo-colour batch with a SegFormer model; VPS cron only',
  'ingest:wiki-candidates': 'nightly extra-photo batch with a SegFormer model; VPS cron only',
  'ingest:mot': 'needs the UK MOT ZIPs downloaded by hand (7-Zip); the seed CSV loads the result',
  'ingest:traficom': 'needs a CSV downloaded by hand into scripts/.data/traficom/raw; the seed CSV loads the result',
  'ingest:obfcm': 'needs a CSV downloaded by hand into scripts/.data/obfcm; the seed CSV loads the result',
  'ingest:model-plants': 'hand-curated CSV in the repo; `ingest:ratings:csv` loads it',
  'ingest:wikispecs:curated': 'hand-curated rows, part of the wikispecs seed',
  'ingest:rdw-recalls:translate':
    'machine-translation batch (NLLB model), a maintainer step; the translations ship in the seed CSVs',
  'ingest:ca-recalls:translate':
    'machine-translation batch (NLLB model), a maintainer step; the translations ship in the seed CSVs',
  'ingest:mot-reasons:translate':
    'machine-translation batch (NLLB model), a maintainer step; the translations ship in the seed CSVs'
}

export const sourcesOf = (group: SourceGroup): Source[] => SOURCES.filter(s => s.group === group)
export const demoFeeds = (): Source[] => SOURCES.filter(s => s.demo)
