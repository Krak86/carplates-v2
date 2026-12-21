import * as fc from 'fast-check'
import { describe, it, expect } from 'vitest'

import { readFuzzSettings } from './fuzz.js'
import { classifyQuery, isVin } from './plate.js'
import { extractVins, vinCheckDigitOk, type OcrLine } from './vin-read.js'

// Property-based tests (fast-check), see plate.fuzz.test.ts. `extractVins` reads text OCR'd from user-uploaded photos, so any
// string can reach it; `isVin` / `classifyQuery` read the search box.
const FUZZ = readFuzzSettings(process.env)
const run = { numRuns: FUZZ.numRuns, seed: FUZZ.seed }

// ISO 3779 alphabet: no I, O, Q.
const VIN_CHARS = Array.from('ABCDEFGHJKLMNPRSTUVWXYZ0123456789')
const vinChar = fc.constantFrom(...VIN_CHARS)
const vinBody = fc.array(vinChar, { minLength: 17, maxLength: 17 })
const vin = vinBody.map(chars => chars.join(''))

// Real manufacturer prefixes: for an unknown one, extractVins deliberately swaps a look-alike letter (U/V, M/N, ...) to a known one.
const KNOWN_WMIS = ['WVW', 'WBA', 'WAU', 'VF1', 'ZFA', 'JTD', 'KMH', 'TMB', 'YV1', 'SAL']

/** A VIN-shaped string whose last 4 characters are digits (the form `extractVins` trusts) and whose check digit is right. */
const checkedVin = fc
  .tuple(
    fc.constantFrom(...KNOWN_WMIS),
    fc.array(vinChar, { minLength: 5, maxLength: 5 }),
    fc.array(vinChar, { minLength: 4, maxLength: 4 }),
    fc.array(fc.constantFrom(...Array.from('0123456789')), { minLength: 4, maxLength: 4 })
  )
  .map(([wmi, rest, mid, tail]) => {
    const withDigit = (d: string): string => wmi + rest.join('') + d + mid.join('') + tail.join('')
    // Position 9 has weight 0, so exactly one of these 11 candidates passes (checked in the property below).
    return Array.from('0123456789X', withDigit).find(candidate => vinCheckDigitOk(candidate)) ?? withDigit('0')
  })

const box = fc.record({ x: fc.double(), y: fc.double(), w: fc.double(), h: fc.double() })
const ocrLine: fc.Arbitrary<OcrLine> = fc.record(
  { text: fc.string({ unit: 'binary' }), score: fc.double(), box },
  { requiredKeys: ['text', 'score'] }
)

describe.skipIf(!FUZZ.enabled)('isVin / classifyQuery (fuzz)', () => {
  it('never throws, whatever is typed', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary' }), input => {
        expect(['vin', 'plate']).toContain(classifyQuery(input))
      }),
      run
    )
  })

  it('accepts a VIN in any case with whitespace inside', async () => {
    await fc.assert(
      fc.property(vin, fc.boolean(), fc.constantFrom('', ' ', '\t', '\u00A0'), (value, lower, space) => {
        const typed = Array.from(lower ? value.toLowerCase() : value).join(space)
        expect(isVin(typed)).toBe(true)
        expect(classifyQuery(typed)).toBe('vin')
      }),
      run
    )
  })

  it('rejects 17 characters containing I, O or Q, and any other length', async () => {
    await fc.assert(
      fc.property(vin, fc.nat({ max: 16 }), fc.constantFrom('I', 'O', 'Q'), (value, at, bad) => {
        expect(isVin(value.slice(0, at) + bad + value.slice(at + 1))).toBe(false)
        expect(isVin(value.slice(1))).toBe(false)
        expect(isVin(value + 'A')).toBe(false)
      }),
      run
    )
  })
})

describe.skipIf(!FUZZ.enabled)('vinCheckDigitOk (fuzz)', () => {
  it('never throws on any string', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary' }), input => {
        expect(typeof vinCheckDigitOk(input)).toBe('boolean')
      }),
      run
    )
  })

  it('accepts exactly one value in the check-digit position', async () => {
    await fc.assert(
      fc.property(vinBody, chars => {
        const passing = Array.from('0123456789X').filter(d =>
          vinCheckDigitOk([...chars.slice(0, 8), d, ...chars.slice(9)].join(''))
        )
        expect(passing).toHaveLength(1)
      }),
      run
    )
  })
})

describe.skipIf(!FUZZ.enabled)('extractVins (fuzz)', () => {
  it('never throws on arbitrary OCR text, scores and boxes, and only returns real VINs once each', async () => {
    await fc.assert(
      fc.property(fc.array(ocrLine, { maxLength: 6 }), lines => {
        const reads = extractVins(lines)
        for (const read of reads) expect(isVin(read.vin)).toBe(true)
        expect(new Set(reads.map(read => read.vin)).size).toBe(reads.length)
      }),
      run
    )
  })

  it('recovers a clean VIN printed on its own line, with noise lines around it', async () => {
    await fc.assert(
      fc.property(checkedVin, fc.array(fc.stringMatching(/^[a-z ]{0,30}$/), { maxLength: 3 }), (value, noise) => {
        const lines: OcrLine[] = [...noise.map(text => ({ text, score: 0.5 })), { text: value, score: 0.9 }]
        expect(extractVins(lines).map(read => read.vin)).toContain(value)
      }),
      run
    )
  })
})
