import { photoVehicleSchema } from '@carplates/shared'
import type { PhotoVehicle } from '@carplates/shared'

import type { PlateReaderResult } from './recognize.types.js'

/**
 * One vehicle per distinct plate box, from the ALPR's untrusted JSON. A result without a box or with a malformed
 * `vehicle` is skipped (the check is best-effort: it never fails a recognition). The plate box is attached here so the
 * web can match a vehicle to its plate chip group; alternative reads share the primary's box and so collapse into one.
 */
export function photoVehiclesOf(results: readonly PlateReaderResult[]): PhotoVehicle[] {
  const byBox = new Map<string, PhotoVehicle>()
  for (const { box, vehicle } of results) {
    if (!box || vehicle == null) continue
    const parsed = photoVehicleSchema.safeParse(vehicle)
    if (!parsed.success) continue
    const key = `${box.x}|${box.y}|${box.w}|${box.h}`
    if (!byBox.has(key)) byBox.set(key, { ...parsed.data, plateBox: box })
  }
  return [...byBox.values()]
}
