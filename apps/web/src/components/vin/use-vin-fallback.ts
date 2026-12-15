import { useQuery } from '@tanstack/react-query'
import type { VinDecodeResponse } from '@carplates/shared'

import { buildFallback } from '@/components/vin/helpers'
import type { FieldMap, OtherSourceHint, VinFallback } from '@/components/vin/helpers'
import { auctionLotsQuery, wantedQuery } from '@/lib/queries'

const firstOf = <T>(values: (T | null | undefined)[]): T | null => values.find(v => !!v) ?? null

/**
 * `buildFallback` plus our other VIN-keyed sources: when neither NHTSA nor the registry names the car (an EU / Asian
 * import), the National Police wanted list and the UA auction lots (merged Prozorro-first by the API) may. The queries are
 * only enabled while a make / model / year is still missing, and share their keys with the wanted / auction sections.
 */
export function useVinFallback(data: VinDecodeResponse | undefined, fields: FieldMap): VinFallback {
  const registry = data?.registry?.actions[0]
  const missing =
    !!data &&
    ((!fields.get('Make') && !registry?.brand) ||
      (!fields.get('Model') && !registry?.model) ||
      (!fields.get('Model Year') && !registry?.makeYear))
  const vin = data?.vin ?? ''
  const wanted = useQuery({ ...wantedQuery(null, vin), enabled: missing }).data
  const auctions = useQuery({ ...auctionLotsQuery(null, vin), enabled: missing }).data

  const records = wanted?.records ?? []
  const vehicle = auctions?.vehicle
  const lots = auctions?.lots ?? []
  const auction = {
    brand: vehicle?.make ?? firstOf(lots.map(l => l.make)),
    model: vehicle?.model ?? firstOf(lots.map(l => l.model)),
    year: vehicle?.year ?? firstOf(lots.map(l => l.year))
  }
  // Auction lots name the year, the police feed does not; one source labels the whole hint, the auction wins when it has a make.
  const police = { brand: firstOf(records.map(r => r.brand)), model: firstOf(records.map(r => r.model)), year: null }
  const other: OtherSourceHint | undefined = auction.brand
    ? { ...auction, source: 'auction' }
    : police.brand
      ? { ...police, source: 'wanted' }
      : undefined
  return buildFallback(vin, fields, registry, other)
}
