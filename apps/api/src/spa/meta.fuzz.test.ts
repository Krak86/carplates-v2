import { readFuzzSettings } from '@carplates/shared/fuzz'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { injectMeta, renderMetaTags, type MetaInput } from './meta.js'
import { LANGS } from './spa-text.js'

// Property-based tests (fast-check) for the SPA meta block, the reflected-XSS surface: titles, descriptions and image URLs
// come from user-influenced lookups (plates, shared photos). The example tests are in meta.test.ts.
const FUZZ = readFuzzSettings(process.env)
const run = { numRuns: FUZZ.numRuns, seed: FUZZ.seed }

const HOSTILE = [
  '"><script>alert(1)</script>',
  "'><img src=x onerror=alert(1)>",
  '</title><script>x</script>',
  '-->',
  "$&$'$`$$"
]
const text = fc.oneof(fc.string({ unit: 'binary' }), fc.constantFrom(...HOSTILE))
// A MIME type is never empty: an empty one is falsy and takes the "no imageType" branch of renderMetaTags.
const nonEmptyText = fc.oneof(fc.string({ unit: 'binary', minLength: 1 }), fc.constantFrom(...HOSTILE))

const count = (haystack: string, needle: string): number => haystack.split(needle).length - 1
// The characters that can break out of text or either attribute quote.
const BREAKOUT = ['<', '>', '"', "'"] as const

type Shape = Pick<MetaInput, 'lang' | 'noindex' | 'alternates'> & { hasImageType: boolean; hasImageSize: boolean }
type Fields = { title: string; description: string; image: string; ogUrl: string; path: string; imageType: string }

const shape: fc.Arbitrary<Shape> = fc.record({
  lang: fc.constantFrom(...LANGS),
  noindex: fc.boolean(),
  alternates: fc.boolean(),
  hasImageType: fc.boolean(),
  hasImageSize: fc.boolean()
})

const build = (s: Shape, fields: Fields): MetaInput => ({
  siteUrl: 'https://carsua.app',
  lang: s.lang,
  noindex: s.noindex,
  alternates: s.alternates,
  title: fields.title,
  description: fields.description,
  image: fields.image,
  ogUrl: fields.ogUrl,
  path: fields.path,
  ...(s.hasImageType ? { imageType: fields.imageType } : {}),
  ...(s.hasImageType && s.hasImageSize ? { imageSize: { width: 640, height: 480 } } : {})
})

/** Every free-text field a harmless word: the reference for how many tags and quote characters a block legitimately has. */
const PLAIN: Fields = { title: 'x', description: 'x', image: 'x', ogUrl: 'x', path: '/x', imageType: 'x' }

describe.skipIf(!FUZZ.enabled)('renderMetaTags (fuzz)', () => {
  it('never lets user text add a tag or break out of an attribute', async () => {
    await fc.assert(
      fc.property(
        shape,
        fc.record({ title: text, description: text, image: text, ogUrl: text, path: text, imageType: nonEmptyText }),
        (s, fields) => {
          const out = renderMetaTags(build(s, fields))
          const reference = renderMetaTags(build(s, PLAIN))
          for (const ch of BREAKOUT) expect(count(out, ch)).toBe(count(reference, ch))
        }
      ),
      run
    )
  })

  it('keeps JSON-LD inside its own script element, whatever it contains', async () => {
    await fc.assert(
      fc.property(fc.dictionary(fc.string({ unit: 'binary' }), fc.jsonValue()), jsonLd => {
        const base = build(
          { lang: 'ua', noindex: false, alternates: false, hasImageType: false, hasImageSize: false },
          PLAIN
        )
        const out = renderMetaTags({ ...base, jsonLd })
        const reference = renderMetaTags({ ...base, jsonLd: { a: 'x' } })
        expect(count(out, '<')).toBe(count(reference, '<'))
        expect(count(out, '</script>')).toBe(1)
      }),
      run
    )
  })
})

describe.skipIf(!FUZZ.enabled)('injectMeta (fuzz)', () => {
  const html =
    '<!doctype html><html><head><title>old</title><meta name="description" content="old"></head><body></body></html>'

  it('inserts the meta block verbatim before </head>, even with $-patterns or </head> in it', async () => {
    await fc.assert(
      fc.property(text, block => {
        const out = injectMeta(html, block)
        expect(out.endsWith(`    ${block}\n  </head><body></body></html>`)).toBe(true)
        expect(out.startsWith('<!doctype html><html><head>')).toBe(true)
      }),
      {
        ...run,
        // Immune memory: `$&` / `$'` once copied parts of index.html into the page (CodeQL js/reflected-xss).
        examples: [["$&$'$`"], ['</head>$$']]
      }
    )
  })
})
