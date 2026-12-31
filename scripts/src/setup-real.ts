/**
 * Case 2 of docs/local-setup.md: REAL data, no scraping. Every committed seed CSV first (the app is useful within minutes),
 * then the whole vehicle registry from the data.gov.ua ZIPs (20M+ plates, hours, ~20 GB disk), then the derived rollups.
 *
 *   pnpm setup:real                       # Docker stack + env files + migrate + seed CSVs + full registry + derived + AI index
 *   pnpm setup:real --skip cms,alpr,asr,logs  # leave out optional Docker groups
 *   pnpm setup:real --no-ai               # no semantic-search index
 *   pnpm setup:real --reload-csv          # load the seed CSVs again even when real registry data is present
 *
 * Resumable: an interrupted run is simply started again (already ingested ZIPs are skipped via `registry.ingested_resources`,
 * downloaded ones are cached in scripts/.data). Only a table that is provably the demo seed is emptied; real rows never are.
 * Afterwards `pnpm sync:real` adds live feeds, newer months and re-downloaded external datasets.
 */
import { bootstrap, printNextSteps, runCli } from './local/bootstrap.js'
import { assertKnownFlags, hasFlag, listFlag, parseChoices } from './local/flags.js'
import { ROOT_DIR, SCRIPTS_DIR } from './local/paths.js'
import { clearSyntheticRegistry, readRegistry } from './local/registry-guard.js'
import { formatDuration } from './local/run-step.js'
import { OPTIONAL_GROUPS } from './local/services.js'
import { sourcesOf } from './local/sources.js'

const argv = process.argv.slice(2)
const startedAt = Date.now()

await runCli('carsua.app local setup: real data (no scraping)', async run => {
  assertKnownFlags(argv, ['--skip', '--no-ai', '--reload-csv'])
  const skip = new Set(parseChoices(listFlag(argv, '--skip'), OPTIONAL_GROUPS, '--skip'))
  const up = await bootstrap(run, { skip, minFreeGb: 40 })

  let registry = await readRegistry()
  if (registry.state === 'synthetic') {
    const removed = await clearSyntheticRegistry()
    run.record('Demo rows', 'ok', `${String(removed)} synthetic rows removed before the real ingest`)
    registry = await readRegistry()
  }

  // Seed CSVs first, so every ratings / recalls / catalog card works while the registry loads.
  if (registry.state !== 'real' || hasFlag(argv, '--reload-csv')) {
    run.step({
      name: 'Seed CSVs (ratings, fuel, recalls, catalogs, news, road safety, ...)',
      command: 'pnpm ingest:ratings:csv',
      cwd: ROOT_DIR,
      hint: 'Re-run `pnpm ingest:ratings:csv` to retry.'
    })
  } else {
    run.record(
      'Seed CSVs',
      'ok',
      `already loaded (registry has ${String(registry.rows)} rows; --reload-csv to load them again)`
    )
  }

  const registrySource = sourcesOf('registry')[0]
  if (!registrySource) throw new Error('sources.ts has no registry entry')
  console.log(
    '\nThe registry ingest downloads about 20 GB (the database grows to ~23 GB) and takes hours. Ctrl+C is safe: run this again to resume.'
  )
  run.step({
    name: 'Registry ingest (every CKAN year + 2026 snapshot + plate backfill)',
    command: registrySource.command,
    cwd: SCRIPTS_DIR,
    fatal: true,
    hint: 'Run `pnpm setup:real` again: it resumes where it stopped.'
  })

  run.step({
    name: 'Derived rollups (catalog, stats, fuel, safety, ...)',
    command: 'pnpm db:refresh-derived',
    cwd: ROOT_DIR
  })
  if (hasFlag(argv, '--no-ai')) run.skip('AI search index', '--no-ai')
  else run.step({ name: 'AI search index', command: 'pnpm ai:index', cwd: ROOT_DIR })

  const after = await readRegistry()
  run.record(
    'Registry rows',
    after.rows > 0 ? 'ok' : 'warn',
    `${String(after.rows)} (${after.state}) in ${formatDuration(Date.now() - startedAt)}`
  )
  printNextSteps(up, [
    '  pnpm sync:real     live feeds, newer registry months, re-downloaded external datasets (--dry-run shows the plan)'
  ])
})
