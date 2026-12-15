import { describe, expect, it } from 'vitest'

import { buildFuelRealOverview, fuelRealYearRows } from './fuelRealOverview.js'
import type { FuelRealStatsRow } from './fuelRealOverview.js'

const row = (over: Partial<FuelRealStatsRow>): FuelRealStatsRow => ({
  make: 'Skoda',
  model: 'Octavia',
  makeKey: 'skoda',
  modelKey: 'octavia',
  modelYear: 2022,
  fuelCategory: 'petrol',
  powertrain: 'ice',
  n: 1000,
  rwL100P50: 6,
  rwKwh100P50: null,
  officialL100P50: 5,
  gapPctP50: 20,
  edsPctP50: null,
  ...over
})

describe('fuelRealYearRows', () => {
  it('sorts by year then size and drops the gap of a PHEV', () => {
    const rows = fuelRealYearRows([
      row({ modelYear: 2023, n: 10 }),
      row({ modelYear: 2021, n: 500, powertrain: 'phev', gapPctP50: 180 }),
      row({ modelYear: 2021, n: 900 })
    ])
    expect(rows.map(r => [r.year, r.n])).toEqual([
      [2021, 900],
      [2021, 500],
      [2023, 10]
    ])
    expect(rows[1]?.gapPctP50).toBeNull()
    expect(rows[2]?.small).toBe(true)
  })
})

describe('buildFuelRealOverview', () => {
  const rows: FuelRealStatsRow[] = [
    row({ modelYear: 2021, n: 600, rwL100P50: 6 }),
    row({ modelYear: 2022, n: 400, rwL100P50: 7 }),
    row({
      make: 'Toyota',
      makeKey: 'toyota',
      model: 'Yaris',
      modelKey: 'yaris',
      n: 5000,
      rwL100P50: 4.5,
      gapPctP50: 10
    }),
    row({ make: 'Ford', makeKey: 'ford', model: 'Kuga', modelKey: 'kuga', n: 100, rwL100P50: 9 }),
    row({
      make: 'BMW',
      makeKey: 'bmw',
      model: '330e',
      modelKey: '330e',
      powertrain: 'phev',
      n: 800,
      rwL100P50: 3,
      rwKwh100P50: 7,
      gapPctP50: 150,
      edsPctP50: 30
    })
  ]
  const o = buildFuelRealOverview(rows)

  it('pools years with an n-weighted mean and ranks only models above the floor', () => {
    const petrol = o.boards.petrol
    expect(petrol.thirsty.map(m => m.model)).toEqual(['Octavia', 'Yaris'])
    expect(petrol.thirsty[0]).toMatchObject({ n: 1000, rwL100P50: 6.4 })
    expect(petrol.frugal[0]?.model).toBe('Yaris')
    expect(o.rankedModels).toBe(2)
    expect(o.boards.diesel.thirsty).toEqual([])
  })

  it('keeps PHEV out of gaps, brands and boards, and reports the electric share', () => {
    expect(o.groups.find(g => g.powertrain === 'phev')?.gapPctP50).toBeNull()
    expect(o.brands.map(b => b.make)).toEqual(['Toyota'])
    expect(o.phev.electricShare).toBe(30)
    expect(o.phev.models[0]).toMatchObject({ model: '330e', rwKwh100P50: 7 })
  })

  it('lists a brand only from the vehicle floor', () => {
    expect(o.brands.some(b => b.make === 'Ford')).toBe(false)
    expect(o.yearFrom).toBe(2021)
  })
})
