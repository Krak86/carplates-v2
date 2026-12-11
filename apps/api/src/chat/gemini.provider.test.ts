import { describe, expect, it, vi } from 'vitest'
import type { ChatEvent, ChatRequest, SemanticHit } from '@carplates/shared'

import { ChatUpstreamError } from './chat-provider.js'
import { newTrace } from './chat-trace.js'
import type { GeminiChunk, GeminiPort, GeminiRequest } from './gemini-client.js'
import { CHAT_MAX_TOOL_ROUNDS, GeminiChatProvider } from './gemini.provider.js'

const request: ChatRequest = { messages: [{ role: 'user', content: 'How do I check a plate?' }], lang: 'en' }

const hit = (url: string | null, title = 'Help'): SemanticHit => ({
  docId: `help/${title}`,
  source: 'help',
  title,
  snippet: 'Type the plate in the search box.',
  url,
  distance: 0.12
})

const text = (t: string): GeminiChunk => ({ text: t, parts: [{ text: t }] })
const call = (name: string, args: unknown = {}): GeminiChunk => ({
  parts: [{ functionCall: { name, args: args as Record<string, unknown> } }]
})

/** One scripted round per `stream` call. */
function setup(
  rounds: GeminiChunk[][],
  opts: { hits?: SemanticHit[]; motHits?: SemanticHit[]; miss?: boolean; take?: boolean[] } = {}
) {
  const seen: GeminiRequest[] = []
  const port: GeminiPort = {
    async *stream(req) {
      seen.push({ ...req, contents: structuredClone(req.contents) })
      for (const chunk of rounds[seen.length - 1] ?? []) yield chunk
    }
  }
  const takes = [...(opts.take ?? [])]
  const budget = {
    take: vi.fn(async () => takes.shift() ?? true),
    record: vi.fn(async () => {}),
    recordError: vi.fn(async () => {})
  }
  const retrieval = {
    search: vi.fn(async (q: { source?: string }) =>
      q.source === 'mot'
        ? { q: '', lang: 'en' as const, hits: opts.motHits ?? [], miss: !opts.motHits }
        : { q: '', lang: 'en' as const, hits: opts.hits ?? [], miss: opts.miss ?? false }
    )
  }
  const tools = {
    declarations: [{ name: 'lookup_plate', description: 'd', parametersJsonSchema: {} }],
    run: vi.fn(async () => ({ data: { brand: 'VW' }, source: { title: 'AA1234BB', url: '/AA1234BB' } }))
  }
  const provider = new GeminiChatProvider(port, retrieval, tools, budget, { model: 'm', today: () => '2026-12-10' })
  return { provider, seen, budget, retrieval, tools }
}

async function collect(provider: GeminiChatProvider, signal = new AbortController().signal): Promise<ChatEvent[]> {
  const out: ChatEvent[] = []
  for await (const e of provider.stream(request, signal)) out.push(e)
  return out
}

describe('GeminiChatProvider', () => {
  it('fills the trace: chunks, distances, calls, tokens and tool timings', async () => {
    const { provider } = setup(
      [
        [{ ...call('lookup_plate'), usage: { inputTokens: 10, outputTokens: 2 } }],
        [{ ...text('ok'), usage: { inputTokens: 30, outputTokens: 5 } }]
      ],
      { hits: [hit('/read/help', 'A')] }
    )
    const trace = newTrace('en')
    for await (const _ of provider.stream(request, new AbortController().signal, trace)) void _
    expect(trace).toMatchObject({
      chunkIds: ['help/A'],
      distances: [0.12],
      geminiCalls: 2,
      tokensIn: 40,
      tokensOut: 7
    })
    expect(trace.tools).toEqual([{ name: 'lookup_plate', ms: expect.any(Number), ok: true }])
  })

  it('streams tokens, then the retrieved pages as sources (internal links only, no duplicates)', async () => {
    const { provider, seen, retrieval } = setup([[text('Hello '), text('there')]], {
      hits: [hit('/read/help', 'A'), hit(null, 'B'), hit('/read/help', 'C'), hit('/x', 'D')]
    })
    const events = await collect(provider)
    expect(events).toEqual([
      { type: 'token', text: 'Hello ' },
      { type: 'token', text: 'there' },
      {
        type: 'sources',
        sources: [
          { title: 'A', url: '/read/help' },
          { title: 'D', url: '/x' }
        ]
      }
    ])
    expect(retrieval.search).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'How do I check a plate?', lang: 'en', limit: 4 })
    )
    expect(seen[0]?.system).toContain('Today is 2026-12-10')
    expect(seen[0]?.system).toContain('Type the plate')
    expect(seen[0]?.tools).toHaveLength(1)
  })

  it('puts MOT fault hits first and fills the rest from the general hits without duplicates', async () => {
    const mot = [
      hit('/cars/vw/golf?section=faults', 'Golf faults'),
      hit('/cars/vw/golf2', 'Golf faults 2'),
      hit('/m3', 'Golf faults 3')
    ]
    const { provider, seen, retrieval } = setup([[text('ok')]], {
      motHits: mot,
      hits: [hit('/cars/vw/golf', 'Catalog'), { ...mot[0]!, url: '/dup' }, hit('/r1', 'R1'), hit('/r2', 'R2')]
    })
    const events = await collect(provider)
    expect(retrieval.search).toHaveBeenCalledWith(expect.objectContaining({ source: 'mot', limit: 2 }))
    const system = seen[0]?.system ?? ''
    expect(system.indexOf('Golf faults')).toBeLessThan(system.indexOf('Catalog'))
    expect(system.match(/\[\d\]/g)).toHaveLength(4)
    const urls = events.flatMap(e => (e.type === 'sources' ? e.sources.map(s => s.url) : []))
    expect(urls.slice(0, 2)).toEqual(['/cars/vw/golf?section=faults', '/cars/vw/golf2'])
  })

  it('drops weak retrieval and survives a failing retrieval', async () => {
    const weak = setup([[text('ok')]], { hits: [hit('/a')], miss: true })
    expect(await collect(weak.provider)).toEqual([{ type: 'token', text: 'ok' }])
    expect(weak.seen[0]?.system).toContain('No documents matched')

    const failing = setup([[text('ok')]])
    failing.retrieval.search.mockRejectedValueOnce(new Error('embedder down'))
    expect(await collect(failing.provider)).toEqual([{ type: 'token', text: 'ok' }])
  })

  it('runs a tool round: tool_start / tool_end, the result goes back to the model, the tool link leads the sources', async () => {
    const { provider, seen, tools, budget } = setup([[call('lookup_plate', { plate: 'AA1234BB' })], [text('A VW.')]], {
      hits: [hit('/read/help')]
    })
    const events = await collect(provider)
    expect(events.map(e => e.type)).toEqual(['tool_start', 'tool_end', 'token', 'sources'])
    expect(tools.run).toHaveBeenCalledWith('lookup_plate', { plate: 'AA1234BB' })
    const second = seen[1]?.contents ?? []
    expect(second.at(-2)?.role).toBe('model')
    expect(second.at(-1)?.parts?.[0]?.functionResponse).toEqual({
      name: 'lookup_plate',
      response: { output: { brand: 'VW' } }
    })
    const last = events.at(-1)
    expect(last).toEqual({
      type: 'sources',
      sources: [
        { title: 'AA1234BB', url: '/AA1234BB' },
        { title: 'Help', url: '/read/help' }
      ]
    })
    expect(budget.take).toHaveBeenCalledTimes(2)
    expect(budget.record).toHaveBeenCalledWith({ toolCalls: 1 })
  })

  it('tells the model a tool failed instead of failing the stream', async () => {
    const { provider, seen, tools } = setup([[call('lookup_plate')], [text('Sorry.')]])
    tools.run.mockRejectedValueOnce(new Error('tool timeout'))
    const events = await collect(provider)
    expect(events.map(e => e.type)).toEqual(['tool_start', 'tool_end', 'token'])
    expect(seen[1]?.contents.at(-1)?.parts?.[0]?.functionResponse?.response).toEqual({
      output: { error: 'tool_failed' }
    })
  })

  it('stops calling tools after the round limit (the last call offers none)', async () => {
    const rounds = [...Array(CHAT_MAX_TOOL_ROUNDS)].map(() => [call('lookup_plate')])
    const { provider, seen } = setup([...rounds, [text('Done.')]])
    await collect(provider)
    expect(seen).toHaveLength(CHAT_MAX_TOOL_ROUNDS + 1)
    expect(seen.at(-1)?.tools).toEqual([])
  })

  it('uses the last (cumulative) usage of a call, not the sum', async () => {
    const { provider, budget } = setup([
      [
        { ...text('a'), usage: { inputTokens: 100, outputTokens: 1 } },
        { ...text('b'), usage: { inputTokens: 100, outputTokens: 5 } }
      ]
    ])
    await collect(provider)
    expect(budget.record).toHaveBeenCalledWith({ inputTokens: 100, outputTokens: 5 })
  })

  it('fails with `budget` when the day is used up, and counts the error', async () => {
    const { provider, budget } = setup([[text('x')]], { take: [false] })
    await expect(collect(provider)).rejects.toMatchObject({ code: 'budget' })
    expect(budget.recordError).toHaveBeenCalledWith('budget')
  })

  it('counts and rethrows an upstream error from the model', async () => {
    const { budget } = setup([])
    const failing = new GeminiChatProvider(
      {
        stream: () => ({
          [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new ChatUpstreamError('rate')) })
        })
      },
      { search: async () => ({ q: '', lang: 'en', hits: [], miss: false }) },
      { declarations: [], run: async () => ({ data: null }) },
      budget,
      { model: 'm' }
    )
    await expect(collect(failing)).rejects.toMatchObject({ code: 'rate' })
    expect(budget.recordError).toHaveBeenCalledWith('rate')
  })

  it('stops quietly when the client aborts', async () => {
    const controller = new AbortController()
    const { provider } = setup([[text('a'), text('b')]])
    const out: ChatEvent[] = []
    for await (const e of provider.stream(request, controller.signal)) {
      out.push(e)
      controller.abort()
    }
    expect(out).toEqual([{ type: 'token', text: 'a' }])
  })
})
