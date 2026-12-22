/**
 * Add-on to case 2 of docs/local-setup.md: bring a real-data copy up to date. Repeatable, every step best-effort with its own time limit.
 *
 *   pnpm sync:real --dry-run              # print the plan with rough times, change nothing
 *   pnpm sync:real                        # registry + live feeds + external datasets (the default groups)
 *   pnpm sync:real --only feeds           # one or more groups: registry, feeds, external, scrape
 *   pnpm sync:real --only scrape          # the slow crawlers (1 request/s); add --export to refresh the seed CSVs afterwards
 *   pnpm sync:real --all                  # every group
 *   pnpm sync:real --history              # also the first-time backfills of the feeds (auctions, prozorro, dream)
 *
 * Groups (scripts/src/local/sources.ts): registry = new CKAN months; feeds = the VPS cron jobs; external = open datasets re-downloaded
 * in full; scrape = page-by-page crawlers. A failing source only warns. Rollups are rebuilt at the end when registry data changed.
 */
import { runCli, runSources } from './local/bootstrap.js'
import { assertKnownFlags, hasFlag } from './local/flags.js'
import { ROOT_DIR } from './local/paths.js'
import { readRegistry } from './local/registry-guard.js'
import { formatDuration } from './local/run-step.js'
import type { Source } from './local/sources.js'
import { planFor, selectGroups } from './local/sync-plan.js'

const argv = process.argv.slice(2)
function printPlan(plan: readonly Source[]): void {
  const total = plan.reduce((sum, s) => sum + s.minutes, 0)
  console.log('Plan (rough minutes on a warm machine; a cold cache and slow networks take longer):')
  for (const s of plan)
    console.log(`  ${s.group.padEnd(8)} ${s.id.padEnd(24)} ~${String(s.minutes).padStart(3)} min  ${s.note ?? ''}`)
  console.log(`  total ~${formatDuration(total * 60_000)}`)
}

await runCli('carsua.app local sync: real data', async run => {
  assertKnownFlags(argv, ['--only', '--all', '--history', '--export', '--dry-run', '--no-ai'])
  const wanted = planFor(selectGroups(argv), hasFlag(argv, '--history'))
  printPlan(wanted)
  if (hasFlag(argv, '--dry-run')) return

  const registry = await readRegistry()
  if (registry.state === 'empty')
    throw new Error('The registry is empty: run `pnpm setup:real` first (or `pnpm setup:demo` for test data).')
  // A demo-only table must not start the multi-hour registry ingest by accident: that is what setup:real is for.
  const demoOnly = registry.state === 'synthetic'
  if (demoOnly) run.record('Registry group', 'skip', 'only demo rows here; run pnpm setup:real for the real registry')
  const ok = runSources(run, demoOnly ? wanted.filter(s => s.group !== 'registry') : wanted)

  if (ok.some(s => s.group !== 'feeds'))
    run.step({ name: 'Derived rollups', command: 'pnpm db:refresh-derived', cwd: ROOT_DIR })
  if (hasFlag(argv, '--no-ai')) run.skip('AI search index', '--no-ai')
  else run.step({ name: 'AI search index', command: 'pnpm ai:index', cwd: ROOT_DIR })

  if (hasFlag(argv, '--export')) {
    const scripts = [...new Set(ok.flatMap(s => (s.exportScript ? [s.exportScript] : [])))]
    for (const exportScript of scripts) run.step({ name: exportScript, command: `pnpm ${exportScript}`, cwd: ROOT_DIR })
    console.log(
      '\nSeed CSVs re-exported: review the diff, bump `refreshedOn` in apps/web/src/routes/data-status/datasets.ts for each, then commit.'
    )
  }
})
