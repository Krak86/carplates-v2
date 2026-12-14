/**
 * Rebuilds `registry.stats_ownership` - how long one owner keeps a car, per catalog model x age band at purchase - for the
 * model page, the /stats "Ownership" tab and the result card.
 *
 *   pnpm db:refresh-ownership-stats
 *
 * Vehicle = a VIN's own rows plus the VIN-less rows of the plates it wore with the same brand and model (the set
 * `PlateService.vehicleActions` uses). Owner starts come from `isOwnerStart` (@carplates/shared, applied here in TS, not in SQL);
 * a tenure is the gap between two owner starts and the open one is left out (see `ownership-fold.ts`). Model = the
 * `catalog_alias` slugs of the vehicle's newest brand + model, so run it after `catalog-build.ts` (`db:refresh-derived` does).
 * VINs are read in key order pages (`ix_reg_vin`), so memory holds one page plus the tenure gaps. Read-only on the registry.
 */
import { createDb, statsOwnership } from '@carplates/db'
import type { StatsOwnershipInsert } from '@carplates/db'
import { OWNERSHIP_MIN_TENURES } from '@carplates/shared'
import { sql } from 'drizzle-orm'

import { OwnershipAccumulator, vehicleTenures } from './ownership-fold.js'
import type { VehicleOp } from './ownership-fold.js'

const PAGE_VINS = 50_000
const BATCH = 2000
/** Cells below this many tenures are not stored (table size); the UI gate, `OWNERSHIP_MIN_TENURES`, is higher. */
const STORE_MIN_TENURES = Math.floor(OWNERSHIP_MIN_TENURES / 4)

type OpRow = {
  vid: string
  d_reg: string | null
  oper_code: number | null
  oper_name: string | null
  make_year: number | null
  brand: string | null
  model: string | null
  own: boolean
}

const cmp = <T extends string | number | boolean | null>(a: T, b: T): number =>
  a === b ? 0 : a === null ? -1 : b === null ? 1 : a < b ? -1 : 1

/** Total order over a vehicle's rows, so the fold below never depends on the order the planner returned them in. */
const compareOps = (a: OpRow, b: OpRow): number =>
  cmp(a.d_reg, b.d_reg) ||
  cmp(b.own, a.own) ||
  cmp(a.oper_code, b.oper_code) ||
  cmp(a.make_year, b.make_year) ||
  cmp(a.brand, b.brand) ||
  cmp(a.model, b.model) ||
  cmp(a.oper_name, b.oper_name)

const log = (...m: unknown[]): void => {
  console.log(...m)
}

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    const total = await db.execute<{ n: string }>(sql`SELECT count(*)::text AS n FROM registry.registrations`)
    log(`registry rows: ${total.rows[0]?.n ?? '?'} (read-only; only stats_ownership is written)`)

    const alias = new Map<string, string>()
    const { rows: aliasRows } = await db.execute<{ brand: string; model: string; slugs: string }>(sql`
      SELECT a.brand, a.model, a.make_slug || '/' || a.model_slug AS slugs
      FROM registry.catalog_alias a
      JOIN registry.catalog_model m ON m.make_slug = a.make_slug AND m.model_slug = a.model_slug
    `)
    for (const a of aliasRows) alias.set(`${a.brand}\t${a.model}`, a.slugs)
    if (alias.size === 0) throw new Error('catalog_alias is empty: run db:refresh-catalog first')

    const asOfRow = await db.execute<{ d: string | null }>(
      sql`SELECT max(d_reg)::text AS d FROM registry.registrations WHERE d_reg <= current_date`
    )
    const asOf = asOfRow.rows[0]?.d
    if (!asOf) throw new Error('no registry operations')
    const today = new Date().toISOString().slice(0, 10)

    const acc = new OwnershipAccumulator()
    let last = ''
    let vehicles = 0
    let pages = 0
    let counted = 0
    for (;;) {
      const { rows } = await db.execute<OpRow>(sql`
        WITH page AS (
          SELECT vin FROM registry.registrations WHERE vin > ${last} GROUP BY vin ORDER BY vin LIMIT ${PAGE_VINS}
        ),
        -- The ANY(ARRAY(...)) below makes the planner reach the vin-less rows through the plate index. Without it a joined
        -- vin IS NULL scan hashes ~half of the registry per page (minutes per page on a cold disk, 2026-12-14 first VPS load).
        w AS MATERIALIZED (
          SELECT DISTINCT r.vin, r.plate, r.brand, r.model
          FROM page JOIN registry.registrations r ON r.vin = page.vin
          WHERE r.plate IS NOT NULL AND r.brand IS NOT NULL AND r.model IS NOT NULL
        )
        SELECT r.vin AS vid, r.d_reg::text, r.oper_code, r.oper_name, r.make_year, r.brand, r.model, true AS own
        FROM page JOIN registry.registrations r ON r.vin = page.vin
        UNION ALL
        SELECT w.vin AS vid, r.d_reg::text, r.oper_code, r.oper_name, r.make_year, r.brand, r.model, false AS own
        FROM w
        JOIN registry.registrations r
          ON r.plate = ANY (ARRAY(SELECT DISTINCT plate FROM w))
          AND r.plate = w.plate AND r.vin IS NULL AND r.brand = w.brand AND r.model = w.model
      `)
      if (rows.length === 0) break

      const byVin = new Map<string, OpRow[]>()
      for (const r of rows) {
        const list = byVin.get(r.vid)
        if (list) list.push(r)
        else byVin.set(r.vid, [r])
      }
      for (const [vin, list] of byVin) {
        if (vin > last) last = vin
        vehicles++
        // Row order out of SQL depends on the plan; same-day ties (different brand/model or make_year) must not change the result.
        list.sort(compareOps)
        // Newest own row with a brand and model decides the catalog slug.
        const newest = list
          .filter(r => r.own && r.brand && r.model && r.d_reg)
          .sort((a, b) => (b.d_reg ?? '').localeCompare(a.d_reg ?? ''))[0]
        const slugs = newest ? alias.get(`${newest.brand}\t${newest.model}`) : undefined
        if (!slugs) continue
        const ops: VehicleOp[] = list
          .filter(r => r.d_reg)
          .map(r => ({ dReg: r.d_reg!, operCode: r.oper_code, operName: r.oper_name, makeYear: r.make_year }))
        const { tenures, owners } = vehicleTenures(ops, today)
        if (tenures.length === 0) continue
        const [make = '', model = ''] = slugs.split('/')
        acc.add(make, model, tenures, owners)
        counted++
      }
      if (++pages % 10 === 0) log(`${vehicles} VIN(s) read, ${counted} with a finished tenure`)
    }

    const out: StatsOwnershipInsert[] = acc.rows(STORE_MIN_TENURES).map(r => ({ ...r, asOf }))
    await db.transaction(async tx => {
      await tx.execute(sql`TRUNCATE registry.stats_ownership`)
      for (let i = 0; i < out.length; i += BATCH) await tx.insert(statsOwnership).values(out.slice(i, i + BATCH))
    })
    log(`wrote ${out.length} row(s) from ${vehicles} VIN(s), ${counted} with a finished tenure, as of ${asOf}`)
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
