/**
 * Builds `seed-data/koatuu-raion.csv.gz` (KOATUU settlement code → 2020 raion, named as in
 * `ukraine-alarm-raions.geojson`) and reports how many current registrations it covers. Reads the database, writes only
 * the CSV.
 *
 *   pnpm --filter @carplates/scripts build:koatuu-raion
 *
 * Codes: "KOATUU and KATOTTG" lists, https://zenodo.org/records/18863103 (CC BY 4.0, unofficial), downloaded into
 * `.data/koatuu-raion/` when missing.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDb } from '@carplates/db'
import { parse as parseCsv } from 'csv-parse/sync'
import { sql } from 'drizzle-orm'

import { writeCsv } from './csv-io.js'
import { buildCrosswalk, OBLASTS, raionNames } from './koatuu-raion-match.js'
import type { CodeRow } from './koatuu-raion-match.js'

const SOURCE = 'https://zenodo.org/records/18863103/files'
const DATA_DIR = fileURLToPath(new URL('../.data/koatuu-raion/', import.meta.url))
const OUTPUT = fileURLToPath(new URL('../seed-data/koatuu-raion.csv.gz', import.meta.url))
const GEOJSON = fileURLToPath(new URL('../../apps/web/public/ukraine-alarm-raions.geojson', import.meta.url))

const log = (...m: unknown[]): void => {
  console.log(...m)
}

async function loadCodes(file: string): Promise<CodeRow[]> {
  const path = join(DATA_DIR, file)
  if (!existsSync(path)) {
    const res = await fetch(`${SOURCE}/${file}`)
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`)
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(path, Buffer.from(await res.arrayBuffer()))
  }
  return parseCsv(await readFile(path), { columns: true, bom: true, trim: true }) as CodeRow[]
}

/** Every raion name the crosswalk can produce must be a shape on the map. */
async function assertMapNames(katottg: CodeRow[]): Promise<void> {
  const geo = JSON.parse(await readFile(GEOJSON, 'utf8')) as { features: { properties: { o: string; n: string } }[] }
  const shapes = new Set(geo.features.map(f => `${f.properties.o}|${f.properties.n}`))
  const unknown = [...raionNames(katottg)]
    .map(([prefix, raion]) => `${OBLASTS[prefix.slice(2, 4)]}|${raion}`)
    .filter(key => !shapes.has(key))
  if (unknown.length > 0) throw new Error(`raions not on the map: ${unknown.join(', ')}`)
}

const percent = (part: number, whole: number): string => `${whole ? ((part / whole) * 100).toFixed(2) : '0.00'}%`

async function main(): Promise<void> {
  const koatuu = await loadCodes('koatuu.csv')
  const katottg = await loadCodes('katottg.csv')
  await assertMapNames(katottg)
  const crosswalk = buildCrosswalk(koatuu, katottg)

  const records = [...crosswalk]
    .flatMap(([code, r]) => (r.method ? [{ koatuu: code, oblast: r.oblast, raion: r.raion, method: r.method }] : []))
    .sort((a, b) => a.koatuu.localeCompare(b.koatuu))
  const bytes = await writeCsv(OUTPUT, ['koatuu', 'oblast', 'raion', 'method'], records)
  log(`wrote ${records.length} code(s), ${bytes} bytes to ${OUTPUT}`)

  const { db, close } = createDb()
  try {
    const { rows } = await db.execute<{ code: string | null; n: number }>(sql`
      SELECT reg_addr_koatuu AS code, count(*)::int AS n FROM registry.current_registration GROUP BY 1
    `)
    const names = new Map(koatuu.map(r => [r.code, r.name]))
    const byOblast = new Map<string, { total: number; resolved: number }>()
    const byOutcome = new Map<string, number>()
    const misses: { code: string; name: string; n: number; reason: string }[] = []
    let all = 0
    let coded = 0
    let resolved = 0
    for (const { code, n } of rows) {
      all += n
      if (!code || !/^\d{10}$/.test(code)) continue
      coded += n
      const r = crosswalk.get(code)
      const outcome = r ? (r.method ?? r.reason) : 'code-not-in-list'
      byOutcome.set(outcome, (byOutcome.get(outcome) ?? 0) + n)
      const oblast = OBLASTS[code.slice(0, 2)] ?? '?'
      const o = byOblast.get(oblast) ?? { total: 0, resolved: 0 }
      o.total += n
      if (r?.method) {
        o.resolved += n
        resolved += n
      } else {
        misses.push({ code, name: names.get(code) ?? '', n, reason: outcome })
      }
      byOblast.set(oblast, o)
    }

    log(`\nvehicles: ${all}, with a 10-digit code: ${coded} (${percent(coded, all)})`)
    log(`resolved: ${resolved} = ${percent(resolved, coded)} of coded, ${percent(resolved, all)} of all\n`)
    for (const [outcome, n] of [...byOutcome].sort((a, b) => b[1] - a[1])) log(outcome, n, percent(n, coded))
    log('\nby oblast (resolved share of coded vehicles):')
    for (const [oblast, o] of [...byOblast].sort((a, b) => a[1].resolved / a[1].total - b[1].resolved / b[1].total)) {
      log(oblast, o.total, percent(o.resolved, o.total))
    }
    log('\nlargest unresolved codes:')
    for (const m of misses.sort((a, b) => b.n - a.n).slice(0, 30)) log(m.code, m.name, m.n, m.reason)
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
