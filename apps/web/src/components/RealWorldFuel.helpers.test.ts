import type { FuelRealWorld } from '@carplates/shared'
import { afterEach, describe, expect, it } from 'vitest'

import {
  DEFAULT_COST_INPUTS,
  FUEL_COST_KEY,
  formatGap,
  priceKeyFor,
  readFuelCostInputs,
  totalYearlyCost,
  writeFuelCostInputs,
  yearlyCost,
  yearRange
} from './RealWorldFuel.helpers'

const base: FuelRealWorld = {
  scope: 'year',
  yearFrom: 2021,
  yearTo: 2023,
  fuelCategory: 'petrol',
  powertrain: 'ice',
  n: 100,
  small: false,
  rwL100P50: 7,
  rwKwh100P50: null
}

describe('fuel cost', () => {
  afterEach(() => localStorage.clear())

  it('computes consumption x km x price', () => {
    expect(yearlyCost(7, 15000, 60)).toBe(63000)
    expect(yearlyCost(null, 15000, 60)).toBeNull()
    expect(yearlyCost(7, null, 60)).toBeNull()
    expect(yearlyCost(7, 0, 60)).toBeNull()
  })

  it('adds the electricity part for a PHEV and needs its price', () => {
    const phev = { ...base, powertrain: 'phev', rwL100P50: 4, rwKwh100P50: 10 }
    const inputs = { ...DEFAULT_COST_INPUTS, petrol: 60, kwh: 8 }
    expect(totalYearlyCost(phev, inputs)).toBe(36000 + 12000)
    expect(totalYearlyCost(phev, { ...inputs, kwh: null })).toBeNull()
    expect(totalYearlyCost(base, { ...inputs, kwh: null })).toBe(63000)
  })

  it('maps the fuel category to a price field', () => {
    expect(priceKeyFor('diesel')).toBe('diesel')
    expect(priceKeyFor('petrol')).toBe('petrol')
    expect(priceKeyFor('other')).toBe('other')
  })

  it('round-trips the inputs and ignores a corrupt entry', () => {
    expect(readFuelCostInputs()).toEqual(DEFAULT_COST_INPUTS)
    writeFuelCostInputs({ ...DEFAULT_COST_INPUTS, km: 9000 })
    expect(readFuelCostInputs().km).toBe(9000)
    localStorage.setItem(FUEL_COST_KEY, '{"km":"x"}')
    expect(readFuelCostInputs()).toEqual(DEFAULT_COST_INPUTS)
  })

  it('formats the gap and the year range', () => {
    expect(formatGap(14.4)).toBe('+14')
    expect(formatGap(-3.2)).toBe('-3')
    expect(formatGap(0.2)).toBe('0')
    expect(yearRange(2021, 2023)).toBe('2021-2023')
    expect(yearRange(2022, 2022)).toBe('2022')
  })
})
