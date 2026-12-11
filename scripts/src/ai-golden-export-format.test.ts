import { describe, expect, it } from 'vitest'

import { formatGoldenEntry, selectExportable, type PromotedMiss } from './ai-golden-export-format.js'

const row = (over: Partial<PromotedMiss> = {}): PromotedMiss => ({
  queryNorm: 'how to check a vin',
  lang: 'en',
  promoteExpect: 'help/search',
  triageLabel: 'needs_chunk',
  hits: 4,
  ...over
})

describe('formatGoldenEntry', () => {
  it('prints a paste-ready line with prefixes as an array', () => {
    expect(formatGoldenEntry(row())).toBe(
      "  { q: 'how to check a vin', lang: 'en', expect: ['help/search'] }, // needs_chunk, seen 4x"
    )
  })
  it("prints 'miss' as a string and splits a comma list", () => {
    expect(formatGoldenEntry(row({ promoteExpect: 'miss', triageLabel: 'off_topic' }))).toContain("expect: 'miss' }")
    expect(formatGoldenEntry(row({ promoteExpect: 'help/a, help/b' }))).toContain("expect: ['help/a', 'help/b']")
  })
  it('escapes quotes and backslashes', () => {
    expect(formatGoldenEntry(row({ queryNorm: "it's a\\b" }))).toContain("q: 'it\\'s a\\\\b'")
  })
})

describe('selectExportable', () => {
  it('skips masked queries and queries already in the golden set (any case)', () => {
    const rows = [
      row(),
      row({ queryNorm: 'plate ***' }),
      row({ queryNorm: 'Where is the VIN' }),
      row({ queryNorm: 'new one' })
    ]
    const res = selectExportable(rows, [{ q: 'where is the vin', lang: 'en' }])
    expect(res.entries.map(r => r.queryNorm)).toEqual(['how to check a vin', 'new one'])
    expect(res.skippedMasked).toHaveLength(1)
    expect(res.skippedKnown).toHaveLength(1)
  })
  it('treats the same text in another language as new', () => {
    expect(selectExportable([row({ lang: 'ua' })], [{ q: 'how to check a vin', lang: 'en' }]).entries).toHaveLength(1)
  })
})
