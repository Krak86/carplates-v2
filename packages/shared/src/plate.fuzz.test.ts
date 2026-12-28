import * as fc from 'fast-check'
import { describe, it, expect } from 'vitest'

import { readFuzzSettings } from './fuzz.js'
import {
  classifyQuery,
  denormalizePlate,
  findPlateOrVin,
  isUaPlate,
  isVin,
  normalizePlate,
  repairOcrPlate
} from './plate.js'

// Property-based tests (fast-check). They sit beside plate.test.ts, which documents the intended examples; these state what
// must hold for ANY input. A counterexample found here is fixed in plate.ts and then pinned in `examples` (see fuzz.ts).
const FUZZ = readFuzzSettings(process.env)
const run = { numRuns: FUZZ.numRuns, seed: FUZZ.seed }

// The 12 Cyrillic letters that look like Latin ones and the only letters of a classic Ukrainian plate.
const LETTERS = Array.from('АВСЕНІКМОРТХ')
const DIGITS = Array.from('0123456789')
const SHAPES = ['LLDDDDLL', 'DDLLDDDD', 'LLLLDDDD'] as const

const letter = fc.constantFrom(...LETTERS)
const digit = fc.constantFrom(...DIGITS)

/** A canonical plate (Cyrillic, upper case) in one of the shapes the registry and the OCR repair know. */
const plateOf = (shapes: readonly string[]): fc.Arbitrary<string> =>
  fc
    .tuple(
      fc.constantFrom(...shapes),
      fc.array(letter, { minLength: 8, maxLength: 8 }),
      fc.array(digit, { minLength: 8, maxLength: 8 })
    )
    .map(([shape, ls, ds]) => Array.from(shape, (kind, i) => (kind === 'L' ? ls[i] : ds[i])).join(''))

const canonicalPlate = plateOf(SHAPES)

// What users paste: any script per character (Latin twin or Cyrillic), any case, and separators between characters.
const SEPARATORS = ['', '', '', ' ', '  ', '/', ' / ', '\t', '\n', '\u00A0', '\uFEFF', '\u2003']
// Format characters browsers and chat apps leave in copied text; they render as nothing.
const INVISIBLE = ['\u200B', '\u200C', '\u200D', '\u2060', '\u00AD', '\u200E', '\u200F']

const spelled = (separators: readonly string[]): fc.Arbitrary<{ plate: string; typed: string }> =>
  fc
    .tuple(
      canonicalPlate,
      fc.array(fc.record({ latin: fc.boolean(), lower: fc.boolean(), before: fc.constantFrom(...separators) }), {
        minLength: 8,
        maxLength: 8
      }),
      fc.constantFrom(...separators)
    )
    .map(([plate, picks, tail]) => {
      const typed = Array.from(plate, (c, i) => {
        const pick = picks[i]
        const script = pick?.latin ? denormalizePlate(c) : c
        return (pick?.before ?? '') + (pick?.lower ? script.toLowerCase() : script)
      }).join('')
      return { plate, typed: typed + tail }
    })

describe.skipIf(!FUZZ.enabled)('normalizePlate (fuzz)', () => {
  it('never throws and always returns a string, whatever is typed', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary' }), input => {
        expect(typeof normalizePlate(input)).toBe('string')
        expect(typeof denormalizePlate(input)).toBe('string')
        expect(typeof repairOcrPlate(input)).toBe('string')
      }),
      run
    )
  })

  it('is idempotent: a normalized key is its own normal form', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary' }), input => {
        const once = normalizePlate(input)
        expect(normalizePlate(once)).toBe(once)
      }),
      run
    )
  })

  it('leaves no whitespace or slash in the key', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary' }), input => {
        expect(normalizePlate(input)).not.toMatch(/[\s/]/u)
      }),
      run
    )
  })

  it('folds Latin / Cyrillic / mixed spelling, any case and spacing into one key', async () => {
    await fc.assert(
      fc.property(spelled(SEPARATORS), ({ plate, typed }) => {
        expect(normalizePlate(typed)).toBe(plate)
      }),
      run
    )
  })

  it('ignores invisible format characters (zero-width space / joiner, soft hyphen, direction marks)', async () => {
    await fc.assert(
      fc.property(spelled([...SEPARATORS, ...INVISIBLE]), ({ plate, typed }) => {
        expect(normalizePlate(typed)).toBe(plate)
      }),
      {
        ...run,
        // Immune memory: counterexamples this property once found, re-run on every build.
        examples: [[{ plate: 'АА0000АА', typed: 'АА00\u200F00АА' }], [{ plate: 'АА0000АА', typed: 'AA\u200B0000AA' }]]
      }
    )
  })

  it('round-trips a canonical plate through its Latin transliteration', async () => {
    await fc.assert(
      fc.property(canonicalPlate, plate => {
        expect(normalizePlate(denormalizePlate(plate))).toBe(plate)
      }),
      run
    )
  })
})

describe.skipIf(!FUZZ.enabled)('plate classification (fuzz)', () => {
  it('recognises every spelling of a canonical plate as a plate, never as a VIN', async () => {
    await fc.assert(
      fc.property(spelled(SEPARATORS), ({ typed }) => {
        expect(isUaPlate(typed)).toBe(true)
        expect(isVin(typed)).toBe(false)
        expect(classifyQuery(typed)).toBe('plate')
      }),
      run
    )
  })
})

describe.skipIf(!FUZZ.enabled)('repairOcrPlate (fuzz)', () => {
  it('leaves a correctly read plate untouched (series shapes, Latin spelling)', async () => {
    await fc.assert(
      fc.property(plateOf(['LLDDDDLL', 'DDLLDDDD']), plate => {
        const latin = denormalizePlate(plate)
        expect(repairOcrPlate(latin)).toBe(latin)
      }),
      run
    )
  })

  it('keeps an 8-character alphanumeric read at 8 characters (it only swaps look-alikes and reorders a stacked plate)', async () => {
    await fc.assert(
      fc.property(fc.stringMatching(/^[A-Z0-9]{8}$/), read => {
        expect(repairOcrPlate(read)).toHaveLength(8)
      }),
      run
    )
  })
})

describe('findPlateOrVin (fuzz)', () => {
  it('only ever returns a complete plate or VIN, whatever surrounds it', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'grapheme' }), text => {
        const found = findPlateOrVin(text)
        if (found) expect(found.kind === 'vin' ? isVin(found.value) : isUaPlate(found.value)).toBe(true)
      }),
      run
    )
  })

  it('finds a plate standing in a sentence', async () => {
    await fc.assert(
      fc.property(canonicalPlate, plate => {
        expect(findPlateOrVin(`що це за авто ${plate}?`)).toEqual({ kind: 'plate', value: plate })
      }),
      run
    )
  })
})
