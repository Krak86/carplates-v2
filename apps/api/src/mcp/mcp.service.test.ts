import { describe, expect, it, vi } from 'vitest'
import type { SemanticSearchResponse, SimilarModelsResponse } from '@carplates/shared'

import type { SemanticSearchService } from '../semantic-search/semantic-search.service.js'
import type { SimilarModelsService } from '../semantic-search/similar-models.service.js'
import type { AuctionsStatsService } from '../auctions/auctions-stats.service.js'
import type { CatalogService } from '../catalog/catalog.service.js'
import type { RealWorldStatsService } from '../fuel/real-world-stats.service.js'
import type { StatsService } from '../stats/stats.service.js'
import type { WantedStatsService } from '../wanted/wanted-stats.service.js'
import { jsonResult, MAX_RESULT_CHARS } from './helpers.js'
import { McpService } from './mcp.service.js'
import { TOOL_NAMES } from './tools.js'

const searchResult: SemanticSearchResponse = {
  q: 'vin',
  lang: 'en',
  miss: false,
  hits: [
    { docId: 'help/vin', source: 'help', title: 'VIN', snippet: 'A VIN is', url: '/read/vin', distance: 0.12 },
    { docId: 'help/x', source: 'help', title: 'No page', snippet: 'x', url: null, distance: 0.15 }
  ]
}
const similarResult: SimilarModelsResponse = {
  make: 'volkswagen',
  model: 'golf',
  lang: 'en',
  models: [{ make: 'skoda', model: 'octavia', title: 'Skoda Octavia', distance: 0.1 }]
}

const search = vi.fn((_q: unknown) => Promise.resolve(searchResult))
const similar = vi.fn((_q: unknown) => Promise.resolve(similarResult))
const statsGet = vi.fn(() =>
  Promise.resolve({
    summary: { total: 5 },
    byYear: [],
    byBody: Array.from({ length: 120 }, (_, i) => ({
      value: `body${i}`,
      totalRows: i,
      distinctPlates: i,
      distinctVins: i
    })),
    byBrand: Array.from({ length: 40_000 }, (_, i) => ({
      value: `brand${i}`,
      totalRows: i,
      distinctPlates: i,
      distinctVins: i
    })),
    byBrandYear: [{ big: 1 }],
    byRegionYear: [{ big: 1 }]
  })
)
const wantedStats = vi.fn(() =>
  Promise.resolve({
    summary: { wantedNow: 3 },
    byYear: [],
    recentStolen: [{ plate: 'AA0000AA' }],
    recentFound: [{ plate: 'BB0000BB' }],
    plates: { summary: { wantedNow: 1 }, byYear: [], recent: [{ plate: 'CC0000CC' }], checkedAt: null },
    checkedAt: null
  })
)
const auctionStats = vi.fn((_source?: string) => Promise.resolve({ summary: { lots: 2 } }))
const ownershipFn = vi.fn((_q: unknown) => Promise.resolve({ asOf: '2026-08-30', overall: [], model: [], top: [] }))
const theftFn = vi.fn((_q: unknown) =>
  Promise.resolve({ asOf: '2026-12-14', overall: { cases: 9, wanted: 3, fleet: 100 }, model: null, regions: [] })
)
const pricesFn = vi.fn((_q: unknown) =>
  Promise.resolve({ asOf: '2026-12-01', source: null, overall: [], model: null, top: [] })
)
const catalogGet = vi.fn((make: string, model: string) =>
  Promise.resolve(make === 'volkswagen' && model === 'golf' ? { make, model, n: 9 } : null)
)
const catalogMake = vi.fn((make: string) =>
  Promise.resolve(make === 'skoda' ? { make, models: [{ model: 'octavia', modelName: 'Octavia', n: 4 }] } : null)
)
const catalogMakes = vi.fn(() => Promise.resolve([{ make: 'skoda', makeName: 'Skoda', n: 4 }]))
const realWorldYears = vi.fn((_make: string, _model: string) =>
  Promise.resolve({ make: 'volkswagen', model: 'golf', rows: [{ year: 2022 }] })
)
const service = new McpService(
  { search } as unknown as SemanticSearchService,
  { similar } as unknown as SimilarModelsService,
  { get: statsGet, ownership: ownershipFn } as unknown as StatsService,
  { stats: wantedStats, theft: theftFn } as unknown as WantedStatsService,
  { stats: auctionStats, prices: pricesFn } as unknown as AuctionsStatsService,
  { get: catalogGet, make: catalogMake, makes: catalogMakes } as unknown as CatalogService,
  { years: realWorldYears } as unknown as RealWorldStatsService
)

async function rpc(method: string, params?: unknown): Promise<{ status: number; json: Record<string, any> | null }> {
  const body = { jsonrpc: '2.0', id: 1, method, params }
  const request = new Request('http://localhost/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify(body)
  })
  const response = await service.handle(request, body)
  const text = await response.text()
  return { status: response.status, json: text ? JSON.parse(text) : null }
}

const callTool = async (name: string, args: unknown) =>
  (await rpc('tools/call', { name, arguments: args })).json!.result

describe('McpService', () => {
  it('lists exactly the tools of tools.ts', async () => {
    const { json } = await rpc('tools/list')
    const names = (json!.result.tools as { name: string }[]).map(t => t.name).sort()
    expect(names).toEqual([...TOOL_NAMES].sort())
  })

  it('search_knowledge returns the service hits with absolute links', async () => {
    const result = await callTool('search_knowledge', { q: 'vin', lang: 'en' })
    expect(search).toHaveBeenCalledWith(expect.objectContaining({ q: 'vin', lang: 'en', limit: 8 }))
    const data = JSON.parse(result.content[0].text)
    expect(data.hits[0].url).toMatch(/^https?:\/\/[^/]+\/read\/vin$/)
    expect(data.hits[1].url).toBeNull()
  })

  it('similar_models adds a catalog link to every model', async () => {
    const result = await callTool('similar_models', { make: 'volkswagen', model: 'golf', lang: 'en' })
    const data = JSON.parse(result.content[0].text)
    expect(data.models[0].url).toMatch(/\/cars\/skoda\/octavia$/)
  })

  it('registry_stats drops the heavy grids and links the stats page', async () => {
    const data = JSON.parse((await callTool('registry_stats', {})).content[0].text)
    expect(data.topic).toBe('overview')
    expect(data.url).toMatch(/\/stats$/)
    expect(data.data.summary.total).toBe(5)
    expect(data.data).not.toHaveProperty('byBrandYear')
    expect(data.data).not.toHaveProperty('byRegionYear')
  })

  it('registry_stats overview keeps the 50 biggest brands and bodies and stays small', async () => {
    const text = (await callTool('registry_stats', {})).content[0].text
    const data = JSON.parse(text).data
    expect(text.length).toBeLessThan(MAX_RESULT_CHARS)
    expect(data.byBrand).toHaveLength(50)
    expect(data.byBrand[0].value).toBe('brand39999')
    expect(data.brandCount).toBe(40_000)
    expect(data.byBody).toHaveLength(50)
    expect(data.bodyCount).toBe(120)
  })

  it('an answer over the size limit becomes an error, not a giant payload', () => {
    const result = jsonResult({ big: 'x'.repeat(MAX_RESULT_CHARS) })
    expect(result.isError).toBe(true)
    expect(result.content[0]?.text).toMatch(/too large/)
  })

  it('wanted_stats carries no individual vehicle or plate', async () => {
    const text = (await callTool('wanted_stats', {})).content[0].text
    expect(text).not.toMatch(/AA0000AA|BB0000BB|CC0000CC/)
    const data = JSON.parse(text)
    expect(data.url).toMatch(/\/wanted$/)
    expect(data.data.summary.wantedNow).toBe(3)
    expect(data.data.plates.summary.wantedNow).toBe(1)
  })

  it('auction_stats passes the source and links the page', async () => {
    const data = JSON.parse((await callTool('auction_stats', { source: 'setam' })).content[0].text)
    expect(auctionStats).toHaveBeenCalledWith('setam')
    expect(data.url).toMatch(/\/auctions$/)
    expect(data.data.summary.lots).toBe(2)
  })

  it('ownership_stats links the model page or the stats tab and rejects a lone slug', async () => {
    const model = JSON.parse((await callTool('ownership_stats', { make: 'toyota', model: 'camry' })).content[0].text)
    expect(ownershipFn).toHaveBeenCalledWith({ make: 'toyota', model: 'camry' })
    expect(model.url).toMatch(/\/cars\/toyota\/camry$/)
    const all = JSON.parse((await callTool('ownership_stats', {})).content[0].text)
    expect(all.url).toMatch(/\/stats\?tab=ownership$/)
    ownershipFn.mockClear()
    const lone = await callTool('ownership_stats', { make: 'toyota' })
    expect(lone.isError).toBe(true)
    expect(ownershipFn).not.toHaveBeenCalled()
  })

  it('theft_stats returns counts for one model and no plate or VIN', async () => {
    const text = (await callTool('theft_stats', { make: 'toyota', model: 'camry' })).content[0].text
    expect(theftFn).toHaveBeenCalledWith({ make: 'toyota', model: 'camry' })
    const data = JSON.parse(text)
    expect(data.url).toMatch(/\/cars\/toyota\/camry$/)
    expect(data.data.overall.cases).toBe(9)
    expect(text).not.toMatch(/plate|vin/i)
  })

  it('auction_prices passes the source and links the auctions page', async () => {
    const data = JSON.parse((await callTool('auction_prices', { source: 'setam' })).content[0].text)
    expect(pricesFn).toHaveBeenCalledWith({ source: 'setam' })
    expect(data.url).toMatch(/\/auctions$/)
  })

  it('catalog_makes links every make', async () => {
    const data = JSON.parse((await callTool('catalog_makes', {})).content[0].text)
    expect(data.makes[0].url).toMatch(/\/cars\/skoda$/)
  })

  it('catalog_model returns a model, a make with model links, or an error for an unknown page', async () => {
    const model = JSON.parse((await callTool('catalog_model', { make: 'volkswagen', model: 'golf' })).content[0].text)
    expect(model.url).toMatch(/\/cars\/volkswagen\/golf$/)
    expect(model.realWorldFuel).toEqual([{ year: 2022 }])
    realWorldYears.mockRejectedValueOnce(new Error('db down'))
    const noFuel = JSON.parse((await callTool('catalog_model', { make: 'volkswagen', model: 'golf' })).content[0].text)
    expect(noFuel.realWorldFuel).toBeUndefined()
    const make = JSON.parse((await callTool('catalog_model', { make: 'skoda' })).content[0].text)
    expect(make.models[0].url).toMatch(/\/cars\/skoda\/octavia$/)
    const missing = await callTool('catalog_model', { make: 'nope' })
    expect(missing.isError).toBe(true)
  })

  it('answers bad input with an error, not a service call', async () => {
    search.mockClear()
    const { json } = await rpc('tools/call', { name: 'search_knowledge', arguments: { q: 'a', lang: 'xx' } })
    const failed = !!json!.error || json!.result?.isError === true
    expect(failed).toBe(true)
    expect(search).not.toHaveBeenCalled()
  })

  it('answers a notification with 202 and no body', async () => {
    const body = { jsonrpc: '2.0', method: 'notifications/initialized' }
    const response = await service.handle(
      new Request('http://localhost/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify(body)
      }),
      body
    )
    expect(response.status).toBe(202)
  })
})
