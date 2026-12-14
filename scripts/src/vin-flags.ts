/**
 * Rebuilds `registry.vin_flags` (VINs with a consistency flag) and `registry.stats_vin_flags` (totals per flag) from
 * `current_registration`, for the "Attention" chip on a result card and the /stats totals.
 *
 *   pnpm db:refresh-vin-flags
 *
 * Rules (facts, never a verdict): `multi_plate` = one VIN on two or more plates whose catalog make differs (SQL grouping, aliased rows only, so spelling variants
 * of one brand do not count);
 * `wmi_brand` and `year_char` = the shared helpers of `@carplates/shared` (`wmiMakeMismatch`, `vinYearMismatch`), applied here in
 * TS to the candidate rows only (listed WMIs, North American VINs). Models go through `catalog_alias`, so run after
 * `catalog-build.ts` (`db:refresh-derived` does). Read-only on the registry; both stats tables are rewritten in one transaction.
 */
import { createDb, statsVinFlags, vinFlags } from '@carplates/db'
import { WMI_CATALOG_MAKE_ENTRIES } from '@carplates/shared'
import { sql } from 'drizzle-orm'

import { VinFlagAccumulator } from './vin-flags-fold.js'

const PAGE = 50_000
const BATCH = 2000

type CandidateRow = { plate: string; vin: string; make_year: number | null; brand: string | null; model: string | null }

const log = (...m: unknown[]): void => {
  console.log(...m)
}

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    const alias = new Map<string, string>()
    const { rows: aliasRows } = await db.execute<{ brand: string; model: string; make_slug: string }>(sql`
      SELECT a.brand, a.model, a.make_slug
      FROM registry.catalog_alias a
      JOIN registry.catalog_model m ON m.make_slug = a.make_slug AND m.model_slug = a.model_slug
    `)
    for (const a of aliasRows) alias.set(`${a.brand}\t${a.model}`, a.make_slug)
    if (alias.size === 0) throw new Error('catalog_alias is empty: run db:refresh-catalog first')

    const asOf = new Date().toISOString().slice(0, 10)
    const acc = new VinFlagAccumulator()

    // multi_plate: one VIN on two or more plates whose catalog make differs (inner join: rows without a catalog alias are ignored).
    const multi = await db.execute<{ vin: string }>(sql`
      SELECT vin FROM (
        SELECT cr.vin, cr.plate, a.make_slug
        FROM registry.current_registration cr
        JOIN registry.catalog_alias a ON a.brand = cr.brand AND a.model = cr.model
        WHERE cr.plate IS NOT NULL AND cr.vin ~ '^[A-HJ-NPR-Z0-9]{17}$' AND cr.vin !~ '^0{5}'
      ) t
      GROUP BY vin
      HAVING count(DISTINCT plate) >= 2 AND count(DISTINCT make_slug) >= 2
    `)
    const withVin = await db.execute<{ n: string }>(
      sql`SELECT count(*)::text AS n FROM registry.current_registration WHERE vin ~ '^[A-HJ-NPR-Z0-9]{17}$' AND vin !~ '^0{5}'`
    )
    acc.addMultiPlate(
      multi.rows.map(r => r.vin),
      Number(withVin.rows[0]?.n ?? 0)
    )
    log(`multi_plate: ${multi.rows.length} VIN(s)`)

    // wmi_brand + year_char: candidate rows only, in plate order (unique index).
    const wmis = sql.join(
      WMI_CATALOG_MAKE_ENTRIES.map(([w]) => sql`${w}`),
      sql`, `
    )
    let last = ''
    let read = 0
    for (;;) {
      const { rows } = await db.execute<CandidateRow>(sql`
        SELECT plate, vin, make_year, brand, model
        FROM registry.current_registration
        WHERE plate > ${last} AND vin IS NOT NULL AND length(vin) = 17
          AND (left(vin, 3) IN (${wmis}) OR vin ~ '^[1-5][A-Za-z]')
        ORDER BY plate
        LIMIT ${PAGE}
      `)
      if (rows.length === 0) break
      for (const r of rows) {
        acc.add({
          vin: r.vin,
          makeYear: r.make_year,
          makeSlug: r.brand && r.model ? (alias.get(`${r.brand}\t${r.model}`) ?? null) : null
        })
      }
      last = rows[rows.length - 1]!.plate
      read += rows.length
      log(`${read} candidate row(s) read`)
    }

    const flagged = acc.rows().map(r => ({ ...r, asOf }))
    const totals = acc.totals().map(t => ({ ...t, asOf }))
    await db.transaction(async tx => {
      await tx.execute(sql`TRUNCATE registry.vin_flags, registry.stats_vin_flags`)
      for (let i = 0; i < flagged.length; i += BATCH) await tx.insert(vinFlags).values(flagged.slice(i, i + BATCH))
      await tx.insert(statsVinFlags).values(totals)
    })
    log(
      `wrote ${flagged.length} flagged VIN(s); totals: ${JSON.stringify(totals.map(t => [t.flag, t.flagged, t.checked]))}`
    )
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
