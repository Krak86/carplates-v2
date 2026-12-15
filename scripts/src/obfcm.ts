/**
 * Loads the EU OBFCM real-world fuel data (JRC "OBFCM real-world data from M1 vehicles", CC BY 4.0, doi:10.2905/JRC.HYDCCWG)
 * into `registry.fuel_real_world`: cars first registered 2021-2023 aggregated per make/model/registration year/fuel/powertrain
 * (real-world l/100 km, kWh/100 km, CO2, the official WLTP figure and the gap to it, PHEV electric driving share). The 2.2 GB
 * file with 7.7M per-vehicle rows is streamed once and never stored; the repo keeps only the aggregates.
 *
 * Download (untrusted data, keep it out of the repo tree; `scripts/.data/` is git-ignored):
 *   https://code.europa.eu/jrc-legent/legent-data/-/raw/main/OBFCM/light_duty_vehicles/obfcm_M1_2021_2023_concatenated_unique_vehicles.csv?inline=false
 *   -> scripts/.data/obfcm/data.csv
 *
 *   pnpm ingest:obfcm                           # scripts/.data/obfcm/data.csv
 *   pnpm ingest:obfcm --input ./x.csv           # a specific file (UTF-8, ","-separated)
 *   pnpm ingest:obfcm --dry-run                 # parse and count, write nothing
 *   pnpm ingest:obfcm --match-rate              # read-only: share of the UA registry that finds a real-world figure
 *   pnpm ingest:obfcm --export-csv ./x.csv[.gz]    # dump the current table
 *   pnpm ingest:obfcm --from-csv ./x.csv[.gz]      # load a CSV you already have, no file needed
 */
import { createReadStream, existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

import { makeKey, modelKey, selectFuelRealWorld } from '@carplates/shared'
import type { FuelRealRow } from '@carplates/shared'
import { createDb, fuelRealWorld } from '@carplates/db'
import type { Db, FuelRealWorldInsert, FuelRealWorldRow } from '@carplates/db'
import { parse as parseCsvStream } from 'csv-parse'
import { parse as parseCsv } from 'csv-parse/sync'
import { stringify as stringifyCsv } from 'csv-stringify/sync'
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'

import { ObfcmAggregator, headerIndex, parseVehicle } from './obfcm-parse.js'
import type { SkipReason } from './obfcm-parse.js'

const DEFAULT_INPUT = join(import.meta.dirname, '..', '.data', 'obfcm', 'data.csv')
// 21 columns per row: 1000 rows stay far under the 65,535 bind-parameter limit.
const BATCH = 1000

type Args = {
  dryRun: boolean
  matchRate: boolean
  input?: string
  exportCsv?: string
  fromCsv?: string
}

function parseArgs(argv: string[]): Args {
  const a: Args = { dryRun: false, matchRate: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') a.dryRun = true
    else if (arg === '--match-rate') a.matchRate = true
    else if (arg === '--input') a.input = argv[++i]
    else if (arg === '--export-csv') a.exportCsv = argv[++i]
    else if (arg === '--from-csv') a.fromCsv = argv[++i]
  }
  return a
}

const log = (...m: unknown[]): void => {
  console.log(...m)
}

/**
 * Stream the file once with a real CSV parser (3,609 lines carry commas inside text). A row whose column count differs from
 * the header is skipped, not guessed at.
 */
async function aggregateFile(path: string): Promise<FuelRealWorldInsert[]> {
  if (!existsSync(path))
    throw new Error(`no OBFCM CSV at ${path} - download it (see the header of this file) or pass --input`)
  const agg = new ObfcmAggregator()
  const parser = createReadStream(path, { encoding: 'utf8' }).pipe(
    parseCsvStream({ relax_column_count: true, relax_quotes: true, skip_records_with_error: true, bom: true })
  )
  let idx: ReturnType<typeof headerIndex> | undefined
  let width = 0
  let read = 0
  let badWidth = 0
  const skipped = new Map<SkipReason, number>()
  const unmapped = new Map<string, number>()
  for await (const fields of parser as AsyncIterable<string[]>) {
    if (!idx) {
      idx = headerIndex(fields)
      width = fields.length
      continue
    }
    read++
    if (fields.length !== width) {
      badWidth++
      continue
    }
    const r = parseVehicle(fields, idx)
    if ('vehicle' in r) {
      agg.add(r.vehicle)
    } else {
      skipped.set(r.skip, (skipped.get(r.skip) ?? 0) + 1)
      if (r.skip === 'unmapped' && r.mh) unmapped.set(r.mh, (unmapped.get(r.mh) ?? 0) + 1)
    }
    if (read % 1_000_000 === 0) log(`  ${read} row(s) read ...`)
  }
  const rows = agg.rows()
  const kept = rows.reduce((s, r) => s + r.n, 0)
  log(
    `${read} row(s): ${badWidth} with a wrong column count, ${agg.vehicles} vehicle(s) kept -> ${rows.length} group(s) of >= 10 vehicles ` +
      `(${kept} vehicle(s) in them), ${agg.gapOutliers} gap value(s) outside -30..+150 % left out of the gap percentiles`
  )
  log(`skipped: ${[...skipped].map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`)
  if (unmapped.size > 0) {
    const top = [...unmapped].sort((a, b) => b[1] - a[1]).slice(0, 12)
    log(`unmapped manufacturer(s): ${top.map(([k, v]) => `${k} ${v}`).join(', ')}`)
  }
  return rows
}

async function upsertAll(db: Db, rows: FuelRealWorldInsert[]): Promise<void> {
  const set = (col: string): SQL => sql.raw(`excluded.${col}`)
  for (let i = 0; i < rows.length; i += BATCH) {
    await db
      .insert(fuelRealWorld)
      .values(rows.slice(i, i + BATCH))
      .onConflictDoUpdate({
        target: [
          fuelRealWorld.makeKey,
          fuelRealWorld.modelKey,
          fuelRealWorld.modelYear,
          fuelRealWorld.fuelCategory,
          fuelRealWorld.powertrain
        ],
        set: {
          make: set('make'),
          model: set('model'),
          n: set('n'),
          rwL100P25: set('rw_l100_p25'),
          rwL100P50: set('rw_l100_p50'),
          rwL100P75: set('rw_l100_p75'),
          rwKwh100P50: set('rw_kwh100_p50'),
          rwCo2P50: set('rw_co2_p50'),
          officialL100P50: set('official_l100_p50'),
          officialCo2P50: set('official_co2_p50'),
          gapPctP25: set('gap_pct_p25'),
          gapPctP50: set('gap_pct_p50'),
          gapPctP75: set('gap_pct_p75'),
          edsPctP50: set('eds_pct_p50'),
          ccMedian: set('cc_median'),
          kwMedian: set('kw_median'),
          scrapedAt: new Date()
        }
      })
  }
}

type CsvType = 'text' | 'num'
/** CSV column -> table property. One list drives both directions, so export and import cannot drift apart. */
const CSV_COLUMNS: readonly { csv: string; key: keyof FuelRealWorldRow; type: CsvType }[] = [
  { csv: 'make', key: 'make', type: 'text' },
  { csv: 'model', key: 'model', type: 'text' },
  { csv: 'make_key', key: 'makeKey', type: 'text' },
  { csv: 'model_key', key: 'modelKey', type: 'text' },
  { csv: 'model_year', key: 'modelYear', type: 'num' },
  { csv: 'fuel_category', key: 'fuelCategory', type: 'text' },
  { csv: 'powertrain', key: 'powertrain', type: 'text' },
  { csv: 'n', key: 'n', type: 'num' },
  { csv: 'rw_l100_p25', key: 'rwL100P25', type: 'num' },
  { csv: 'rw_l100_p50', key: 'rwL100P50', type: 'num' },
  { csv: 'rw_l100_p75', key: 'rwL100P75', type: 'num' },
  { csv: 'rw_kwh100_p50', key: 'rwKwh100P50', type: 'num' },
  { csv: 'rw_co2_p50', key: 'rwCo2P50', type: 'num' },
  { csv: 'official_l100_p50', key: 'officialL100P50', type: 'num' },
  { csv: 'official_co2_p50', key: 'officialCo2P50', type: 'num' },
  { csv: 'gap_pct_p25', key: 'gapPctP25', type: 'num' },
  { csv: 'gap_pct_p50', key: 'gapPctP50', type: 'num' },
  { csv: 'gap_pct_p75', key: 'gapPctP75', type: 'num' },
  { csv: 'eds_pct_p50', key: 'edsPctP50', type: 'num' },
  { csv: 'cc_median', key: 'ccMedian', type: 'num' },
  { csv: 'kw_median', key: 'kwMedian', type: 'num' }
]

function rowToCsvRecord(r: FuelRealWorldRow): Record<string, string> {
  const out: Record<string, string> = {}
  for (const { csv, key } of CSV_COLUMNS) {
    const v = r[key]
    out[csv] = v == null ? '' : String(v)
  }
  return out
}

function csvRecordToRow(rec: Record<string, string>): FuelRealWorldInsert {
  const out: Record<string, unknown> = {}
  for (const { csv, key, type } of CSV_COLUMNS) {
    const cell = rec[csv]
    out[key] = cell === undefined || cell === '' ? null : type === 'num' ? Number(cell) : cell
  }
  return out as FuelRealWorldInsert
}

async function exportToCsv(db: Db, path: string): Promise<void> {
  const rows = await db
    .select()
    .from(fuelRealWorld)
    .orderBy(
      fuelRealWorld.makeKey,
      fuelRealWorld.modelKey,
      fuelRealWorld.modelYear,
      fuelRealWorld.fuelCategory,
      fuelRealWorld.powertrain
    )
  const csv = stringifyCsv(rows.map(rowToCsvRecord), { header: true, columns: CSV_COLUMNS.map(c => c.csv) })
  await mkdir(dirname(path), { recursive: true })
  const output = path.endsWith('.gz') ? gzipSync(csv) : csv
  await writeFile(path, output)
  log(`exported ${rows.length} row(s) to ${path} (${(output.length / 1024).toFixed(0)} KB)`)
}

async function importFromCsv(db: Db, path: string): Promise<void> {
  const raw = await readFile(path)
  const isGzip = raw[0] === 0x1f && raw[1] === 0x8b
  const content = isGzip ? gunzipSync(raw).toString('utf8') : raw.toString('utf8')
  const records = parseCsv(content, { columns: true, trim: true }) as Record<string, string>[]
  await upsertAll(db, records.map(csvRecordToRow))
  log(`imported ${records.length} row(s) from ${path}`)
}

type RegistryGroup = { brand: string; model: string; make_year: number | null; fuel: string | null; n: number }

/**
 * Read-only: how many Ukrainian passenger cars find a real-world figure through `selectFuelRealWorld` (the matcher the API will
 * use), by scope and for the 2019-2024 model years. A pure electric car never matches (OBFCM has no EV rows).
 */
async function reportMatchRate(db: Db): Promise<void> {
  const { rows: table } = await db.execute<FuelRealWorldRow>(sql`
    SELECT make_key AS "makeKey", model_key AS "modelKey", model_year AS "modelYear", fuel_category AS "fuelCategory",
           powertrain, n, rw_l100_p25 AS "rwL100P25", rw_l100_p50 AS "rwL100P50", rw_l100_p75 AS "rwL100P75",
           rw_kwh100_p50 AS "rwKwh100P50", rw_co2_p50 AS "rwCo2P50", official_l100_p50 AS "officialL100P50",
           official_co2_p50 AS "officialCo2P50", gap_pct_p25 AS "gapPctP25", gap_pct_p50 AS "gapPctP50",
           gap_pct_p75 AS "gapPctP75", eds_pct_p50 AS "edsPctP50", cc_median AS "ccMedian"
    FROM registry.fuel_real_world`)
  const byMake = new Map<string, FuelRealRow[]>()
  for (const r of table as unknown as (FuelRealRow & { makeKey: string })[]) {
    byMake.set(r.makeKey, [...(byMake.get(r.makeKey) ?? []), r])
  }
  const { rows: groups } = await db.execute<RegistryGroup>(sql`
    SELECT brand, model, make_year, fuel, count(*)::int AS n FROM registry.current_registration
    WHERE kind = 'ЛЕГКОВИЙ' AND brand IS NOT NULL AND model IS NOT NULL
    GROUP BY brand, model, make_year, fuel`)

  const total = { all: 0, recent: 0 }
  const hit = { year: 0, model: 0, yearRecent: 0, modelRecent: 0 }
  for (const g of groups) {
    const recent = g.make_year != null && g.make_year >= 2019 && g.make_year <= 2024
    total.all += g.n
    if (recent) total.recent += g.n
    const mk = makeKey(g.brand)
    const mdl = modelKey(g.model)
    if (!mk || !mdl || g.make_year == null) continue
    const found = selectFuelRealWorld(byMake.get(mk) ?? [], mdl, { year: g.make_year, fuel: g.fuel })
    if (!found) continue
    hit[found.scope] += g.n
    if (recent) hit[found.scope === 'year' ? 'yearRecent' : 'modelRecent'] += g.n
  }
  const share = (v: number, of: number): string => `${v} of ${of} (${((v / of) * 100).toFixed(1)} %)`
  log(`${table.length} OBFCM group(s) in the table, ${groups.length} registry brand/model/year/fuel group(s)`)
  log(
    `all passenger cars:  matched ${share(hit.year + hit.model, total.all)}, of them own-year scope ${hit.year}, model roll-up ${hit.model}`
  )
  log(
    `make_year 2019-2024: matched ${share(hit.yearRecent + hit.modelRecent, total.recent)}, ` +
      `own-year scope ${hit.yearRecent}, model roll-up ${hit.modelRecent}`
  )
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  // A dry run only parses the file; it needs no database.
  if (!args.exportCsv && !args.fromCsv && !args.matchRate && args.dryRun) {
    const rows = await aggregateFile(args.input ?? DEFAULT_INPUT)
    log(`dry-run: would upsert ${rows.length} row(s)`)
    return
  }
  const { db, close } = createDb()
  try {
    if (args.exportCsv) {
      await exportToCsv(db, args.exportCsv)
    } else if (args.fromCsv) {
      await importFromCsv(db, args.fromCsv)
    } else if (args.matchRate) {
      await reportMatchRate(db)
    } else {
      const rows = await aggregateFile(args.input ?? DEFAULT_INPUT)
      await upsertAll(db, rows)
      log(`upserted ${rows.length} row(s)`)
    }
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
