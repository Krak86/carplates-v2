import { describe, expect, it } from 'vitest'

import { buildUrl, getOperations, judge } from './smoke-lib.js'

const doc = {
  paths: {
    '/api/plate/{plate}': { get: { parameters: [{ name: 'plate', in: 'path', required: true }] } },
    '/api/catalog/{make}/{model}': {
      get: {
        parameters: [
          { name: 'make', in: 'path', required: true },
          { name: 'model', in: 'path', required: true },
          { name: 'year', in: 'query', required: false }
        ]
      }
    },
    '/api/stats/top': {
      get: {
        parameters: [
          { name: 'brand', in: 'query', required: true },
          { name: 'kind', in: 'query' }
        ]
      }
    },
    '/api/market/vehicle/{unknownThing}': {
      get: { parameters: [{ name: 'unknownThing', in: 'path', required: true }] }
    },
    '/api/contact': { post: {} },
    '/api/features': { get: {} }
  }
}

describe('getOperations', () => {
  it('keeps GET operations only', () => {
    expect(getOperations(doc).map(o => o.path)).toEqual([
      '/api/plate/{plate}',
      '/api/catalog/{make}/{model}',
      '/api/stats/top',
      '/api/market/vehicle/{unknownThing}',
      '/api/features'
    ])
  })

  it('rejects a document without paths', () => {
    expect(() => getOperations({})).toThrow()
  })
})

describe('buildUrl', () => {
  const ops = getOperations(doc)
  const build = (path: string) =>
    buildUrl(
      'http://localhost:3000/',
      ops.find(o => o.path === path)!
    )

  it('fills and encodes path params', () => {
    expect(build('/api/plate/{plate}')).toEqual({
      url: `http://localhost:3000/api/plate/${encodeURIComponent('ВЕ7116АА')}`
    })
    expect(build('/api/catalog/{make}/{model}')).toEqual({ url: 'http://localhost:3000/api/catalog/toyota/camry' })
  })

  it('adds required query params only', () => {
    expect(build('/api/stats/top')).toEqual({ url: 'http://localhost:3000/api/stats/top?brand=toyota' })
  })

  it('skips an operation it cannot fill', () => {
    expect(build('/api/market/vehicle/{unknownThing}')).toEqual({
      skipped: 'no sample value for path param "unknownThing"'
    })
  })

  it('needs no params for a plain route', () => {
    expect(build('/api/features')).toEqual({ url: 'http://localhost:3000/api/features' })
  })
})

describe('judge', () => {
  it('passes 2xx, 3xx and 4xx', () => {
    for (const s of [200, 204, 301, 400, 401, 403, 404]) expect(judge(s, 'application/json')).toEqual({ ok: true })
  })

  it('passes a throttled answer with a note', () => {
    expect(judge(429, null)).toMatchObject({ ok: true, note: expect.stringContaining('THROTTLE_DISABLED') })
  })

  it('passes only a typed (JSON) 503', () => {
    expect(judge(503, 'application/json; charset=utf-8')).toMatchObject({ ok: true })
    expect(judge(503, 'text/html')).toEqual({ ok: false, reason: 'HTTP 503 (text/html)' })
    expect(judge(503, null)).toEqual({ ok: false, reason: 'HTTP 503' })
  })

  it('fails every other 5xx', () => {
    expect(judge(500, 'application/json')).toEqual({ ok: false, reason: 'HTTP 500 (application/json)' })
    expect(judge(502, null)).toEqual({ ok: false, reason: 'HTTP 502' })
  })
})
