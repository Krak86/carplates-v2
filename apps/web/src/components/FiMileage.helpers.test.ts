import type { FiMatch, FiYear } from '@carplates/shared'
import { describe, expect, it } from 'vitest'

import {
  ageOf,
  countYears,
  fiMatchToRdwSpecs,
  kmVerdict,
  labelStep,
  mileageYears,
  parseKm,
  roundKm
} from './FiMileage.helpers'

const year = (y: number, n: number, p50: number | null, reliable: boolean | null): FiYear => ({
  year: y,
  n,
  kmN: p50 == null ? 0 : n,
  km: p50 == null ? null : { p25: p50 - 10, p50, p75: p50 + 10 },
  kmReliable: reliable
})

describe('fi mileage helpers', () => {
  it('keeps only reliable years with a median for the km chart', () => {
    const years = [year(2010, 50, 200000, true), year(2024, 80, 9000, false), year(2012, 40, null, true)]
    expect(mileageYears(years).map(y => y.year)).toEqual([2010])
    expect(mileageYears(null)).toEqual([])
  })

  it('counts years with cars and computes age and label step', () => {
    expect(countYears([year(2010, 0, null, null), year(2011, 5, null, null)]).map(y => y.year)).toEqual([2011])
    expect(ageOf(2015, 2026)).toBe(11)
    expect(ageOf(2030, 2026)).toBe(0)
    expect(labelStep(5)).toBe(1)
    expect(labelStep(30)).toBe(4)
    expect(roundKm(120_499)).toBe(120_000)
  })

  it('parses a typed mileage, with or without thousands separators', () => {
    for (const s of ['120000', ' 120 000 ', '120,000', '120.000', '120\u00a0000']) expect(parseKm(s)).toBe(120000)
    for (const s of ['', 'abc', '-5', '120.5', '12,00', '12345678']) expect(parseKm(s)).toBeNull()
  })

  it('places a mileage against the shown (rounded) middle half', () => {
    expect(kmVerdict(99_999, 100_400, 180_000)).toBe('below')
    expect(kmVerdict(100_000, 100_400, 180_000)).toBe('within')
    expect(kmVerdict(180_000, 100_400, 179_600)).toBe('within')
    expect(kmVerdict(180_001, 100_400, 180_000)).toBe('above')
  })

  it('turns Traficom specs into an RDW-shaped block, or null when empty', () => {
    const base = { year: 2012, n: 400 } as FiMatch
    const specs = fiMatchToRdwSpecs({
      ...base,
      specs: { powerKw: 81, displacementCc: 1598, massKg: 1280, seats: 5, co2GKm: null }
    })
    expect(specs?.powerKw).toEqual({ min: 81, median: 81, max: 81 })
    expect(specs?.co2GKm).toBeNull()
    expect(specs?.n).toBe(400)
    expect(fiMatchToRdwSpecs({ ...base, specs: null })).toBeNull()
    expect(fiMatchToRdwSpecs({ ...base, specs: { powerKw: null } })).toBeNull()
  })
})
