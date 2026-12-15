import { describe, expect, it } from 'vitest'

import {
  FI_MIN_DISPLAY_N,
  isFiKmReliable,
  isSmallFiSample,
  matchFiModel,
  selectFiRows,
  wantedFiFuels,
  type FiReferenceRow
} from './fiMatch.js'

const row = (kind: string, makeKey: string, modelKey: string): FiReferenceRow => ({
  kind,
  makeKey,
  modelKey,
  aliases: [],
  make: makeKey.toUpperCase(),
  model: modelKey.toUpperCase()
})

const ROWS = [
  row('car', 'toyota', 'corolla'),
  row('car', 'volkswagen', 'golf'),
  row('car', 'bmw', '3series'),
  row('motorcycle', 'honda', 'cbr600rr')
]

describe('matchFiModel', () => {
  it('matches the exact model key', () => {
    expect(matchFiModel(ROWS, 'toyota', 'COROLLA')?.row.modelKey).toBe('corolla')
  })

  it('maps BMW trim codes to the series key', () => {
    expect(matchFiModel(ROWS, 'bmw', '320D')?.row.modelKey).toBe('3series')
  })

  it('only matches passenger cars', () => {
    expect(matchFiModel(ROWS, 'honda', 'CBR600RR')).toBeNull()
  })

  it('returns null on a miss', () => {
    expect(matchFiModel(ROWS, 'vaz', '2107')).toBeNull()
  })
})

describe('isSmallFiSample', () => {
  it('flags groups under the display threshold', () => {
    expect(isSmallFiSample(FI_MIN_DISPLAY_N - 1)).toBe(true)
    expect(isSmallFiSample(FI_MIN_DISPLAY_N)).toBe(false)
  })
})

describe('wantedFiFuels', () => {
  it('maps the registry fuel text to Traficom fuel classes', () => {
    expect(wantedFiFuels('БЕНЗИН')).toEqual(['petrol'])
    expect(wantedFiFuels('ДИЗЕЛЬНЕ ПАЛИВО')).toEqual(['diesel'])
    expect(wantedFiFuels('ЕЛЕКТРО')).toEqual(['electric'])
    expect(wantedFiFuels('ЕЛЕКТРО АБО БЕНЗИН')).toEqual(['hev', 'phev'])
    expect(wantedFiFuels('БЕНЗИН АБО ГАЗ')).toEqual(['petrol', 'gas'])
  })

  it('has no preference for an unknown or missing fuel', () => {
    expect(wantedFiFuels('НЕ ВИЗНАЧЕНО')).toEqual([])
    expect(wantedFiFuels(null)).toEqual([])
  })
})

describe('isFiKmReliable', () => {
  it('needs the car to be old enough for a first inspection', () => {
    expect(isFiKmReliable(2022, 2026)).toBe(true)
    expect(isFiKmReliable(2023, 2026)).toBe(false)
    expect(isFiKmReliable(2005, 2026)).toBe(true)
  })
})

describe('selectFiRows', () => {
  const r = (firstUseYear: number, fuel: string, n: number) => ({ firstUseYear, fuel, n })
  const rows = [r(2015, 'petrol', 400), r(2016, 'petrol', 500), r(2015, 'diesel', 900), r(2016, 'diesel', 800)]

  it('keeps the registry fuel and picks the closest year', () => {
    const out = selectFiRows(rows, { year: 2016, fuel: 'БЕНЗИН' })
    expect(out?.fuel).toBe('petrol')
    expect(out?.picked.firstUseYear).toBe(2016)
    expect(out?.rows.map(x => x.firstUseYear)).toEqual([2015, 2016])
  })

  it('falls back to the best-sampled fuel when the registry fuel has no row', () => {
    expect(selectFiRows(rows, { year: 2016, fuel: 'ЕЛЕКТРО' })?.fuel).toBe('diesel')
    expect(selectFiRows(rows, { year: 2016 })?.fuel).toBe('diesel')
  })

  it('misses when no year is within the window', () => {
    expect(selectFiRows(rows, { year: 2005, fuel: 'БЕНЗИН' })).toBeNull()
    expect(selectFiRows([], { year: 2016 })).toBeNull()
  })

  it('prefers a well-sampled year over a thin one at the same distance', () => {
    const out = selectFiRows([r(2014, 'petrol', 400), r(2016, 'petrol', 4)], { year: 2015 })
    expect(out?.picked.firstUseYear).toBe(2014)
  })
})
