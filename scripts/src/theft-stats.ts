/**
 * Rebuilds `registry.stats_theft` - wanted-for-theft cases against the registered fleet, per catalog model x plate region - for
 * `/wanted`, the model page and the result card.
 *
 *   pnpm db:refresh-theft-stats
 *
 * A record of `registry.wanted_vehicles` resolves to a model by its plate (`current_registration`), else its VIN / alternate VIN
 * (`registrations`), else its own brand + model, always through `catalog_alias` (so run after `catalog-build.ts`; `db:refresh-derived`
 * and the weekly `theft-stats` job do). The fleet is `current_registration` through the same alias. Read-only on the registry and the
 * wanted list; only `stats_theft` is rewritten (in one transaction).
 */
import { createDb, statsTheft } from '@carplates/db'
import type { StatsTheftInsert } from '@carplates/db'
import { sql } from 'drizzle-orm'

import { foldTheft } from './theft-fold.js'
import type { TheftCase } from './theft-fold.js'

const BATCH = 2000
const LOOKUP = 5000

type WantedRow = {
  plate: string | null
  vin: string | null
  vin_alt: string | null
  brand: string | null
  model: string | null
  region: string | null
  wanted: boolean
}
type BrandModel = { key: string; brand: string | null; model: string | null }

const log = (...m: unknown[]): void => {
  console.log(...m)
}

const chunks = <T>(list: readonly T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    const alias = new Map<string, string>()
    const { rows: aliasRows } = await db.execute<{ brand: string; model: string; slugs: string }>(sql`
      SELECT a.brand, a.model, a.make_slug || '/' || a.model_slug AS slugs
      FROM registry.catalog_alias a
      JOIN registry.catalog_model m ON m.make_slug = a.make_slug AND m.model_slug = a.model_slug
    `)
    for (const a of aliasRows) alias.set(`${a.brand}\t${a.model}`, a.slugs)
    if (alias.size === 0) throw new Error('catalog_alias is empty: run db:refresh-catalog first')

    const { rows: wanted } = await db.execute<WantedRow>(sql`
      SELECT plate, vin, vin_alt, brand, model, region, (resolved_at IS NULL) AS wanted
      FROM registry.wanted_vehicles
    `)
    const asOfRow = await db.execute<{ d: string | null }>(
      sql`SELECT max(last_seen_at)::date::text AS d FROM registry.wanted_vehicles`
    )
    const asOf = asOfRow.rows[0]?.d
    if (!asOf || wanted.length === 0) throw new Error('registry.wanted_vehicles is empty: run ingest:wanted first')
    log(`wanted records: ${wanted.length}, as of ${asOf}`)

    const byPlate = new Map<string, BrandModel>()
    const plates = [...new Set(wanted.flatMap(w => (w.plate ? [w.plate] : [])))]
    for (const part of chunks(plates, LOOKUP)) {
      const { rows } = await db.execute<{ plate: string; brand: string | null; model: string | null }>(sql`
        SELECT plate, brand, model FROM registry.current_registration WHERE plate IN (${sql.join(part, sql`, `)})
      `)
      for (const r of rows) byPlate.set(r.plate, { key: r.plate, brand: r.brand, model: r.model })
    }
    const byVin = new Map<string, BrandModel>()
    const vins = [...new Set(wanted.flatMap(w => [w.vin, w.vin_alt].filter((v): v is string => !!v)))]
    for (const part of chunks(vins, LOOKUP)) {
      const { rows } = await db.execute<{ vin: string; brand: string | null; model: string | null }>(sql`
        SELECT DISTINCT ON (vin) vin, brand, model FROM registry.registrations
        WHERE vin IN (${sql.join(part, sql`, `)}) AND brand IS NOT NULL AND model IS NOT NULL
        ORDER BY vin, d_reg DESC
      `)
      for (const r of rows) byVin.set(r.vin, { key: r.vin, brand: r.brand, model: r.model })
    }

    const slugsOf = (bm: BrandModel | undefined): string | undefined =>
      bm?.brand && bm.model ? alias.get(`${bm.brand}\t${bm.model}`) : undefined
    const cases: TheftCase[] = []
    let viaRegistry = 0
    for (const w of wanted) {
      const fromRegistry =
        slugsOf(w.plate ? byPlate.get(w.plate) : undefined) ??
        slugsOf(w.vin ? byVin.get(w.vin) : undefined) ??
        slugsOf(w.vin_alt ? byVin.get(w.vin_alt) : undefined)
      const slugs = fromRegistry ?? slugsOf({ key: '', brand: w.brand, model: w.model })
      if (!slugs) continue
      if (fromRegistry) viaRegistry++
      cases.push({ slugs, region: w.region, wanted: w.wanted })
    }
    log(
      `${cases.length} of ${wanted.length} record(s) resolved to a catalog model (${viaRegistry} through the registry)`
    )

    // Count the registry in one pass first, then join the aliases to the counts. Joined row by row, the planner expects a few thousand
    // rows instead of 14 million and picks a nested loop of random reads that ran past the job's time limit on the VPS.
    const { rows: fleetRows } = await db.execute<{ slugs: string; region: string | null; n: number }>(sql`
      WITH c AS MATERIALIZED (
        SELECT brand, model, left(plate, 2) AS prefix, count(*) AS n
        FROM registry.current_registration
        GROUP BY 1, 2, 3
      )
      SELECT a.make_slug || '/' || a.model_slug AS slugs, r.region, sum(c.n)::int AS n
      FROM c
      JOIN registry.catalog_alias a ON a.brand = c.brand AND a.model = c.model
      JOIN registry.catalog_model m ON m.make_slug = a.make_slug AND m.model_slug = a.model_slug
      LEFT JOIN registry.plate_regions r ON r.prefix = c.prefix
      GROUP BY 1, 2
    `)
    const fleet = new Map<string, number>()
    const add = (key: string, n: number): void => {
      fleet.set(key, (fleet.get(key) ?? 0) + n)
    }
    for (const f of fleetRows) {
      for (const slugs of [f.slugs, '']) {
        add(`${slugs}\t`, f.n)
        if (f.region) add(`${slugs}\t${f.region}`, f.n)
      }
    }

    const out: StatsTheftInsert[] = foldTheft(cases, fleet).map(r => ({ ...r, asOf }))
    await db.transaction(async tx => {
      await tx.execute(sql`TRUNCATE registry.stats_theft`)
      for (let i = 0; i < out.length; i += BATCH) await tx.insert(statsTheft).values(out.slice(i, i + BATCH))
    })
    log(`wrote ${out.length} row(s), as of ${asOf}`)
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
