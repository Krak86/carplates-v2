import { describe, expect, it } from 'vitest'

import {
  PHOTO_COLOR_CONFUSABLE,
  comparePhotoToRegistry,
  photoVehicleSchema,
  photoVehiclesSchema,
  vehicleForPlateBox,
  type PhotoVehicle
} from './photoVehicle.js'
import { PAINT_HEX, hexToRgb } from './paintColor.js'
import { VEHICLE_COLORS } from './vehicleColor.js'

const paint = (hex: string): PhotoVehicle['rgb'] => [...hexToRgb(hex)] as [number, number, number]
const seen = (hex: string, extra: Partial<PhotoVehicle> = {}): PhotoVehicle => ({
  rgb: paint(hex),
  colorScore: 0.6,
  clsScore: 0.9,
  ...extra
})

describe('comparePhotoToRegistry colour', () => {
  it('is quiet when the photo matches the registry colour', () => {
    expect(comparePhotoToRegistry(seen(PAINT_HEX.white), { color: 'БІЛИЙ' })).toBeNull()
    expect(comparePhotoToRegistry(seen(PAINT_HEX.red), { color: 'ЧЕРВОНИЙ' })).toBeNull()
  })

  it('flags a clear difference with both canonical colours', () => {
    expect(comparePhotoToRegistry(seen(PAINT_HEX.red), { color: 'БІЛИЙ' })?.color).toEqual({
      photo: 'red',
      registry: 'white'
    })
    expect(comparePhotoToRegistry(seen(PAINT_HEX.green), { color: 'ЧЕРВОНИЙ' })?.color).toEqual({
      photo: 'green',
      registry: 'red'
    })
  })

  it('ignores the colour of a shaky vehicle match', () => {
    expect(comparePhotoToRegistry(seen(PAINT_HEX.red, { clsScore: 0.36 }), { color: 'БІЛИЙ' })).toBeNull()
  })

  it('never flags colours a camera cannot tell apart', () => {
    expect(comparePhotoToRegistry(seen(PAINT_HEX.gray), { color: 'БІЛИЙ' })).toBeNull()
    expect(comparePhotoToRegistry(seen(PAINT_HEX.black), { color: 'СІРИЙ' })).toBeNull()
    expect(comparePhotoToRegistry(seen(PAINT_HEX.orange), { color: 'ЧЕРВОНИЙ' })).toBeNull()
  })

  it('ignores a weak colour read, an unknown registry colour and a missing sample', () => {
    expect(comparePhotoToRegistry(seen(PAINT_HEX.red, { colorScore: 0.1 }), { color: 'БІЛИЙ' })).toBeNull()
    expect(comparePhotoToRegistry(seen(PAINT_HEX.red), { color: 'ІНШИЙ' })).toBeNull()
    expect(comparePhotoToRegistry(seen(PAINT_HEX.red), { color: null })).toBeNull()
    expect(comparePhotoToRegistry({ colorScore: 0.9 }, { color: 'БІЛИЙ' })).toBeNull()
  })
})

describe('comparePhotoToRegistry hue-only', () => {
  it('treats a washed-out photo colour as unknown', () => {
    // Registry red read as bluish grey (C ~8): no flag.
    expect(comparePhotoToRegistry(seen('#7d7f8a'), { color: 'ЧЕРВОНИЙ' })).toBeNull()
    expect(comparePhotoToRegistry(seen('#808080'), { color: 'ЧЕРВОНИЙ' })).toBeNull()
  })

  it('flags a saturated photo colour on a clear hue clash only', () => {
    expect(comparePhotoToRegistry(seen(PAINT_HEX.blue), { color: 'ЧЕРВОНИЙ' })?.color).toEqual({
      photo: 'blue',
      registry: 'red'
    })
    // Saturated red on a white registry record: achromatic registry, chromatic photo.
    expect(comparePhotoToRegistry(seen(PAINT_HEX.red), { color: 'БІЛИЙ' })?.color?.photo).toBe('red')
  })

  it('stays quiet when the hue is near the registry colour', () => {
    expect(comparePhotoToRegistry(seen('#d8452a'), { color: 'ЧЕРВОНИЙ' })).toBeNull()
  })
})

describe('comparePhotoToRegistry class', () => {
  it('flags a motorcycle registered as a passenger car and the other way round', () => {
    expect(comparePhotoToRegistry({ cls: 'car', clsScore: 0.9 }, { kind: 'МОТОЦИКЛ' })?.cls).toEqual({
      photo: 'car',
      registry: 'motorcycle'
    })
    expect(comparePhotoToRegistry({ cls: 'motorcycle', clsScore: 0.9 }, { kind: 'ЛЕГКОВИЙ' })?.cls).toEqual({
      photo: 'motorcycle',
      registry: 'passenger'
    })
  })

  it('accepts a van or pickup either way, and ignores a low class score', () => {
    expect(comparePhotoToRegistry({ cls: 'car', clsScore: 0.9 }, { kind: 'ВАНТАЖНИЙ' })).toBeNull()
    expect(comparePhotoToRegistry({ cls: 'truck', clsScore: 0.9 }, { kind: 'ЛЕГКОВИЙ' })).toBeNull()
    expect(comparePhotoToRegistry({ cls: 'car', clsScore: 0.3 }, { kind: 'МОТОЦИКЛ' })).toBeNull()
  })
})

describe('PHOTO_COLOR_CONFUSABLE', () => {
  it('names only registry colours, never a pair twice', () => {
    const keys = new Set<string>()
    for (const [a, b] of PHOTO_COLOR_CONFUSABLE) {
      expect(VEHICLE_COLORS).toContain(a)
      expect(VEHICLE_COLORS).toContain(b)
      expect(a).not.toBe(b)
      const key = [a, b].sort().join('|')
      expect(keys.has(key)).toBe(false)
      keys.add(key)
    }
  })
})

describe('vehicleForPlateBox', () => {
  const box = { x: 0.4, y: 0.6, w: 0.1, h: 0.05 }
  const vehicles: PhotoVehicle[] = [{ plateBox: { x: 0.1, y: 0.1, w: 0.1, h: 0.05 } }, { plateBox: { ...box } }]

  it('finds the vehicle whose plate box is the chip group box', () => {
    expect(vehicleForPlateBox(vehicles, box)).toBe(vehicles[1])
  })

  it('returns null without a match, a box or a list', () => {
    expect(vehicleForPlateBox(vehicles, { ...box, x: 0.9 })).toBeNull()
    expect(vehicleForPlateBox(vehicles, undefined)).toBeNull()
    expect(vehicleForPlateBox(undefined, box)).toBeNull()
    expect(vehicleForPlateBox([{ cls: 'car' }], box)).toBeNull()
  })
})

describe('schemas', () => {
  it('parses a full vehicle and an empty one (older server)', () => {
    const full = {
      plateBox: { x: 0.4, y: 0.6, w: 0.1, h: 0.05 },
      box: { x: 0.1, y: 0.2, w: 0.8, h: 0.7 },
      cls: 'car',
      clsScore: 0.91,
      rgb: [200, 10, 10],
      colorScore: 0.6
    }
    expect(photoVehicleSchema.parse(full)).toEqual(full)
    expect(photoVehicleSchema.parse({})).toEqual({})
    expect(photoVehiclesSchema.parse({}).vehicles).toBeUndefined()
  })

  it('rejects out-of-range values', () => {
    expect(photoVehicleSchema.safeParse({ rgb: [300, 0, 0] }).success).toBe(false)
    expect(photoVehicleSchema.safeParse({ cls: 'boat' }).success).toBe(false)
    expect(photoVehicleSchema.safeParse({ clsScore: 2 }).success).toBe(false)
  })
})
