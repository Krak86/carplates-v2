import { describe, expect, it } from 'vitest'

import { FI_MIN_DISPLAY_N, isSmallFiSample, matchFiModel, type FiReferenceRow } from './fiMatch.js'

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
