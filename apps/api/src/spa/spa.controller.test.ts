import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const INDEX =
  '<!doctype html><html><head><title>old</title><meta name="description" content="old" /></head><body><div id="root"></div></body></html>'

const LIVE_TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
const DEAD_TOKEN = 'BBBBBBBBBBBBBBBBBBBBBB'

const CATALOG_MODEL = {
  make: 'bmw',
  model: 'x5',
  makeName: 'BMW',
  modelName: 'X5',
  n: 96119,
  yearMin: 2000,
  yearMax: 2025,
  topBrand: 'BMW',
  topModel: 'X5',
  kind: 'ЛЕГКОВИЙ',
  indexable: true,
  stats: {
    years: [['2015', 5000]],
    registered: [],
    fuel: [['ДИЗЕЛЬНЕ ПАЛИВО', 57828]],
    body: [],
    color: [],
    regions: [['М.КИЇВ', 20000]]
  },
  siblings: [{ model: 'x3', modelName: 'X3', n: 33133 }]
}

const CATALOG_MAKE = {
  make: 'bmw',
  makeName: 'BMW',
  n: 480666,
  modelCount: 56,
  topBrand: 'BMW',
  indexable: true,
  models: [{ model: 'x5', modelName: 'X5', n: 96119, yearMin: 2000, yearMax: 2025 }]
}

describe('SpaController meta injection', () => {
  let app: NestFastifyApplication
  let dist: string

  beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), 'spa-dist-'))
    writeFileSync(join(dist, 'index.html'), INDEX)
    vi.stubEnv('WEB_DIST_DIR', dist)
    vi.stubEnv('PUBLIC_SITE_URL', 'https://carsua.app')

    // loadEnv() caches on first call, so the controller must be imported after the env is stubbed.
    const { SpaController } = await import('./spa.controller.js')
    const { PreviewService } = await import('./preview.service.js')
    const { ComparePreviewService } = await import('./compare-preview.js')
    const previews = {
      describe: async (query: string) =>
        query === 'AA1234BB'
          ? {
              kind: 'plate',
              value: 'AA1234BB',
              title: 'Cars UA - AA1234BB - Toyota Camry 2015',
              description: 'AA1234BB: Toyota Camry',
              card: {},
              brandSlug: null,
              vehicle: { brand: 'BMW', model: 'X5', year: 2015, kind: null }
            }
          : null,
      describeValue: async (p: { title: string; description: string }) => ({
        title: p.title,
        description: `Estimated EU value: ~€3,000–4,000. ${p.description}`
      })
    }
    const { CatalogService } = await import('../catalog/catalog.service.js')
    const catalog = {
      makes: async () => [{ ...CATALOG_MAKE, models: undefined }],
      make: async (slug: string) =>
        slug === 'bmw' ? CATALOG_MAKE : slug === 'zaz' ? { ...CATALOG_MAKE, make: 'zaz', indexable: false } : null,
      get: async (make: string, model: string) =>
        make === 'bmw' && model === 'x5'
          ? CATALOG_MODEL
          : make === 'bmw' && model === 'z3'
            ? { ...CATALOG_MODEL, model: 'z3', modelName: 'Z3', indexable: false }
            : null
    }
    const { SharesService } = await import('../shares/shares.service.js')
    const shares = {
      metaFor: async (token: string) =>
        token === LIVE_TOKEN
          ? { plate: 'AA1234BB', expiresAt: new Date(Date.now() + 86_400_000), width: 1600, height: 900 }
          : null
    }
    const { LossesService } = await import('../losses/losses.service.js')
    const losses = {
      latest: async () => ({ date: '2026-11-05', day: 1350, stats: { personnel_units: 1_200_000 }, increase: {} })
    }
    const { WikiService } = await import('../wiki/wiki.service.js')
    const wiki = {
      peekImage: async (brand: string) =>
        brand === 'BMW' ? { image: { url: 'https://upload.wikimedia.org/x/bmw.jpg', attribution: null } } : null
    }
    const moduleRef = await Test.createTestingModule({
      controllers: [SpaController],
      providers: [
        { provide: PreviewService, useValue: previews },
        ComparePreviewService,
        { provide: CatalogService, useValue: catalog },
        { provide: SharesService, useValue: shares },
        { provide: LossesService, useValue: losses },
        { provide: WikiService, useValue: wiki }
      ]
    }).compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter())
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })

  afterAll(async () => {
    await app.close()
    vi.unstubAllEnvs()
  })

  const get = async (url: string): Promise<string> => (await app.inject({ method: 'GET', url })).body

  it('names both cars of a /compare link in the title, description and card image', async () => {
    const html = await get('/compare?a=plate:AA1234BB&b=m:bmw/x5/2015&lang=en')
    expect(html).toContain('<title>AA1234BB vs BMW X5 | Cars UA</title>')
    expect(html).toContain(
      'og:image" content="https://carsua.app/og/compare.png?a=plate%3AAA1234BB&amp;b=m%3Abmw%2Fx5%2F2015&amp;lang=en"'
    )
    expect(html).toContain('noindex')
  })

  it('keeps the static /compare tags for a half-filled or malformed link', async () => {
    expect(await get('/compare?a=plate:AA1234BB')).toContain('Порівняння двох авто')
    expect(await get('/compare?a=plate:AA1234BB&b=m:BMW')).toContain('Порівняння двох авто')
  })

  it('gives /alarms the live alert-map card, and its section links their own card and og:url', async () => {
    const page = await get('/alarms?lang=en')
    expect(page).toContain('og:image" content="https://carsua.app/og/alarms.png?lang=en"')
    const losses = await get('/alarms?section=losses&lang=en')
    expect(losses).toContain('og:image" content="https://carsua.app/og/losses.png?lang=en"')
    expect(losses).toContain('og:url" content="https://carsua.app/alarms?section=losses&amp;lang=en"')
    expect(losses).toContain('Day 1,350 · 4 y 8 mo 12 d')
    const map = await get('/alarms?section=map')
    expect(map).toContain('og:image" content="https://carsua.app/og/alarms.png"')
    expect(map).toContain('og:url" content="https://carsua.app/alarms?section=map"')
  })

  it('injects per-vehicle tags with noindex on a known plate', async () => {
    const html = await get('/AA1234BB?lang=ua')
    expect(html).toContain('<title>Cars UA - AA1234BB - Toyota Camry 2015</title>')
    expect(html).toContain('og:image" content="https://carsua.app/og/AA1234BB.png"')
    expect(html).toContain('noindex')
    expect(html).not.toContain('>old<')
  })

  it('preloads the stored hero photo of a known plate', async () => {
    const html = await get('/AA1234BB')
    expect(html).toContain(
      '<link rel="preload" as="image" href="https://upload.wikimedia.org/x/bmw.jpg" crossorigin="anonymous" fetchpriority="low">'
    )
    expect(html).toContain('<link rel="preconnect" href="https://upload.wikimedia.org" crossorigin>')
  })

  it('passes ?lang= through to the og:image URL', async () => {
    expect(await get('/AA1234BB?lang=en')).toContain('/og/AA1234BB.png?lang=en')
  })

  it('puts the estimated value in the description for ?section=value only', async () => {
    expect(await get('/AA1234BB?section=value')).toContain('content="Estimated EU value: ~€3,000–4,000. AA1234BB')
    expect(await get('/AA1234BB')).not.toContain('Estimated EU value')
  })

  it('adds the section name and a lead sentence for other ?section= links', async () => {
    const html = await get('/AA1234BB?section=recalls&lang=en')
    expect(html).toContain('<title>Cars UA - AA1234BB - Toyota Camry 2015 - Recalls</title>')
    expect(html).toContain('content="Safety recalls for the model. AA1234BB')
    expect(await get('/AA1234BB?section=bogus')).toContain('<title>Cars UA - AA1234BB - Toyota Camry 2015</title>')
  })

  it('gives ?section= links their own og:url (preview cache key) while canonical stays the plate', async () => {
    const html = await get('/AA1234BB?section=recalls&tab=x')
    expect(html).toContain('og:url" content="https://carsua.app/AA1234BB?section=recalls"')
    expect(html).toContain('rel="canonical" href="https://carsua.app/AA1234BB"')
    expect(await get('/AA1234BB?section=bogus')).toContain('og:url" content="https://carsua.app/AA1234BB"')
  })

  it('serves a plate section alias with the section text and the alias as og:url', async () => {
    const html = await get('/s/AA1234BB/recalls?lang=en&tab=x')
    expect(html).toContain('<title>Cars UA - AA1234BB - Toyota Camry 2015 - Recalls</title>')
    expect(html).toContain('og:url" content="https://carsua.app/s/AA1234BB/recalls?lang=en"')
    expect(html).toContain('og:image" content="https://carsua.app/og/AA1234BB.png?lang=en"')
    expect(html).toContain('rel="canonical" href="https://carsua.app/AA1234BB"')
    expect(html).toContain('noindex')
    // every section of one plate is a distinct preview-cache key
    expect(await get('/s/AA1234BB/vin')).toContain('og:url" content="https://carsua.app/s/AA1234BB/vin"')
  })

  it('serves /s/<alarms section> (and the long /s/alarms/<section>) with the section card and the alias as og:url', async () => {
    const losses = await get('/s/losses?lang=en')
    expect(losses).toContain('og:image" content="https://carsua.app/og/losses.png?lang=en"')
    expect(losses).toContain('og:url" content="https://carsua.app/s/losses?lang=en"')
    const map = await get('/s/map')
    expect(map).toContain('og:image" content="https://carsua.app/og/alarms.png"')
    expect(map).toContain('og:url" content="https://carsua.app/s/map"')
    expect(await get('/s/alarms/map')).toContain('og:url" content="https://carsua.app/s/map"')
  })

  it('treats a section alias of another static page or an unknown plate as an unknown path', async () => {
    for (const url of ['/s/about/vin', '/s/ZZ0000ZZ/vin']) {
      const html = await get(url)
      expect(html).not.toContain('/s/about/vin"')
      expect(html).not.toContain('og/ZZ0000ZZ')
      expect(html).toContain('noindex')
    }
  })

  it('gives /race its committed screenshot as the share image', async () => {
    const html = await get('/race?lang=en')
    expect(html).toContain('og:image" content="https://carsua.app/og-race.png"')
  })

  it('gives /read/driver-docs its committed image as the share image', async () => {
    const html = await get('/read/driver-docs?lang=en')
    expect(html).toContain('og:image" content="https://carsua.app/og-driver-docs.png"')
  })

  it('gives every sitemap page an og:image (its own card, never the home default)', async () => {
    const { sitemapPaths } = await import('./seo/sitemap.js')
    const images = new Map<string, string>()
    for (const path of sitemapPaths().filter(p => p !== '/')) {
      const html = await get(path)
      const image = /og:image" content="([^"]+)"/.exec(html)?.[1] ?? ''
      expect(image, path).not.toContain('/og/default.png')
      expect(images.get(image), `${path} shares an image with ${images.get(image)}`).toBeUndefined()
      images.set(image, path)
    }
  })

  it('serves static page tags without noindex', async () => {
    const html = await get('/about')
    expect(html).toContain('og:image" content="https://carsua.app/og/page/about.png"')
    expect(html).not.toContain('noindex')
  })

  it('keeps /news noindex with a bare canonical and no hreflang alternates', async () => {
    const html = await get('/news?lang=en')
    expect(html).toContain('<meta name="robots" content="noindex, follow">')
    expect(html).toContain('rel="canonical" href="https://carsua.app/news"')
    expect(html).not.toContain('hreflang')
  })

  it('gives a share alias its own noindex preview with itself as og:url', async () => {
    const html = await get('/go/ar?lang=en')
    expect(html).toContain('AR plate scanner')
    expect(html).toContain('og:image" content="https://carsua.app/og/page/go--ar.png?lang=en"')
    expect(html).toContain('og:url" content="https://carsua.app/go/ar"')
    expect(html).toContain('noindex')
  })

  it('treats an unknown share alias like any unknown path', async () => {
    const html = await get('/go/nope')
    expect(html).not.toContain('og/page/go--')
    expect(html).toContain('noindex')
  })

  it('injects a catalog page: indexable tags, h1 and sibling links in #root', async () => {
    const res = await app.inject({ method: 'GET', url: '/cars/bmw/x5' })
    expect(res.body).toContain('<title>BMW X5 в Україні')
    expect(res.body).toContain('<link rel="canonical" href="https://carsua.app/cars/bmw/x5">')
    expect(res.body).toContain('og/page/cars--bmw--x5.png')
    expect(res.body).toContain('hreflang="x-default"')
    expect(res.body).not.toContain('noindex')
    expect(res.body).toContain(
      '<div id="root"><main class="seo-block"><nav aria-label="Навігація"><ol><li><a href="/">Головна</a></li>'
    )
    expect(res.body).toContain('<li><a href="/cars/bmw">BMW</a></li><li>X5</li>')
    expect(res.body).toContain('<h1>BMW X5 в Україні</h1>')
    expect(res.body).toContain('<a href="/cars/bmw">Усі моделі BMW</a>')
    expect(res.body).toContain('<a href="/cars/bmw/x3">BMW X3</a>')
    expect(res.body).toContain('"@type":"BreadcrumbList"')
    expect(res.body).toContain('"item":"https://carsua.app/cars/bmw/x5"')
    expect(res.headers['cache-control']).toContain('s-maxage=86400')
  })

  it('embeds the page data as JSON (</ escaped) for the client first render', async () => {
    const read = (html: string): { kind: string; data: Record<string, unknown> } => {
      const m = /<script type="application[/]json" id="catalog-data">(.*?)<[/]script>/s.exec(html)
      return JSON.parse(m?.[1] ?? 'null')
    }
    const model = read(await get('/cars/bmw/x5'))
    expect(model.kind).toBe('model')
    expect(model.data).toMatchObject({ make: 'bmw', model: 'x5', n: 96119 })
    expect(read(await get('/cars/bmw')).kind).toBe('make')
    const index = read(await get('/cars?lang=en'))
    expect(index.kind).toBe('makes')
    expect((index.data.makes as unknown[]).length).toBe(1)
    expect(await get('/about')).not.toContain('catalog-data')
  })

  it('serves the /cars index with the make list, breadcrumb data and the static page tags', async () => {
    const res = await app.inject({ method: 'GET', url: '/cars?lang=en' })
    expect(res.body).toContain('<title>Cars in Ukraine by make and model | Cars UA</title>')
    expect(res.body).toContain('<link rel="canonical" href="https://carsua.app/cars?lang=en">')
    expect(res.body).toContain('<h1>Cars in Ukraine by make</h1>')
    expect(res.body).toContain('<a href="/cars/bmw?lang=en">BMW</a>')
    expect(res.body).toContain('"@type":"BreadcrumbList"')
    expect(res.body).not.toContain('noindex')
    expect(res.headers['cache-control']).toContain('s-maxage=86400')
  })

  it('serves a /cars/:make page; a make without an indexable model is noindex', async () => {
    const res = await app.inject({ method: 'GET', url: '/cars/bmw' })
    expect(res.body).toContain('<title>BMW в Україні: моделі та кількість авто | Cars UA</title>')
    expect(res.body).toContain('<link rel="canonical" href="https://carsua.app/cars/bmw">')
    expect(res.body).toContain('og/page/cars--bmw.png')
    expect(res.body).toContain('<a href="/cars/bmw/x5">BMW X5</a> - 96')
    expect(res.body).not.toContain('noindex')
    expect(await get('/cars/zaz')).toContain('noindex')
  })

  it('treats an unknown make like any unknown path', async () => {
    const res = await app.inject({ method: 'GET', url: '/cars/nosuchmake' })
    expect(res.body).toContain('noindex')
    expect(res.body).not.toContain('<main')
    expect(res.headers['cache-control']).toBe('no-cache')
  })

  it('marks a thin catalog page noindex without alternates', async () => {
    const html = await get('/cars/bmw/z3')
    expect(html).toContain('noindex')
    expect(html).not.toContain('hreflang')
  })

  it('treats an unknown catalog path like any unknown path', async () => {
    const res = await app.inject({ method: 'GET', url: '/cars/bmw/nothing' })
    expect(res.body).toContain('noindex')
    expect(res.body).not.toContain('<main')
    expect(res.headers['cache-control']).toBe('no-cache')
  })

  it('uses the shared photo as og:image on /<plate>?p=<token>, private and unindexed', async () => {
    const res = await app.inject({ method: 'GET', url: `/AA1234BB?p=${LIVE_TOKEN}` })
    expect(res.body).toContain(`og:image" content="https://carsua.app/api/shares/${LIVE_TOKEN}/og"`)
    expect(res.body).toContain('og:image:type" content="image/jpeg"')
    expect(res.body).toContain('og:image:width" content="1600"')
    expect(res.body).toContain('og:image:height" content="900"')
    expect(res.body).toContain('<title>Cars UA - AA1234BB - Toyota Camry 2015</title>')
    expect(res.body).toContain('noindex')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['x-robots-tag']).toBe('noindex')
    expect(res.headers['referrer-policy']).toBe('no-referrer')
  })

  it('answers an expired, deleted or malformed share token with a neutral "link expired" page', async () => {
    for (const p of [DEAD_TOKEN, 'not-a-token']) {
      const res = await app.inject({ method: 'GET', url: `/AA1234BB?p=${p}&lang=en` })
      expect(res.body).toContain('<title>Cars UA - link expired</title>')
      expect(res.body).not.toContain('AA1234BB')
      expect(res.body).not.toContain('/api/shares/')
      expect(res.body).toContain('noindex')
      expect(res.headers['cache-control']).toBe('no-store')
      expect(res.headers['referrer-policy']).toBe('no-referrer')
    }
  })

  it('ignores ?p= on static pages and the home page', async () => {
    const html = await get(`/about?p=${LIVE_TOKEN}`)
    expect(html).toContain('og:image" content="https://carsua.app/og/page/about.png"')
    expect(html).not.toContain('noindex')
  })

  it('falls back to home tags + noindex for an unknown path or plate', async () => {
    const html = await get('/ZZ0000ZZ')
    expect(html).toContain('og:title')
    expect(html).toContain('noindex')
  })

  it('picks up a replaced index.html without a restart (web deploy swaps the dist symlink)', async () => {
    writeFileSync(join(dist, 'index.html'), INDEX.replace('<div id="root">', '<div id="root" data-build="new">'))
    expect(await get('/about')).toContain('data-build="new"')
  })

  it('answers an unknown /api/* path with a JSON 404, not the SPA shell', async () => {
    for (const url of ['/api/chat/status', '/api/nope?x=1', '/api/', '/api']) {
      const res = await app.inject({ method: 'GET', url })
      expect(res.statusCode, url).toBe(404)
      expect(res.headers['content-type'], url).toContain('application/json')
      expect(res.body, url).not.toContain('<html')
      expect(JSON.parse(res.body)).toMatchObject({ statusCode: 404 })
    }
    // a path that merely starts with "api" is still an SPA route
    expect((await app.inject({ method: 'GET', url: '/apiary' })).statusCode).toBe(200)
  })

  describe('hostile paths', () => {
    const SECRET = 'TOP-SECRET-OUTSIDE-DIST'
    const secretName = 'spa-secret-outside.txt'

    beforeAll(() => {
      writeFileSync(join(dist, '..', secretName), SECRET)
    })

    // Plain, encoded, double-encoded, backslash and NUL variants of a climb out of the dist dir.
    it.each([
      `/../${secretName}`,
      `/%2e%2e/${secretName}`,
      `/%2E%2E%2F${secretName}`,
      `/..%2f${secretName}`,
      `/%252e%252e/${secretName}`,
      `/..%ets/../../${secretName}`,
      `/%005c${secretName}`,
      `/ass/${secretName}`,
      `/${secretName}%00.png`
    ])('never serves a file outside the dist dir: %s', async url => {
      const res = await app.inject({ method: 'GET', url })
      expect(res.body).not.toContain(SECRET)
      expect(res.statusCode).toBeLessThan(500)
    })

    it('never answers a malformed %-escape in the path with a 5xx', async () => {
      for (const url of ['/%E0%A4%A', '/%', '/%zz', '/AA%E0%A4%A']) {
        const res = await app.inject({ method: 'GET', url })
        expect(res.statusCode, url).toBeLessThan(500)
      }
    })

    it('escapes markup in a requested plate or query, never reflecting it raw into the head', async () => {
      for (const url of ['/%3Cscript%3Ealert(1)%3C%2Fscript%3E', '/%22%3E%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E']) {
        const html = await get(url)
        expect(html).not.toContain('<script>alert')
        expect(html).not.toContain('<img src=x')
        expect(html).not.toContain('"><img')
      }
    })
  })
})
