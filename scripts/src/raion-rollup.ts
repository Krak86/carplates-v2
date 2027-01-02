/**
 * `registry.stats_raion`, the rollup behind the raion level of the /stats map. Passenger cars get their raion from the
 * registration address code (`koatuu_raion`; an unresolved or missing code is counted as "no raion", never guessed); road
 * hazard sections and Prozorro.Sale car lots by a PostGIS point-in-polygon join. Points outside every raion are logged.
 */
import { statsRaion } from '@carplates/db'
import type { Db, StatsRaionInsert } from '@carplates/db'
import { brandSlug, registryFuelClass } from '@carplates/shared'
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'

import { foldRaionFacet } from './raion-fold.js'
import type { RaionCount } from './raion-fold.js'
import { loadRaionReference } from './raion-load.js'

const BATCH = 2000
const PASSENGER_KIND = 'ЛЕГКОВИЙ'
const TOP_MODELS = 5
/** Every fuel class there is. */
const ALL_FUELS = 20

type FleetRow = { oblast: string | null; raion: string | null; noCode: boolean; n: number }
type ModelRow = { oblast: string; raion: string; brand: string; model: string; n: number }
type FuelRow = { oblast: string; raion: string; fuel: string | null; n: number }
type PointRow = { oblast: string | null; raion: string | null; value: string; n: number }

/** Counts points per raion and `value`; one point goes to one raion even where simplified shapes overlap. */
function countPoints(db: Db, points: SQL): Promise<{ rows: PointRow[] }> {
  return db.execute<PointRow>(sql`
    SELECT m.oblast, m.name AS raion, p.value, count(*)::int AS n
    FROM (${points}) p
    LEFT JOIN LATERAL (
      SELECT g.oblast, g.name FROM geo.raion g
      WHERE ST_Contains(g.geom, ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326))
      ORDER BY g.oblast, g.name LIMIT 1
    ) m ON true
    GROUP BY 1, 2, 3
  `)
}

export async function rebuildRaionStats(db: Db): Promise<void> {
  // Reloaded on every rebuild, so a new crosswalk CSV in the image takes effect without a separate step.
  await loadRaionReference(db)

  const passenger = sql`c.kind = ${PASSENGER_KIND} AND c.brand IS NOT NULL AND c.model IS NOT NULL`
  const { rows: fleetRows } = await db.execute<FleetRow>(sql`
    SELECT k.oblast, k.raion, coalesce(c.reg_addr_koatuu !~ '^[0-9]{10}$', true) AS "noCode", count(*)::int AS n
    FROM registry.current_registration c
    LEFT JOIN registry.koatuu_raion k ON k.koatuu = c.reg_addr_koatuu
    WHERE ${passenger}
    GROUP BY 1, 2, 3
  `)
  const { rows: modelRows } = await db.execute<ModelRow>(sql`
    SELECT oblast, raion, model,
           btrim(CASE WHEN tidy LIKE '% ' || model THEN left(tidy, length(tidy) - length(model) - 1) ELSE tidy END) AS brand,
           count(*)::int AS n
    FROM (
      SELECT k.oblast, k.raion, c.model, btrim(regexp_replace(c.brand, '[[:space:]]+', ' ', 'g')) AS tidy
      FROM registry.current_registration c
      JOIN registry.koatuu_raion k ON k.koatuu = c.reg_addr_koatuu
      WHERE ${passenger}
    ) t
    GROUP BY oblast, raion, model, 4
  `)
  const { rows: fuelRows } = await db.execute<FuelRow>(sql`
    SELECT k.oblast, k.raion, btrim(c.fuel) AS fuel, count(*)::int AS n
    FROM registry.current_registration c
    JOIN registry.koatuu_raion k ON k.koatuu = c.reg_addr_koatuu
    WHERE ${passenger}
    GROUP BY k.oblast, k.raion, btrim(c.fuel)
  `)

  const { rows: yearRows } = await db.execute<{ year: number | null }>(
    sql`SELECT max(year)::int AS year FROM registry.dtp_hazard_section`
  )
  const hazardYear = yearRows[0]?.year ?? null
  const { rows: hazards } = await countPoints(
    db,
    sql`SELECT kind AS value, lat_start AS lat, lon_start AS lon FROM registry.dtp_hazard_section
        WHERE year = ${hazardYear} AND lat_start IS NOT NULL AND lon_start IS NOT NULL`
  )
  const { rows: auctions } = await countPoints(
    db,
    sql`SELECT ''::text AS value, lat, lon FROM registry.prozorro_auctions
        WHERE is_car AND lat IS NOT NULL AND lon IS NOT NULL`
  )

  const fleet = new Map<string, StatsRaionInsert>()
  let unresolved = 0
  let noCode = 0
  for (const r of fleetRows) {
    if (r.oblast === null || r.raion === null) {
      if (r.noCode) noCode += r.n
      else unresolved += r.n
      continue
    }
    const key = `${r.oblast}|${r.raion}`
    const row = fleet.get(key)
    fleet.set(key, { facet: 'fleet', oblast: r.oblast, raion: r.raion, value: '', n: (row?.n ?? 0) + r.n })
  }

  const models: RaionCount[] = modelRows.flatMap(r => {
    if (r.brand === '') return []
    const key = `${brandSlug(r.brand) ?? r.brand.toUpperCase()} ${r.model.toUpperCase()}`
    return [{ oblast: r.oblast, raion: r.raion, key, value: `${r.brand} ${r.model}`, n: r.n }]
  })
  const fuels: RaionCount[] = fuelRows.flatMap(r => {
    const fuel = registryFuelClass(r.fuel)
    return fuel === 'unknown' ? [] : [{ oblast: r.oblast, raion: r.raion, key: fuel, value: fuel, n: r.n }]
  })

  const points = (facet: string, rows: readonly PointRow[]): StatsRaionInsert[] => {
    const outside = rows.filter(r => r.oblast === null).reduce((sum, r) => sum + r.n, 0)
    if (outside > 0) console.log(`${facet}: ${outside} point(s) outside every raion, not counted`)
    return rows.flatMap(r =>
      r.oblast === null || r.raion === null ? [] : [{ facet, oblast: r.oblast, raion: r.raion, value: r.value, n: r.n }]
    )
  }

  const meta = (value: string, n: number): StatsRaionInsert => ({ facet: 'meta', oblast: '', raion: '', value, n })
  const all: StatsRaionInsert[] = [
    ...fleet.values(),
    ...foldRaionFacet('model', models, TOP_MODELS),
    ...foldRaionFacet('fuel', fuels, ALL_FUELS),
    ...points('hazard', hazards),
    ...points('auction', auctions),
    meta('unresolved', unresolved),
    meta('no-code', noCode),
    ...(hazardYear === null ? [] : [meta('hazard-year', hazardYear)])
  ]

  await db.transaction(async tx => {
    await tx.execute(sql`TRUNCATE registry.stats_raion`)
    for (let i = 0; i < all.length; i += BATCH) await tx.insert(statsRaion).values(all.slice(i, i + BATCH))
  })
  const located = [...fleet.values()].reduce((sum, r) => sum + r.n, 0)
  console.log(
    `wrote ${all.length} row(s): ${fleet.size} raion(s), ${located} car(s) located + ${unresolved} unresolved + ${noCode} without a code = ${located + unresolved + noCode}`
  )
}
