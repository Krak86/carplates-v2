import { comparePhotoToRegistry, normalizePlate, vehicleForPlateBox } from '@carplates/shared'
import type { PhotoMeta, PhotoMismatch, PhotoVehicle, PlateCandidate } from '@carplates/shared'

type Registry = { color: string | null; kind?: string | null; dReg?: string | null }

type Input = {
  vehicles: readonly PhotoVehicle[]
  candidates: readonly PlateCandidate[]
  /** The plate the route shows now (any spelling): the photo's car is compared with ITS registry record. */
  currentPlate: string | null
  registry: Registry | null | undefined
  meta?: PhotoMeta | null
}

/**
 * Where the car in an uploaded photo clearly differs from the registry record of the plate on screen, else null.
 * Pure and derived during render. Quiet when the photo is older than the record's last operation (a repaint or a new
 * owner after the photo is not a mismatch), when the shown plate is not one of this photo's reads, or when the ALPR
 * saw no car for it.
 */
export function photoMismatch({ vehicles, candidates, currentPlate, registry, meta }: Input): PhotoMismatch | null {
  if (!registry || !currentPlate || vehicles.length === 0) return null
  const key = normalizePlate(currentPlate)
  const candidate = candidates.find(c => normalizePlate(c.plate) === key)
  const vehicle = vehicleForPlateBox(vehicles, candidate?.box)
  if (!vehicle) return null

  const operated = registry.dReg ? new Date(registry.dReg) : null
  if (meta?.takenAt && operated && !Number.isNaN(operated.getTime()) && operated > meta.takenAt) return null

  return comparePhotoToRegistry(vehicle, registry)
}
