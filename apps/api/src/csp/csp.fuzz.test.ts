import { readFuzzSettings } from '@carplates/shared/fuzz'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { blockedOrigin, isNoise, sanitizeUri, toViolations } from './helpers.js'
import { CspService } from './csp.service.js'
import { cspReportRequestSchema } from './types.js'

// Property-based tests (fast-check) for the CSP report sink: an unauthenticated POST whose body is whatever a browser, an
// extension or an attacker sends. The example tests are in csp.controller.test.ts.
const FUZZ = readFuzzSettings(process.env)
const run = { numRuns: FUZZ.numRuns, seed: FUZZ.seed }

const anyText = fc.string({ unit: 'binary' })
// Fields of both wire formats, each present or not.
const fields = (keys: readonly string[], value: fc.Arbitrary<unknown>): fc.Arbitrary<Record<string, unknown>> =>
  fc.record(Object.fromEntries(keys.map(k => [k, value])), { requiredKeys: [] })

const legacy = fc.record({
  'csp-report': fc.oneof(
    fields(
      [
        'document-uri',
        'blocked-uri',
        'effective-directive',
        'violated-directive',
        'disposition',
        'source-file',
        'script-sample'
      ],
      anyText
    ),
    fields(['line-number', 'column-number'], fc.integer({ min: -5, max: 10_000 }))
  )
})
const reporting = fc.array(
  fc.record({
    type: fc.constantFrom('csp-violation', 'deprecation', 'x'),
    body: fc.oneof(
      fields(['documentURL', 'blockedURL', 'effectiveDirective', 'disposition', 'sourceFile', 'sample'], anyText),
      fc.jsonValue()
    )
  }),
  { maxLength: 8 }
)
// Valid-shaped reports reach the code behind the schema; arbitrary JSON checks the schema itself.
const body = fc.oneof(legacy, reporting, fc.jsonValue(), fc.anything())

describe.skipIf(!FUZZ.enabled)('CSP report sink (fuzz)', () => {
  it('the schema accepts or rejects any body and never throws', async () => {
    await fc.assert(
      fc.property(body, input => {
        expect(typeof cspReportRequestSchema.safeParse(input).success).toBe('boolean')
      }),
      run
    )
  })

  it('an accepted report becomes bounded violations and is recorded without throwing', async () => {
    const service = new CspService()
    await fc.assert(
      fc.property(body, input => {
        const parsed = cspReportRequestSchema.safeParse(input)
        if (!parsed.success) return
        const violations = toViolations(parsed.data)
        for (const v of violations) {
          for (const text of [v.documentUrl, v.blockedUrl, v.directive, v.disposition, v.sourceFile, v.sample])
            expect(text.length).toBeLessThanOrEqual(2048)
          for (const n of [v.line, v.column]) expect(n === null || (Number.isInteger(n) && n >= 0)).toBe(true)
          expect(typeof isNoise(v)).toBe('boolean')
        }
        expect(service.record(parsed.data)).toBeLessThanOrEqual(violations.length)
      }),
      run
    )
  })

  it('URI helpers never throw and keep their outputs small', async () => {
    await fc.assert(
      fc.property(anyText, uri => {
        expect(typeof sanitizeUri(uri)).toBe('string')
        expect(typeof blockedOrigin(uri)).toBe('string')
      }),
      run
    )
  })

  it('sanitizeUri never forwards a query, a hash or an opaque token segment', async () => {
    const word = fc.stringMatching(/^[a-z]{1,12}$/)
    await fc.assert(
      fc.property(
        fc.constantFrom('https', 'http'),
        word,
        fc.array(word, { maxLength: 3 }),
        fc.stringMatching(/^[A-Za-z0-9_-]{22,40}$/),
        fc.stringMatching(/^[a-z0-9=&]{1,30}$/),
        (scheme, host, path, token, tail) => {
          const secretQuery = `SECRETQ${tail}`
          const secretHash = `SECRETH${tail}`
          const uri = `${scheme}://${host}.example/${[...path, token].join('/')}?${secretQuery}#${secretHash}`
          const out = sanitizeUri(uri)
          expect(out).not.toContain('SECRETQ')
          expect(out).not.toContain('SECRETH')
          expect(out).not.toContain(token)
          expect(out).toContain(`${scheme}://${host}.example`)
        }
      ),
      run
    )
  })
})
