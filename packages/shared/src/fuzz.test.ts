import { describe, it, expect } from 'vitest'

import { DEFAULT_FUZZ_RUNS, DEFAULT_FUZZ_SEED, readFuzzSettings } from './fuzz.js'

describe('readFuzzSettings', () => {
  it('uses the pinned defaults when nothing is set', () => {
    expect(readFuzzSettings({})).toEqual({ enabled: true, numRuns: DEFAULT_FUZZ_RUNS, seed: DEFAULT_FUZZ_SEED })
  })

  it('reads FUZZ_RUNS and FUZZ_SEED', () => {
    expect(readFuzzSettings({ FUZZ_RUNS: '20000', FUZZ_SEED: '7' })).toEqual({ enabled: true, numRuns: 20000, seed: 7 })
  })

  it('FUZZ_RUNS=0 is the kill switch', () => {
    expect(readFuzzSettings({ FUZZ_RUNS: '0' }).enabled).toBe(false)
  })

  it('treats an empty or invalid value as unset, never as the kill switch', () => {
    for (const bad of ['', 'abc', '-5', '1.5']) {
      expect(readFuzzSettings({ FUZZ_RUNS: bad, FUZZ_SEED: bad })).toEqual({
        enabled: true,
        numRuns: DEFAULT_FUZZ_RUNS,
        seed: DEFAULT_FUZZ_SEED
      })
    }
  })
})
