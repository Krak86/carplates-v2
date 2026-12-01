import { describe, expect, it } from 'vitest'
import type { PhotoVehicle, PlateCandidate } from '@carplates/shared'

import { photoMismatch } from './photo-mismatch'

const box = { x: 0.4, y: 0.6, w: 0.1, h: 0.05 }
const candidates: PlateCandidate[] = [{ plate: 'ВЕ7116АА', raw: 'BE7116AA', score: 0.95, box }]
// A clearly red car (sRGB), well sampled.
const redCar: PhotoVehicle = { plateBox: box, cls: 'car', clsScore: 0.9, rgb: [196, 22, 28], colorScore: 0.6 }

const base = {
  vehicles: [redCar],
  candidates,
  currentPlate: 'BE7116AA',
  registry: { color: 'БІЛИЙ', kind: 'ЛЕГКОВИЙ', dReg: '2018-05-11' }
}

describe('photoMismatch', () => {
  it('names the colours when the car in the photo differs from the registry', () => {
    expect(photoMismatch(base)?.color).toEqual({ photo: 'red', registry: 'white' })
  })

  it('is quiet when the colour agrees', () => {
    expect(photoMismatch({ ...base, registry: { ...base.registry, color: 'ЧЕРВОНИЙ' } })).toBeNull()
  })

  it('matches the shown plate in any spelling (Latin route vs Cyrillic read)', () => {
    expect(photoMismatch({ ...base, currentPlate: 'ВЕ7116АА' })).not.toBeNull()
  })

  it('is quiet for a plate that is not one of the photo reads, or has no vehicle', () => {
    expect(photoMismatch({ ...base, currentPlate: 'AA0000AA' })).toBeNull()
    expect(photoMismatch({ ...base, vehicles: [] })).toBeNull()
    expect(photoMismatch({ ...base, vehicles: [{ ...redCar, plateBox: { ...box, x: 0.9 } }] })).toBeNull()
  })

  it('is quiet without a registry record or a shown plate', () => {
    expect(photoMismatch({ ...base, registry: null })).toBeNull()
    expect(photoMismatch({ ...base, currentPlate: null })).toBeNull()
  })

  it('is quiet when the registry record was operated after the photo was taken', () => {
    const meta = { takenAt: new Date('2016-01-01'), latitude: null, longitude: null }
    expect(photoMismatch({ ...base, meta })).toBeNull()
    const later = { takenAt: new Date('2020-01-01'), latitude: null, longitude: null }
    expect(photoMismatch({ ...base, meta: later })).not.toBeNull()
  })
})
