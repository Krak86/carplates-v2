import { useQuery } from '@tanstack/react-query'

import { extractVehicleInfo } from '@/components/VinResult.helpers'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { plateQuery, vinQuery } from '@/lib/queries'

import type { VinDecodeResponse } from '@carplates/shared'

import type { FunCardsParams, VehicleSource } from './helpers'

export type LookupPrefill =
  | { status: 'none' }
  | { status: 'loading'; key: string }
  | { status: 'ready'; key: string; source: VehicleSource }
  | { status: 'missed'; key: string; offline: boolean }

/**
 * The vehicle behind `?plate=` / `?vin=`, refetched with the result card's own queries (so it is usually cached).
 * A miss, an error or being offline is `missed`: the card keeps its random data and the route shows a note.
 */
export function useLookupPrefill(params: Pick<FunCardsParams, 'plate' | 'vin'>): LookupPrefill {
  const online = useOnlineStatus()
  const { plate, vin } = params
  const byPlate = useQuery({ ...plateQuery(plate ?? ''), enabled: !!plate })
  const byVin = useQuery({ ...vinQuery(vin ?? ''), enabled: !plate && !!vin })

  const key = plate ? `plate:${plate}` : vin ? `vin:${vin}` : ''
  if (!key) return { status: 'none' }
  const query = plate ? byPlate : byVin
  if (query.data) {
    const source: VehicleSource = plate
      ? (byPlate.data?.current ?? {})
      : (byVin.data?.registry?.actions[0] ?? vinSource(byVin.data))
    return { status: 'ready', key, source }
  }
  if (query.isError || !online) return { status: 'missed', key, offline: !online }
  return { status: 'loading', key }
}

function vinSource(data: VinDecodeResponse | undefined): VehicleSource {
  if (!data) return {}
  const { brand, model, year } = extractVehicleInfo(data)
  return { brand, model, makeYear: year, vin: data.vin }
}
