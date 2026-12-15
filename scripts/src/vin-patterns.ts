/**
 * Rebuilds `registry.vin_patterns`: a decoder learned from the registry. One row per VIN prefix (first 8 characters = WMI + VDS)
 * with the most common registered car under it (brand + model, then per-field modes of fuel, engine size, body, kind, the median
 * power and a 5-95 % year range), so a VIN NHTSA cannot decode (EU / Asian imports) still shows what that prefix is.
 *
 *   pnpm db:refresh-vin-patterns
 *
 * Only prefixes with >= MIN_CARS cars whose top brand + model holds >= MIN_MODEL_SHARE of them are stored (a prefix shared by
 * several models, like a maker-wide WMI + generic VDS, says nothing). `spec_share` = how many of those also carry the top fuel
 * and engine size. Read-only on the registry; the table is rewritten in one transaction. Run after a registry ingest
 * (`db:refresh-derived` does).
 */
import { createDb } from '@carplates/db'
import { sql } from 'drizzle-orm'

const MIN_CARS = 3
const MIN_MODEL_SHARE = 0.6

const log = (...m: unknown[]): void => {
  console.log(...m)
}

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    const asOf = new Date().toISOString().slice(0, 10)
    await db.transaction(async tx => {
      await tx.execute(sql`TRUNCATE registry.vin_patterns`)
      await tx.execute(sql`
        INSERT INTO registry.vin_patterns
          (pattern, n, brand, model, model_share, fuel, capacity, power_kw, body, kind, year_min, year_max, spec_share, as_of)
        WITH base AS (
          SELECT left(vin, 8) AS pat, brand, model, fuel, capacity, power_kwt, body, kind, make_year
          FROM registry.current_registration
          WHERE vin ~ '^[A-HJ-NPR-Z0-9]{17}$' AND vin !~ '^0{5}' AND brand IS NOT NULL AND model IS NOT NULL
        ),
        tot AS (SELECT pat, count(*) AS n FROM base GROUP BY pat HAVING count(*) >= ${MIN_CARS}),
        top_model AS (
          SELECT DISTINCT ON (b.pat) b.pat, b.brand, b.model, count(*) AS c
          FROM base b JOIN tot USING (pat)
          GROUP BY b.pat, b.brand, b.model
          ORDER BY b.pat, count(*) DESC, b.brand, b.model
        ),
        sel AS (
          SELECT m.pat, m.brand, m.model, t.n, m.c::real / t.n AS model_share
          FROM top_model m JOIN tot t USING (pat)
          WHERE m.c::real / t.n >= ${MIN_MODEL_SHARE}
        ),
        agg AS (
          SELECT s.pat, s.brand, s.model, s.n, s.model_share,
            mode() WITHIN GROUP (ORDER BY b.fuel) AS fuel,
            mode() WITHIN GROUP (ORDER BY b.capacity) AS capacity,
            percentile_disc(0.5) WITHIN GROUP (ORDER BY b.power_kwt) AS power_kw,
            mode() WITHIN GROUP (ORDER BY b.body) AS body,
            mode() WITHIN GROUP (ORDER BY b.kind) AS kind,
            percentile_disc(0.05) WITHIN GROUP (ORDER BY b.make_year) FILTER (WHERE b.make_year >= 1980) AS year_min,
            percentile_disc(0.95) WITHIN GROUP (ORDER BY b.make_year) FILTER (WHERE b.make_year >= 1980) AS year_max
          FROM sel s JOIN base b ON b.pat = s.pat AND b.brand = s.brand AND b.model = s.model
          GROUP BY s.pat, s.brand, s.model, s.n, s.model_share
        )
        SELECT a.pat, a.n, a.brand, a.model, a.model_share, a.fuel, a.capacity, a.power_kw, a.body, a.kind,
          a.year_min, a.year_max,
          (count(*) FILTER (WHERE b.fuel IS NOT DISTINCT FROM a.fuel AND b.capacity IS NOT DISTINCT FROM a.capacity))::real
            / count(*) AS spec_share,
          ${asOf}::date
        FROM agg a JOIN base b ON b.pat = a.pat AND b.brand = a.brand AND b.model = a.model
        GROUP BY a.pat, a.n, a.brand, a.model, a.model_share, a.fuel, a.capacity, a.power_kw, a.body, a.kind, a.year_min, a.year_max
      `)
    })
    const { rows } = await db.execute<{ n: string; cars: string }>(
      sql`SELECT count(*)::text AS n, coalesce(sum(n), 0)::text AS cars FROM registry.vin_patterns`
    )
    log(`wrote ${rows[0]?.n ?? 0} VIN pattern(s) covering ${rows[0]?.cars ?? 0} registered car(s)`)
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
