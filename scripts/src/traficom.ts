/**
 * Loads the Finnish vehicle register (Traficom open data, CC BY 4.0) into `registry.fi_vehicle_stats`: passenger cars
 * aggregated per make/model/first-use year/fuel, with odometer percentiles (km at the last inspection), median specs and
 * colour / body / gearbox shares. The 5.26M-row file is streamed once and never stored; the repo keeps only the aggregates.
 *
 * Download (untrusted data, keep it out of the repo tree; `scripts/.data/` is git-ignored):
 *   https://opendata.traficom.fi/Content/Ajoneuvorekisteri.zip  ->  unzip into scripts/.data/traficom/raw/
 *
 *   pnpm ingest:traficom                          # newest scripts/.data/traficom/raw/*.csv
 *   pnpm ingest:traficom --input ./x.csv          # a specific file (ISO-8859-1, ";"-separated)
 *   pnpm ingest:traficom --dry-run                # parse and count, write nothing
 *   pnpm ingest:traficom --match-rate             # read-only: share of the UA registry that finds a Traficom model
 *   pnpm ingest:traficom --export-csv ./x.csv[.gz]   # dump the current table
 *   pnpm ingest:traficom --from-csv ./x.csv[.gz]     # load a CSV you already have, no file needed
 */
import { createReadStream, existsSync, readdirSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { gunzipSync, gzipSync } from 'node:zlib'

import { FI_MIN_DISPLAY_N, FI_MIN_KM_N, makeKey, matchFiModel, modelKey, vdbRelatedMakeKeys } from '@carplates/shared'
import type { FiReferenceRow } from '@carplates/shared'
import { createDb, fiVehicleStats } from '@carplates/db'
import type { Db, FiVehicleStatsInsert, FiVehicleStatsRow } from '@carplates/db'
import { parse as parseCsv } from 'csv-parse/sync'
import { stringify as stringifyCsv } from 'csv-stringify/sync'
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'

import { FiAggregator, headerIndex, parseCar, sourceDateFromName } from './traficom-parse.js'

const RAW_DIR = join(import.meta.dirname, '..', '.data', 'traficom', 'raw')
// 33 columns per row: 1000 rows stay far under the 65,535 bind-parameter limit.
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

function newestRawFile(): string {
  const files = existsSync(RAW_DIR) ? readdirSync(RAW_DIR).filter(f => f.toLowerCase().endsWith('.csv')) : []
  // The file name carries the material date (dd_mm_yyyy), so sort by that, not by the name's text.
  files.sort((a, b) => (sourceDateFromName(a) ?? '').localeCompare(sourceDateFromName(b) ?? ''))
  const newest = files.at(-1)
  if (!newest) throw new Error(`no Traficom CSV in ${RAW_DIR} - unzip Ajoneuvorekisteri.zip there or pass --input`)
  return join(RAW_DIR, newest)
}

/** Stream the file once: latin1, ";"-separated, rows with a wrong column count skipped. */
async function aggregateFile(path: string): Promise<{ rows: FiVehicleStatsInsert[]; sourceDate: string }> {
  const sourceDate = sourceDateFromName(basename(path))
  if (!sourceDate)
    throw new Error(`cannot read the material date from the file name "${basename(path)}" (expects dd_mm_yyyy)`)
  const maxYear = new Date().getFullYear() + 1
  const agg = new FiAggregator()
  const lines = createInterface({ input: createReadStream(path, { encoding: 'latin1' }), crlfDelay: Infinity })
  let idx: ReturnType<typeof headerIndex> | undefined
  let width = 0
  let read = 0
  let badWidth = 0
  let skipped = 0
  for await (const line of lines) {
    const fields = line.split(';')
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
    const car = parseCar(fields, idx, maxYear)
    if (car) agg.add(car)
    else skipped++
    if (read % 1_000_000 === 0) log(`  ${read} row(s) read ...`)
  }
  const rows = agg.rows(sourceDate)
  log(
    `${read} row(s): ${badWidth} with a wrong column count, ${skipped} out of scope or without make/model/year, ` +
      `${agg.cars} passenger car(s) -> ${rows.length} group(s) of >= 3 cars (${sourceDate})`
  )
  return { rows, sourceDate }
}

async function upsertAll(db: Db, rows: FiVehicleStatsInsert[]): Promise<void> {
  const set = (col: string): SQL => sql.raw(`excluded.${col}`)
  for (let i = 0; i < rows.length; i += BATCH) {
    await db
      .insert(fiVehicleStats)
      .values(rows.slice(i, i + BATCH))
      .onConflictDoUpdate({
        target: [
          fiVehicleStats.kind,
          fiVehicleStats.makeKey,
          fiVehicleStats.modelKey,
          fiVehicleStats.firstUseYear,
          fiVehicleStats.fuel
        ],
        set: {
          make: set('make'),
          model: set('model'),
          n: set('n'),
          kmN: set('km_n'),
          kmP25: set('km_p25'),
          kmP50: set('km_p50'),
          kmP75: set('km_p75'),
          powerKwMedian: set('power_kw_median'),
          powerKwN: set('power_kw_n'),
          displacementCcMedian: set('displacement_cc_median'),
          displacementCcN: set('displacement_cc_n'),
          massKgMedian: set('mass_kg_median'),
          seatsMedian: set('seats_median'),
          lengthCmMedian: set('length_cm_median'),
          lengthCmN: set('length_cm_n'),
          widthCmMedian: set('width_cm_median'),
          widthCmN: set('width_cm_n'),
          heightCmMedian: set('height_cm_median'),
          heightCmN: set('height_cm_n'),
          co2GKmMedian: set('co2_g_km_median'),
          co2N: set('co2_n'),
          colours: set('colours'),
          coloursN: set('colours_n'),
          bodyTypes: set('body_types'),
          bodyTypesN: set('body_types_n'),
          gearboxes: set('gearboxes'),
          gearboxesN: set('gearboxes_n'),
          sourceDate: set('source_date'),
          scrapedAt: new Date()
        }
      })
  }
}

type CsvType = 'text' | 'num' | 'json' | 'date'
/** CSV column -> table property. One list drives both directions, so export and import cannot drift apart. */
const CSV_COLUMNS: readonly { csv: string; key: keyof FiVehicleStatsRow; type: CsvType }[] = [
  { csv: 'kind', key: 'kind', type: 'text' },
  { csv: 'make', key: 'make', type: 'text' },
  { csv: 'model', key: 'model', type: 'text' },
  { csv: 'make_key', key: 'makeKey', type: 'text' },
  { csv: 'model_key', key: 'modelKey', type: 'text' },
  { csv: 'first_use_year', key: 'firstUseYear', type: 'num' },
  { csv: 'fuel', key: 'fuel', type: 'text' },
  { csv: 'n', key: 'n', type: 'num' },
  { csv: 'km_n', key: 'kmN', type: 'num' },
  { csv: 'km_p25', key: 'kmP25', type: 'num' },
  { csv: 'km_p50', key: 'kmP50', type: 'num' },
  { csv: 'km_p75', key: 'kmP75', type: 'num' },
  { csv: 'power_kw_median', key: 'powerKwMedian', type: 'num' },
  { csv: 'power_kw_n', key: 'powerKwN', type: 'num' },
  { csv: 'displacement_cc_median', key: 'displacementCcMedian', type: 'num' },
  { csv: 'displacement_cc_n', key: 'displacementCcN', type: 'num' },
  { csv: 'mass_kg_median', key: 'massKgMedian', type: 'num' },
  { csv: 'seats_median', key: 'seatsMedian', type: 'num' },
  { csv: 'length_cm_median', key: 'lengthCmMedian', type: 'num' },
  { csv: 'length_cm_n', key: 'lengthCmN', type: 'num' },
  { csv: 'width_cm_median', key: 'widthCmMedian', type: 'num' },
  { csv: 'width_cm_n', key: 'widthCmN', type: 'num' },
  { csv: 'height_cm_median', key: 'heightCmMedian', type: 'num' },
  { csv: 'height_cm_n', key: 'heightCmN', type: 'num' },
  { csv: 'co2_g_km_median', key: 'co2GKmMedian', type: 'num' },
  { csv: 'co2_n', key: 'co2N', type: 'num' },
  { csv: 'colours', key: 'colours', type: 'json' },
  { csv: 'colours_n', key: 'coloursN', type: 'num' },
  { csv: 'body_types', key: 'bodyTypes', type: 'json' },
  { csv: 'body_types_n', key: 'bodyTypesN', type: 'num' },
  { csv: 'gearboxes', key: 'gearboxes', type: 'json' },
  { csv: 'gearboxes_n', key: 'gearboxesN', type: 'num' },
  { csv: 'source_date', key: 'sourceDate', type: 'date' }
]

function rowToCsvRecord(r: FiVehicleStatsRow): Record<string, string> {
  const out: Record<string, string> = {}
  for (const { csv, key, type } of CSV_COLUMNS) {
    const v = r[key]
    out[csv] = v == null ? '' : type === 'json' ? JSON.stringify(v) : String(v)
  }
  return out
}

function csvRecordToRow(rec: Record<string, string>): FiVehicleStatsInsert {
  const out: Record<string, unknown> = {}
  for (const { csv, key, type } of CSV_COLUMNS) {
    const cell = rec[csv]
    if (cell === undefined || cell === '') {
      out[key] = null
    } else if (type === 'num') {
      out[key] = Number(cell)
    } else if (type === 'json') {
      out[key] = JSON.parse(cell) as unknown
    } else {
      out[key] = cell
    }
  }
  return out as FiVehicleStatsInsert
}

async function exportToCsv(db: Db, path: string): Promise<void> {
  const rows = await db
    .select()
    .from(fiVehicleStats)
    .orderBy(fiVehicleStats.makeKey, fiVehicleStats.modelKey, fiVehicleStats.firstUseYear, fiVehicleStats.fuel)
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

type RegistryGroup = { brand: string; model: string; n: number }

/**
 * Read-only: how many Ukrainian passenger cars (registry brand/model groups of >= 3 cars) find a Traficom model through
 * `matchFiModel`, when the Traficom model needs at least 3 / 10 / 30 cars in total (all years and fuels).
 */
async function reportMatchRate(db: Db): Promise<void> {
  const { rows: models } = await db.execute<{
    make_key: string
    model_key: string
    make: string
    model: string
    n: number
  }>(
    sql`SELECT make_key, model_key, max(make) AS make, max(model) AS model, sum(n)::int AS n
        FROM registry.fi_vehicle_stats WHERE kind = 'car' GROUP BY make_key, model_key`
  )
  const { rows: groups } = await db.execute<RegistryGroup>(sql`
    SELECT brand, model, count(*)::int AS n FROM registry.current_registration
    WHERE kind = 'ЛЕГКОВИЙ' AND brand IS NOT NULL AND model IS NOT NULL
    GROUP BY brand, model HAVING count(*) >= 3`)
  const total = groups.reduce((s, g) => s + g.n, 0)
  log(
    `${models.length} Traficom model(s) in the table, ${groups.length} registry brand/model group(s), ${total} car(s)`
  )

  for (const minN of [3, FI_MIN_DISPLAY_N, FI_MIN_KM_N]) {
    const refs: (FiReferenceRow & { n: number })[] = models
      .filter(m => m.n >= minN)
      .map(m => ({
        kind: 'car',
        makeKey: m.make_key,
        modelKey: m.model_key,
        aliases: [],
        make: m.make,
        model: m.model,
        n: m.n
      }))
    const byMake = new Map<string, (FiReferenceRow & { n: number })[]>()
    for (const r of refs) byMake.set(r.makeKey, [...(byMake.get(r.makeKey) ?? []), r])
    let matched = 0
    for (const g of groups) {
      const mk = makeKey(g.brand)
      const mdl = modelKey(g.model)
      if (!mk || !mdl) continue
      const candidates = vdbRelatedMakeKeys(mk, g.model).flatMap(k => byMake.get(k) ?? [])
      if (matchFiModel(candidates, mk, g.model)) matched += g.n
    }
    log(
      `Traficom model with n >= ${minN}: ${matched} of ${total} UA cars match (${((matched / total) * 100).toFixed(1)} %)`
    )
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  // A dry run only parses the file; it needs no database.
  if (!args.exportCsv && !args.fromCsv && !args.matchRate && args.dryRun) {
    const { rows } = await aggregateFile(args.input ?? newestRawFile())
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
      const { rows } = await aggregateFile(args.input ?? newestRawFile())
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
