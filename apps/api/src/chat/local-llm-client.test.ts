import { describe, expect, it, vi } from 'vitest'

import { createLocalLlmPort } from './local-llm-client.js'
import type { LocalLlmPort } from './local-llm-client.js'

const event = (delta: Record<string, unknown>): string => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`
const DONE = 'data: [DONE]\n\n'

/** A response body delivered in exactly these pieces. */
function body(pieces: (string | Uint8Array)[], cancel = vi.fn()): Response {
  const queue = pieces.map(p => (typeof p === 'string' ? new TextEncoder().encode(p) : p))
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        const next = queue.shift()
        if (next) controller.enqueue(next)
        else controller.close()
      },
      cancel
    })
  )
}

function setup(response: () => Response | Promise<Response>) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => response())
  return { port: createLocalLlmPort('http://llm:8080/', { fetch }), fetch }
}

async function collect(port: LocalLlmPort, signal = new AbortController().signal): Promise<string[]> {
  const out: string[] = []
  for await (const text of port.stream({ messages: [{ role: 'user', content: 'Hi' }], signal })) out.push(text)
  return out
}

describe('createLocalLlmPort', () => {
  it('posts a streaming request with thinking off and yields the text only', async () => {
    const { port, fetch } = setup(() =>
      body([
        event({ role: 'assistant', content: null }),
        event({ reasoning_content: 'hmm' }),
        ': ping\n\n',
        event({ content: 'Hello' }),
        event({ content: ' there' }),
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
        DONE
      ])
    )
    expect(await collect(port)).toEqual(['Hello', ' there'])
    const [url, init] = fetch.mock.calls[0] ?? []
    expect(url).toBe('http://llm:8080/v1/chat/completions')
    expect(JSON.parse(String(init?.body))).toEqual({
      temperature: 0.2,
      max_tokens: 300,
      reasoning_effort: 'none',
      stream: true,
      messages: [{ role: 'user', content: 'Hi' }]
    })
  })

  it('joins events and characters split between network pieces', async () => {
    const bytes = new TextEncoder().encode(event({ content: 'Привіт' }) + DONE)
    const cut = bytes.indexOf(0xd0) + 1 // inside the first two-byte letter
    const { port } = setup(() => body([bytes.slice(0, 5), bytes.slice(5, cut), bytes.slice(cut)]))
    expect(await collect(port)).toEqual(['Привіт'])
  })

  it.each([
    ['an error status', () => new Response('loading', { status: 503 })],
    ['a refused connection', () => Promise.reject(new TypeError('fetch failed'))],
    ['a stream cut before [DONE]', () => body([event({ content: 'a' })])],
    ['a chunk of another shape', () => body(['data: {"error":{"message":"x"}}\n\n'])],
    ['broken JSON', () => body(['data: {\n\n'])],
    ['an endless line', () => body(['x'.repeat(70_000)])]
  ])('fails as unavailable on %s', async (_, response) => {
    await expect(collect(setup(response).port)).rejects.toMatchObject({ code: 'unavailable' })
  })

  it('ends quietly when the caller aborts while waiting for the server', async () => {
    const controller = new AbortController()
    const fetch = vi.fn<typeof globalThis.fetch>(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        })
    )
    const result = collect(createLocalLlmPort('http://llm:8080', { fetch }), controller.signal)
    controller.abort()
    expect(await result).toEqual([])
  })

  it('stops yielding after an abort and closes the connection', async () => {
    const controller = new AbortController()
    const cancel = vi.fn()
    const { port } = setup(() => body([event({ content: 'a' }), event({ content: 'b' }), DONE], cancel))
    const out: string[] = []
    for await (const text of port.stream({ messages: [], signal: controller.signal })) {
      out.push(text)
      controller.abort()
    }
    expect(out).toEqual(['a'])
    expect(cancel).toHaveBeenCalled()
  })

  it('closes the connection when the caller leaves early', async () => {
    const cancel = vi.fn()
    const { port } = setup(() => body([event({ content: 'a' }), event({ content: 'b' }), DONE], cancel))
    for await (const _ of port.stream({ messages: [], signal: new AbortController().signal })) break
    expect(cancel).toHaveBeenCalled()
  })
})
