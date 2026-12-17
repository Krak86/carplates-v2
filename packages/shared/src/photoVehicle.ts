import { z } from 'zod'

import { isClosePaint, labOf, paintBucketOf, PAINT_HEX } from './paintColor.js'
import { resolveVehicleColor, type VehicleColor } from './vehicleColor.js'
import { resolveVehicleKind } from './vehicleKind.js'

/**
 * The car found around a plate in an uploaded photo (own ALPR, `services/alpr/vehicle.py`) and the check against the
 * registry record of that plate. Own file, not `schemas.ts`: editing `schemas.ts` discards saved offline data.
 * Every field is `.nullable().optional()` so an older server or cache still parses.
 */

/** COCO classes the detector keeps; the service maps them to these names. */
export const PHOTO_VEHICLE_CLASSES = ['car', 'truck', 'bus', 'motorcycle'] as const
export type PhotoVehicleClass = (typeof PHOTO_VEHICLE_CLASSES)[number]

const fraction = z.number().min(0).max(1)
const boxSchema = z.object({ x: fraction, y: fraction, w: fraction, h: fraction })
const channel = z.number().min(0).max(255)

export const photoVehicleSchema = z.object({
  /** The plate's own box (0-1 fractions): how the web matches a vehicle to a plate chip group. */
  plateBox: boxSchema.nullable().optional(),
  /** The car's box (0-1 fractions). */
  box: boxSchema.nullable().optional(),
  cls: z.enum(PHOTO_VEHICLE_CLASSES).nullable().optional(),
  clsScore: fraction.nullable().optional(),
  /** Median sRGB of the painted body. The bucket logic stays here, not in the service. */
  rgb: z.tuple([channel, channel, channel]).nullable().optional(),
  /** Share of the sampled band that was usable paint (not glass, tyre, shadow or glare). */
  colorScore: fraction.nullable().optional()
})
export type PhotoVehicle = z.infer<typeof photoVehicleSchema>

/** Extra response field of the plate recognizer, read apart from the shared candidates schema. */
export const photoVehiclesSchema = z.object({ vehicles: z.array(photoVehicleSchema).optional() })

/** Below this share of usable paint pixels the colour read is not trusted. Tuned by `services/alpr/scripts/eval-vehicle.mjs`. */
export const MIN_COLOR_SCORE = 0.25
/**
 * Below this CIELAB chroma the photo colour is "unknown" and never flagged: even after the plate-white cast correction
 * (`vehicle.py` `plate_cast`) the sampled paint is washed out by sky / bonnet reflections. Eval (47 genuine pairs): 10 gives 0 % false
 * mismatch and ~13 % swap recall; 6-8 starts flagging genuine cars (2.1-4.3 %), 30 left only 2 % recall.
 */
export const MIN_PHOTO_CHROMA = 10
/** A chromatic photo colour must be this many degrees of CIELAB hue away from a chromatic registry colour to be flagged. */
export const MIN_HUE_CLASH_DEG = 60

const CHROMATIC_COLORS: ReadonlyArray<VehicleColor> = ['red', 'orange', 'yellow', 'green', 'blue', 'purple']

const hueOf = (lab: readonly [number, number, number]): number => (Math.atan2(lab[2], lab[1]) * 180) / Math.PI

/** Smallest angle between two hues, 0-180 degrees. */
const hueGap = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** Below this detector score the class is not trusted. */
export const MIN_CLASS_SCORE = 0.6

/**
 * Pairs of colours a camera, a light or a wash cannot tell apart reliably (and the registry itself mixes up): a photo
 * bucket in a pair with the registry colour is never a mismatch.
 */
export const PHOTO_COLOR_CONFUSABLE: ReadonlyArray<readonly [VehicleColor, VehicleColor]> = [
  ['white', 'gray'],
  ['gray', 'black'],
  ['blue', 'black'],
  ['blue', 'gray'],
  ['beige', 'white'],
  ['beige', 'gray'],
  ['beige', 'yellow'],
  ['brown', 'black'],
  ['brown', 'beige'],
  ['brown', 'gray'],
  ['orange', 'red'],
  ['orange', 'yellow'],
  ['green', 'black'],
  ['green', 'gray'],
  ['purple', 'blue'],
  ['purple', 'black'],
  ['purple', 'red']
]

const isConfusable = (a: VehicleColor, b: VehicleColor): boolean =>
  PHOTO_COLOR_CONFUSABLE.some(([p, q]) => (p === a && q === b) || (p === b && q === a))

export type PhotoMismatch = {
  /** Photo body colour bucket vs the registry colour: both canonical `VehicleColor`s. */
  color?: { photo: VehicleColor; registry: VehicleColor }
  /** Photo vehicle class vs the registry kind. */
  cls?: { photo: PhotoVehicleClass; registry: string }
}

export type RegistrySide = { color?: string | null; kind?: string | null }

/** What each class may legitimately be filed as in the registry (a van or pickup is `car` in the photo, `truck` in the registry). */
const KINDS_FOR_CLASS: Readonly<Record<PhotoVehicleClass, ReadonlyArray<string>>> = {
  car: ['passenger', 'truck', 'bus', 'specialized', 'special', 'trailer', 'semiTrailer', 'undetermined'],
  truck: ['truck', 'bus', 'passenger', 'specialized', 'special', 'trailer', 'semiTrailer', 'undetermined'],
  bus: ['bus', 'truck', 'passenger', 'specialized', 'special', 'trailer', 'semiTrailer', 'undetermined'],
  motorcycle: ['motorcycle', 'moped', 'quad', 'tricycle', 'motoTricycle', 'undetermined']
}

/**
 * Compares the car in the photo with the registry record. Returns only a clear difference (never a guess), else `null`.
 * Wording on screen must stay "looks different - worth checking": paint can be changed legally and a photo can be old.
 */
export function comparePhotoToRegistry(photo: PhotoVehicle, registry: RegistrySide): PhotoMismatch | null {
  const mismatch: PhotoMismatch = {}

  const registryColor = resolveVehicleColor(registry.color)
  // A shaky vehicle match (low class score) may be the wrong object: its paint is not trusted either.
  if (
    registryColor &&
    photo.rgb &&
    (photo.colorScore ?? 0) >= MIN_COLOR_SCORE &&
    (photo.clsScore ?? 0) >= MIN_CLASS_SCORE
  ) {
    const lab = labOf(photo.rgb)
    const bucket = paintBucketOf(lab)
    const chromatic = Math.hypot(lab[1], lab[2]) >= MIN_PHOTO_CHROMA
    const hueClash =
      !CHROMATIC_COLORS.includes(registryColor) ||
      hueGap(hueOf(lab), hueOf(labOf(PAINT_HEX[registryColor]))) > MIN_HUE_CLASH_DEG
    if (chromatic && hueClash && !isClosePaint(lab, registryColor) && !isConfusable(bucket, registryColor)) {
      mismatch.color = { photo: bucket, registry: registryColor }
    }
  }

  const kind = resolveVehicleKind(registry.kind)
  if (kind && photo.cls && (photo.clsScore ?? 0) >= MIN_CLASS_SCORE && !KINDS_FOR_CLASS[photo.cls].includes(kind)) {
    mismatch.cls = { photo: photo.cls, registry: kind }
  }

  return mismatch.color || mismatch.cls ? mismatch : null
}

const EDGE_EPSILON = 1e-3

/** The vehicle read for the plate group drawn at `box` (same 0-1 box the chips share), or `null`. */
export function vehicleForPlateBox(
  vehicles: ReadonlyArray<PhotoVehicle> | null | undefined,
  box: { x: number; y: number; w: number; h: number } | null | undefined
): PhotoVehicle | null {
  if (!vehicles || !box) return null
  return (
    vehicles.find(v => {
      const b = v.plateBox
      return (
        !!b &&
        Math.abs(b.x - box.x) < EDGE_EPSILON &&
        Math.abs(b.y - box.y) < EDGE_EPSILON &&
        Math.abs(b.w - box.w) < EDGE_EPSILON &&
        Math.abs(b.h - box.h) < EDGE_EPSILON
      )
    }) ?? null
  )
}
