import { describe, expect, it } from 'vitest'
import type { FiStatsResponse, FuelEconomyWithRealResponse } from '@carplates/shared'

import { buildFiMileageSections, buildRealWorldSection } from '@/lib/export-open-data'
import type { Translate } from '@/lib/export-report'

const t: Translate = (key, options) => (options ? `${key}:${Object.values(options).join(',')}` : key)

const realWorld = {
  scope: 'year',
  yearFrom: 2021,
  yearTo: 2023,
  fuelCategory: 'petrol',
  powertrain: 'ice',
  n: 1200,
  small: false,
  rwL100P25: 6.1,
  rwL100P50: 6.8,
  rwL100P75: 7.5,
  officialL100P50: 5.9,
  gapPctP50: 15
} as const

const fuel = (rw: unknown): FuelEconomyWithRealResponse => ({ realWorld: rw }) as FuelEconomyWithRealResponse

describe('buildRealWorldSection', () => {
  it('is null without an OBFCM block', () => {
    expect(buildRealWorldSection({ fuel: null }, t, 'en')).toBeNull()
    expect(buildRealWorldSection({ fuel: fuel(null) }, t, 'en')).toBeNull()
  })

  it('lists the measured figure, the official one and the gap', () => {
    const s = buildRealWorldSection({ fuel: fuel(realWorld) }, t, 'en')
    expect(s?.id).toBe('real-fuel')
    const labels = s?.rows.map(r => r.label) ?? []
    expect(labels).toContain('co2.unitL100')
    expect(labels).toContain('fuelReal.colGap')
    expect(s?.rows.find(r => r.label === 'co2.unitL100')?.value).toBe('6.8')
  })

  it('shows kWh and the electric share, no gap, for a plug-in hybrid', () => {
    const s = buildRealWorldSection(
      { fuel: fuel({ ...realWorld, powertrain: 'phev', rwKwh100P50: 18, edsPctP50: 40, gapPctP50: null }) },
      t,
      'en'
    )
    const labels = s?.rows.map(r => r.label) ?? []
    expect(labels).toContain('co2.unitKwh100')
    expect(labels).not.toContain('fuelReal.colGap')
    expect(labels.some(l => l.startsWith('fuelReal.electricShare'))).toBe(true)
  })
})

describe('buildFiMileageSections', () => {
  const match = {
    makeName: 'TOYOTA',
    modelName: 'AURIS',
    how: 'exact',
    crossMake: false,
    fuel: 'petrol',
    year: 2012,
    exactYear: true,
    n: 500,
    small: false,
    sourceYear: 2026,
    sourceDate: '2026-01-01',
    mileage: { kmN: 400, p25: 140000, p50: 162000, p75: 190000 },
    byYear: [
      { year: 2011, n: 300, kmN: 200, km: { p25: 1, p50: 170000, p75: 3 }, kmReliable: true },
      { year: 2012, n: 500, kmN: 400, km: { p25: 1, p50: 162000, p75: 3 }, kmReliable: true }
    ],
    colours: [{ key: '9', share: 0.4 }],
    bodyTypes: []
  }

  it('is empty on a miss', () => {
    expect(buildFiMileageSections({ fuel: null, fiStats: null }, t, 'en')).toEqual([])
    expect(
      buildFiMileageSections({ fuel: null, fiStats: { brand: 'A', model: 'B', year: 1, match: null } }, t, 'en')
    ).toEqual([])
  })

  it('builds a summary and a per-year table', () => {
    const fiStats = { brand: 'TOYOTA', model: 'AURIS', year: 2012, match } as unknown as FiStatsResponse
    const sections = buildFiMileageSections({ fuel: null, fiStats }, t, 'en')
    expect(sections.map(s => s.id)).toEqual(['fi-mileage', 'fi-by-year'])
    const table = sections[1]
    expect(table?.type === 'table' && table.rows).toHaveLength(2)
  })
})
