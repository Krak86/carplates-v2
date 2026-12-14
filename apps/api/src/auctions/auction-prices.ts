import { AUCTION_MIN_LOTS, AUCTION_PRICE_ALL_BANDS, OWNERSHIP_AGE_BANDS, ownershipAgeBand } from '@carplates/shared'
import type { AuctionPriceBand, AuctionPriceModel, AuctionPricesResponse, AuctionSource } from '@carplates/shared'
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'

/** Models listed in the `/auctions` ranking. */
export const AUCTION_PRICE_TOP_MODELS = 20

/** Oldest model year taken at face value (a lot parsed as year 1 or 19 is a typo, not a veteran car). */
const MIN_YEAR = 1950

/** One sold lot as the price query returns it: the catalog slugs resolved through the registry (null when they do not resolve). */
export type SoldLot = {
  source: AuctionSource
  make_slug: string | null
  model_slug: string | null
  year: number
  sold_year: number
  sale_price: number
  sold_at: Date | string
}

/**
 * Sold lots (a winning price exists) of both sources with the catalog model resolved plate -> `current_registration`, else VIN ->
 * `registrations`, else the lot's own make + model, always through `catalog_alias`. Statuses are the SETAM wording of the union
 * (Prozorro is mapped to it), so "sold" means one thing. Age is NOT computed here: `foldAuctionPrices` applies the shared bands.
 */
export const soldLotsSql = (union: SQL, source: AuctionSource | undefined): SQL => sql`
  WITH l AS (${union}),
  s AS (
    SELECT l.source, l.plate, l.vin, l.make, l.model, l.year, l.sale_price, l.when_at
    FROM l
    WHERE l.is_car AND l.sale_price > 0 AND l.year >= ${MIN_YEAR}
      AND l.status IN ('Торги відбулися', 'Складання акту', 'Очікування сплати')
      ${source ? sql`AND l.source = ${source}` : sql``}
  ),
  r AS (
    SELECT s.*,
           coalesce(cr.brand, rv.brand, s.make) AS b,
           coalesce(cr.model, rv.model, s.model) AS m
    FROM s
    LEFT JOIN registry.current_registration cr ON cr.plate = s.plate
    LEFT JOIN LATERAL (
      SELECT x.brand, x.model FROM registry.registrations x
      WHERE x.vin = s.vin AND x.brand IS NOT NULL AND x.model IS NOT NULL
      ORDER BY x.d_reg DESC LIMIT 1
    ) rv ON s.vin IS NOT NULL AND cr.plate IS NULL
  )
  SELECT r.source, a.make_slug, a.model_slug, r.year, extract(year FROM r.when_at)::int AS sold_year,
         r.sale_price, r.when_at AS sold_at
  FROM r
  LEFT JOIN registry.catalog_alias a ON a.brand = r.b AND a.model = r.m`

/** Linear-interpolated quantile of an ascending list (what `percentile_cont` does). */
export function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return (sorted[lo] ?? 0) + ((sorted[hi] ?? 0) - (sorted[lo] ?? 0)) * (pos - lo)
}

const BAND_ORDER: readonly string[] = [AUCTION_PRICE_ALL_BANDS, ...OWNERSHIP_AGE_BANDS]

/** Bands of one lot set: the all-ages row first, then every age band that has a lot. */
function bandsOf(lots: readonly SoldLot[]): AuctionPriceBand[] {
  const groups = new Map<string, number[]>([[AUCTION_PRICE_ALL_BANDS, []]])
  for (const l of lots) {
    const band = ownershipAgeBand(l.sold_year - l.year)
    groups.get(AUCTION_PRICE_ALL_BANDS)?.push(l.sale_price)
    if (band) groups.set(band, [...(groups.get(band) ?? []), l.sale_price])
  }
  return [...groups.entries()]
    .filter(([, prices]) => prices.length > 0)
    .sort(([a], [b]) => BAND_ORDER.indexOf(a) - BAND_ORDER.indexOf(b))
    .map(([band, prices]) => {
      const sorted = [...prices].sort((a, b) => a - b)
      return {
        band: band as AuctionPriceBand['band'],
        lots: sorted.length,
        median: Math.round(quantile(sorted, 0.5)),
        p25: Math.round(quantile(sorted, 0.25)),
        p75: Math.round(quantile(sorted, 0.75))
      }
    })
}

/**
 * Shapes the sold lots: the bands of every car, of the asked model (`slugs`), or else the models with the most lots (only those
 * that reach `AUCTION_MIN_LOTS`, and only with a catalog name).
 */
export function foldAuctionPrices(
  lots: readonly SoldLot[],
  slugs: { make: string; model: string } | null,
  source: AuctionSource | null,
  names: ReadonlyMap<string, { makeName: string; modelName: string }> = new Map()
): AuctionPricesResponse {
  const newest = lots.reduce<number>((max, l) => Math.max(max, new Date(l.sold_at).getTime()), 0)
  const byModel = new Map<string, SoldLot[]>()
  for (const l of lots) {
    if (!l.make_slug || !l.model_slug) continue
    const key = `${l.make_slug}/${l.model_slug}`
    byModel.set(key, [...(byModel.get(key) ?? []), l])
  }
  const model = slugs ? bandsOf(byModel.get(`${slugs.make}/${slugs.model}`) ?? []) : []
  const top: AuctionPriceModel[] = slugs
    ? []
    : [...byModel.entries()]
        .filter(([, rows]) => rows.length >= AUCTION_MIN_LOTS)
        .sort(([, a], [, b]) => b.length - a.length)
        .flatMap(([key, rows]) => {
          const name = names.get(key)
          const band = bandsOf(rows)[0]
          const [make = '', modelSlug = ''] = key.split('/')
          return name && band ? [{ make, model: modelSlug, ...name, band }] : []
        })
        .slice(0, AUCTION_PRICE_TOP_MODELS)
  return {
    asOf: newest > 0 ? new Date(newest).toISOString().slice(0, 10) : null,
    source,
    overall: bandsOf(lots),
    model: slugs && model.length > 0 ? model : null,
    top
  }
}
