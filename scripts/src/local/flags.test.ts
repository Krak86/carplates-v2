import { describe, expect, it } from 'vitest'

import { assertKnownFlags, hasFlag, listFlag, parseChoices } from './flags.js'

describe('flags', () => {
  it('reads a flag', () => {
    expect(hasFlag(['--yes', '--skip', 'cms'], '--yes')).toBe(true)
    expect(hasFlag(['--skip', 'cms'], '--yes')).toBe(false)
  })

  it('reads space and equals lists, repeated flags add up', () => {
    expect(listFlag(['--skip', 'cms,alpr'], '--skip')).toEqual(['cms', 'alpr'])
    expect(listFlag(['--skip=cms, logs'], '--skip')).toEqual(['cms', 'logs'])
    expect(listFlag(['--skip', 'cms', '--skip', 'logs'], '--skip')).toEqual(['cms', 'logs'])
  })

  it('ignores a list flag with no value or followed by another flag', () => {
    expect(listFlag(['--skip'], '--skip')).toEqual([])
    expect(listFlag(['--skip', '--no-live'], '--skip')).toEqual([])
    expect(listFlag([], '--skip')).toEqual([])
  })

  it('accepts only allowed choices', () => {
    expect(parseChoices(['cms', 'alpr'], ['logs', 'cms', 'alpr'] as const, '--skip')).toEqual(['cms', 'alpr'])
    expect(() => parseChoices(['cmz'], ['logs', 'cms'] as const, '--skip')).toThrow(/unknown "cmz"/)
  })

  it('rejects unknown flags', () => {
    expect(() => assertKnownFlags(['--skip', 'cms', '--wat'], ['--skip'])).toThrow(/--wat/)
    expect(() => assertKnownFlags(['--skip=cms'], ['--skip'])).not.toThrow()
  })
})
