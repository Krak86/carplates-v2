import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const SCRIPTS_DIR = join(import.meta.dirname, '..')

/**
 * Rollups computed from `current_registration` or `stats_by_model`, in no required order (none reads another derived one, except
 * `ownership-stats.ts`, `theft-stats.ts` and `vin-flags.ts`, which read `catalog_alias` and so stay after `catalog-build.ts`):
 * the /fuel, /safety and /stats "Markets" pages. They go stale on every registry ingest, so ingests rebuild them.
 * A new rollup of this kind belongs in this list.
 */
export const DERIVED_REFRESH_SCRIPTS = [
  'src/model-family-stats.ts',
  'src/fuel-stats.ts',
  'src/safety-stats.ts',
  'src/vdb-stats.ts',
  'src/weight-stats.ts',
  'src/spec-stats.ts',
  'src/ev-stats.ts',
  'src/imports-stats.ts',
  'src/origin-stats.ts',
  'src/region-brand-stats.ts',
  'src/region-facet-stats.ts',
  'src/raion-stats.ts',
  'src/catalog-build.ts',
  'src/ownership-stats.ts',
  'src/theft-stats.ts',
  'src/vin-flags.ts',
  'src/vin-patterns.ts'
] as const

/** Runs each derived-stats script in turn (own process each — they are CLIs); throws on the first failure. */
export function refreshDerived(): void {
  for (const script of DERIVED_REFRESH_SCRIPTS) {
    console.log(`refreshing derived stats: ${script} …`)
    // nosemgrep: javascript.lang.security.audit.spawn-shell-true - script names from a static constant list; shell needed for tsx.cmd on Windows
    const result = spawnSync('tsx', [script], { cwd: SCRIPTS_DIR, stdio: 'inherit', shell: true })
    if (result.status !== 0) throw new Error(`${script} failed (exit ${String(result.status)})`)
  }
}
