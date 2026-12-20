import { describe, expect, it } from 'vitest'

import { mediaRefSchema } from './blocks.ts'
import coverFixture from './fixtures/cover-with-formats.json' with { type: 'json' }
import { responsiveImage } from './images.ts'

const toUrl = (url: string): string => url
const SIZES = '100vw'
const cover = mediaRefSchema.parse(coverFixture)
const url = (name: string): string =>
  `https://media.carsua.app/${name}_dhiva_krishna_X16z_Xcbx_U4_U_unsplash_12bd50a99d.jpg`

describe('responsiveImage', () => {
  it('uses every format (sorted by width) and the large one as src when all exist', () => {
    const img = responsiveImage(cover, toUrl, SIZES)
    expect(img.src).toBe(url('large'))
    expect(img.srcset).toBe(
      `${url('thumbnail')} 234w, ${url('small')} 500w, ${url('medium')} 750w, ${url('large')} 1000w`
    )
    expect(img.sizes).toBe(SIZES)
    expect(img).toMatchObject({ width: 1000, height: 667 })
    expect(img.srcset).not.toContain(cover.url)
  })

  it('works with only some formats', () => {
    const { large: _large, medium: _medium, ...some } = cover.formats ?? {}
    const img = responsiveImage({ ...cover, formats: some }, toUrl, SIZES)
    expect(img.src).toBe(url('small'))
    expect(img.srcset).toBe(`${url('thumbnail')} 234w, ${url('small')} 500w`)
    expect(img).toMatchObject({ width: 500, height: 333 })
  })

  it('gives no srcset for a single format', () => {
    const img = responsiveImage({ ...cover, formats: { small: cover.formats?.small ?? { url: '' } } }, toUrl, SIZES)
    expect(img.src).toBe(url('small'))
    expect(img.srcset).toBeUndefined()
    expect(img.sizes).toBeUndefined()
  })

  it('falls back to the original when there are no formats (SVG)', () => {
    const svg = { url: '/uploads/logo.svg', mime: 'image/svg+xml', width: 120, height: 40 }
    expect(responsiveImage(svg, toUrl, SIZES)).toEqual({
      src: '/uploads/logo.svg',
      srcset: undefined,
      sizes: undefined,
      width: 120,
      height: 40
    })
    expect(responsiveImage({ ...svg, formats: null }, toUrl, SIZES).src).toBe('/uploads/logo.svg')
    expect(responsiveImage({ url: '/u/x.svg', formats: {} }, toUrl, SIZES)).toMatchObject({
      src: '/u/x.svg',
      width: undefined
    })
  })

  it('does not resize a non-image', () => {
    const pdf = { url: '/uploads/a.pdf', mime: 'application/pdf', formats: cover.formats }
    const img = responsiveImage(pdf, toUrl, SIZES)
    expect(img.src).toBe('/uploads/a.pdf')
    expect(img.srcset).toBeUndefined()
  })

  it('uses a small original itself next to its thumbnail', () => {
    const small = {
      url: '/u/a.jpg',
      width: 400,
      height: 300,
      formats: { thumbnail: { url: '/u/t_a.jpg', width: 208, height: 156 } }
    }
    const img = responsiveImage(small, toUrl, SIZES)
    expect(img.src).toBe('/u/a.jpg')
    expect(img.srcset).toBe('/u/t_a.jpg 208w, /u/a.jpg 400w')
    expect(img).toMatchObject({ width: 400, height: 300 })
  })

  it('maps every url through toUrl (relative provider urls)', () => {
    const img = responsiveImage(
      {
        url: '/u/a.jpg',
        width: 3000,
        formats: {
          small: { url: '/u/s.jpg', width: 500, height: 300 },
          large: { url: '/u/l.jpg', width: 1000, height: 600 }
        }
      },
      u => `https://cms.example${u}`,
      SIZES
    )
    expect(img.src).toBe('https://cms.example/u/l.jpg')
    expect(img.srcset).toBe('https://cms.example/u/s.jpg 500w, https://cms.example/u/l.jpg 1000w')
  })

  it('ignores formats without a width', () => {
    const img = responsiveImage({ url: '/u/a.jpg', formats: { small: { url: '/u/s.jpg' } } }, toUrl, SIZES)
    expect(img.src).toBe('/u/a.jpg')
    expect(img.srcset).toBeUndefined()
  })
})
