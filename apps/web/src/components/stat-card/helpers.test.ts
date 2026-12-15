import type { FiMatch, FuelRealWorld } from '@carplates/shared'
import { describe, expect, it } from 'vitest'

import { realVsLabelSpec, roundHundreds, statCardFileName, typicalKmSpec } from './helpers'
import { wrapText } from './draw'

const t = (key: string, o?: Record<string, unknown>): string => (o ? `${key}:${JSON.stringify(o)}` : key)

const rw = (over: Partial<FuelRealWorld> = {}): FuelRealWorld => ({
  scope: 'year',
  yearFrom: 2021,
  yearTo: 2023,
  fuelCategory: 'petrol',
  powertrain: 'ice',
  n: 1200,
  small: false,
  rwL100P50: 7.84,
  officialL100P50: 6.6,
  gapPctP50: 18.4,
  ...over
})

describe('realVsLabelSpec', () => {
  it('shows the real figure, the signed gap and the official line', () => {
    const spec = realVsLabelSpec(rw(), 'Skoda Octavia', 'en', t)!
    expect(spec.big).toBe('7.8')
    expect(spec.pill).toContain('"pct":"+18"')
    expect(spec.lines[0]).toContain('"v":"6.6"')
    expect(spec.name).toBe('Skoda Octavia')
  })

  it('gives a PHEV kWh and the electric share, never a gap', () => {
    const spec = realVsLabelSpec(
      rw({ powertrain: 'phev', rwKwh100P50: 18.2, gapPctP50: null, edsPctP50: 29 }),
      'BMW 330e',
      'en',
      t
    )!
    expect(spec.unit).toBe('co2.unitKwh100')
    expect(spec.big).toBe('18.2')
    expect(spec.pill).toBeNull()
    expect(spec.lines.some(l => l.startsWith('fuelReal.electricShare'))).toBe(true)
  })

  it('makes no card from a small sample or a missing figure', () => {
    expect(realVsLabelSpec(rw({ small: true }), 'X', 'en', t)).toBeNull()
    expect(realVsLabelSpec(rw({ rwL100P50: null }), 'X', 'en', t)).toBeNull()
  })
})

const fi = (over: Partial<FiMatch> = {}): FiMatch =>
  ({
    makeName: 'Toyota',
    modelName: 'Yaris',
    year: 2016,
    sourceYear: 2026,
    small: false,
    mileage: { kmN: 900, p25: 80000, p50: 142000, p75: 190000 },
    ...over
  }) as FiMatch

describe('typicalKmSpec', () => {
  it('divides the median by the age and rounds to 100 km', () => {
    const spec = typicalKmSpec(fi(), 'en', t)!
    expect(spec.big).toBe('14,200')
    expect(spec.name).toBe('Toyota Yaris')
    expect(spec.lines.at(-1)).toBe('statCard.km.note')
  })

  it('is null without a median, for a car under a year old and for a small sample', () => {
    expect(typicalKmSpec(fi({ mileage: null }), 'en', t)).toBeNull()
    expect(typicalKmSpec(fi({ year: 2026 }), 'en', t)).toBeNull()
    expect(typicalKmSpec(fi({ small: true }), 'en', t)).toBeNull()
  })
})

describe('helpers', () => {
  it('rounds and names the file', () => {
    expect(roundHundreds(14249)).toBe(14200)
    expect(statCardFileName(realVsLabelSpec(rw(), 'Škoda Octavia', 'en', t)!)).toBe(
      'carsua-real-vs-label-Škoda-Octavia.png'
    )
  })

  it('wraps by width and ends the last line with an ellipsis', () => {
    const measure = (s: string): number => s.length
    expect(wrapText(measure, 'aaa bbb ccc', 7, 3)).toEqual(['aaa bbb', 'ccc'])
    expect(wrapText(measure, 'aaa bbb ccc ddd', 7, 2)).toEqual(['aaa bbb', 'ccc ddd'])
    expect(wrapText(measure, 'aaa bbb ccc ddd eee', 7, 2)[1]).toMatch(/…$/)
  })
})
