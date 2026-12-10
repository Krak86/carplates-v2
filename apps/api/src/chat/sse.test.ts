import { describe, expect, it, vi } from 'vitest'
import type { ChatEvent } from '@carplates/shared'

import { sseEncode, sseStream } from './sse.js'

async function collect(it: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = []
  for await (const chunk of it) out.push(chunk)
  return out
}

describe('sseEncode', () => {
  it('writes an event name, one JSON data line and a blank line', () => {
    expect(sseEncode({ type: 'token', text: 'a\nb' })).toBe('event: token\ndata: {"type":"token","text":"a\\nb"}\n\n')
  })
})

describe('sseStream', () => {
  it('encodes every event, then aborts the upstream on normal completion', async () => {
    const abort = vi.fn()
    async function* events(): AsyncGenerator<ChatEvent> {
      yield { type: 'token', text: 'hi' }
      yield { type: 'done' }
    }
    const out = await collect(sseStream(events(), abort))
    expect(out).toEqual([sseEncode({ type: 'token', text: 'hi' }), sseEncode({ type: 'done' })])
    expect(abort).toHaveBeenCalledOnce()
  })

  it('aborts and closes the source when the consumer stops early (client disconnect)', async () => {
    const abort = vi.fn()
    const closed = vi.fn()
    async function* events(): AsyncGenerator<ChatEvent> {
      try {
        for (;;) yield { type: 'token', text: 'x' }
      } finally {
        closed()
      }
    }
    const stream = sseStream(events(), abort)
    await stream.next()
    await stream.return(undefined)
    expect(abort).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(closed).toHaveBeenCalled())
  })

  it('sends a ping comment while the source is quiet, then the event', async () => {
    async function* slow(): AsyncGenerator<ChatEvent> {
      await new Promise(r => setTimeout(r, 60))
      yield { type: 'done' }
    }
    const out = await collect(sseStream(slow(), () => undefined, 20))
    expect(out[0]).toBe(': ping\n\n')
    expect(out.at(-1)).toBe(sseEncode({ type: 'done' }))
  })
})
