import { z } from 'zod'

import { AUCTION_SOURCES } from './auctions.js'
import { catalogSlugSchema } from './catalog.js'
import { OWNERSHIP_AGE_BANDS } from './dataInsights.js'

/** The band of a row that covers every age. */
export const AUCTION_PRICE_ALL_BANDS = 'all'

/** Sold lots of both sources with a sale price, per age of the car at the sale; prices are whole UAH. */
export const auctionPriceBandSchema = z.object({
  /** `AUCTION_PRICE_ALL_BANDS` or one of `OWNERSHIP_AGE_BANDS` (the same age bands as the ownership rollup). */
  band: z.enum([AUCTION_PRICE_ALL_BANDS, ...OWNERSHIP_AGE_BANDS]),
  lots: z.number().int().nonnegative(),
  median: z.number().nonnegative(),
  p25: z.number().nonnegative(),
  p75: z.number().nonnegative()
})
export type AuctionPriceBand = z.infer<typeof auctionPriceBandSchema>

/** A model with its all-ages row, for the `/auctions` ranking. */
export const auctionPriceModelSchema = z.object({
  make: z.string(),
  model: z.string(),
  /** Display names from the catalog (`catalog_model`). */
  makeName: z.string(),
  modelName: z.string(),
  band: auctionPriceBandSchema
})
export type AuctionPriceModel = z.infer<typeof auctionPriceModelSchema>

/**
 * GET /api/auctions/prices[?make=&model=&source=] - what forced sales (SETAM, Prozorro.Sale) fetched, in UAH by age of the
 * car at the sale. `overall` = every car; `model` = the asked catalog slug (null when none or no lots); `top` = models with the
 * most sold lots (only without a model). Callers gate on `AUCTION_MIN_LOTS`. `asOf` = newest sale date used (null when none).
 */
export const auctionPricesResponseSchema = z.object({
  asOf: z.string().nullable(),
  source: z.enum(AUCTION_SOURCES).nullable(),
  overall: z.array(auctionPriceBandSchema),
  model: z.array(auctionPriceBandSchema).nullable(),
  top: z.array(auctionPriceModelSchema)
})
export type AuctionPricesResponse = z.infer<typeof auctionPricesResponseSchema>

/** Query of GET /api/auctions/prices: both slugs or none, plus an optional source. */
export const auctionPricesQuerySchema = z
  .object({
    make: catalogSlugSchema.optional(),
    model: catalogSlugSchema.optional(),
    source: z.enum(AUCTION_SOURCES).optional()
  })
  .refine(q => !!q.make === !!q.model, { message: 'make and model go together' })
export type AuctionPricesQuery = z.infer<typeof auctionPricesQuerySchema>
