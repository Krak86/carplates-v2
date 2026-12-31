/**
 * Case 1 of docs/local-setup.md: a working local copy with TEST data, ready in minutes and without any key.
 *
 *   pnpm setup:demo                       # Docker stack + env files + migrate + ~1000 synthetic plates + every committed seed CSV
 *   pnpm setup:demo --skip cms,alpr,asr,logs  # leave out optional Docker groups
 *   pnpm setup:demo --no-live             # no keyless live feeds (wanted, auctions, news, ...)
 *   pnpm setup:demo --no-ai               # no semantic-search index (downloads a ~120 MB model once)
 *   pnpm setup:demo --reload-csv          # load the seed CSVs even when real registry data is present
 *
 * Safe to repeat. When the registry already holds real data (millions of rows) it seeds nothing and loads no CSV.
 */
import { bootstrap, printNextSteps, runCli, runSources } from './local/bootstrap.js'
import { assertKnownFlags, hasFlag, listFlag, parseChoices } from './local/flags.js'
import { ROOT_DIR } from './local/paths.js'
import { readRegistry } from './local/registry-guard.js'
import { OPTIONAL_GROUPS } from './local/services.js'
import { demoFeeds } from './local/sources.js'

const argv = process.argv.slice(2)

await runCli('carsua.app local setup: demo data', async run => {
  assertKnownFlags(argv, ['--skip', '--no-live', '--no-ai', '--reload-csv'])
  const skip = new Set(parseChoices(listFlag(argv, '--skip'), OPTIONAL_GROUPS, '--skip'))
  const up = await bootstrap(run, { skip, minFreeGb: 5 })

  const registry = await readRegistry()
  if (registry.state === 'empty') {
    run.step({ name: 'Demo registry (~1000 synthetic plates)', command: 'pnpm db:seed', cwd: ROOT_DIR, fatal: true })
  } else {
    run.record(
      'Registry',
      'ok',
      registry.state === 'synthetic'
        ? `${String(registry.rows)} demo rows already there, kept`
        : `real data found (${String(registry.rows)} rows): nothing is seeded`
    )
  }

  if (registry.state !== 'real' || hasFlag(argv, '--reload-csv')) {
    run.step({
      name: 'Seed CSVs (ratings, fuel, recalls, catalogs, news, road safety, ...)',
      command: 'pnpm ingest:ratings:csv',
      cwd: ROOT_DIR,
      hint: 'Re-run `pnpm ingest:ratings:csv` to retry.'
    })
    run.step({ name: 'Derived rollups', command: 'pnpm db:refresh-derived', cwd: ROOT_DIR })
  } else {
    run.skip('Seed CSVs', 'real data present (use --reload-csv to load them anyway)')
  }

  if (hasFlag(argv, '--no-live')) run.skip('Live feeds', '--no-live')
  else runSources(run, demoFeeds())

  if (hasFlag(argv, '--no-ai')) run.skip('AI search index', '--no-ai')
  else run.step({ name: 'AI search index', command: 'pnpm ai:index', cwd: ROOT_DIR })

  printNextSteps(up, ['  pnpm setup:real    later: the full registry (20M+ plates, hours)'])
})
