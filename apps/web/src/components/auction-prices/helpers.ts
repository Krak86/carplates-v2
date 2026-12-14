import { AUCTION_MIN_LOTS, AUCTION_PRICE_ALL_BANDS, hasEnoughData } from '@carplates/shared'
import type { AuctionPriceBand } from '@carplates/shared'

/** Whether a band has enough sold lots to show prices (below it the UI says "not enough data"). */
export const priceBandHasData = (band: Pick<AuctionPriceBand, 'lots'>): boolean =>
  hasEnoughData(band.lots, AUCTION_MIN_LOTS)

/** The band that covers every age, or undefined. */
export const allPriceBand = (bands: readonly AuctionPriceBand[] | null | undefined): AuctionPriceBand | undefined =>
  bands?.find(b => b.band === AUCTION_PRICE_ALL_BANDS)

/** Whole hryvnias as "123 000 ₴" in the page locale. Forced-sale prices are shown in UAH only: they were paid in UAH. */
export function formatUah(uah: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'UAH', maximumFractionDigits: 0 }).format(uah)
}
