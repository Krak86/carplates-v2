import { describe, expect, it, vi } from 'vitest'
import type { SemanticSearchResponse, SimilarModelsResponse } from '@carplates/shared'

import type { SemanticSearchService } from '../semantic-search/semantic-search.service.js'
import type { SimilarModelsService } from '../semantic-search/similar-models.service.js'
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
const service = new McpService(
  { search } as unknown as SemanticSearchService,
  { similar } as unknown as SimilarModelsService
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
