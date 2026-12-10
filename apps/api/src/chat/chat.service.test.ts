import { describe, expect, it } from 'vitest'
import type { ChatEvent, ChatRequest } from '@carplates/shared'

import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import { ChatService } from './chat.service.js'
import { FakeChatProvider } from './fake-chat.provider.js'

const request = (content: string): ChatRequest => ({ messages: [{ role: 'user', content }], lang: 'en' })

async function run(service: ChatService, content: string, signal = new AbortController().signal): Promise<ChatEvent[]> {
  const out: ChatEvent[] = []
  for await (const e of service.stream(request(content), signal)) out.push(e)
  return out
}

describe('ChatService.status', () => {
  it('is enabled with a provider and disabled without one', () => {
    expect(new ChatService(new FakeChatProvider()).status(undefined)).toEqual({ enabled: true })
    expect(new ChatService(null).status('UA')).toEqual({ enabled: false, reason: 'disabled' })
  })

  it('answers region for a blocked country, before anything else', () => {
    expect(new ChatService(new FakeChatProvider()).status('DE')).toEqual({ enabled: false, reason: 'region' })
    expect(new ChatService(null).status('GB')).toEqual({ enabled: false, reason: 'region' })
  })

  it('treats a missing header, XX and T1 as allowed', () => {
    const service = new ChatService(new FakeChatProvider())
    for (const c of [undefined, 'XX', 'T1']) expect(service.status(c).enabled).toBe(true)
  })
})

describe('ChatService.stream', () => {
  const service = new ChatService(new FakeChatProvider())

  it('streams tokens and ends with done', async () => {
    const events = await run(service, 'hello')
    expect(events[0]).toMatchObject({ type: 'token' })
    expect(events.at(-1)).toEqual({ type: 'done' })
    expect(
      events
        .filter(e => e.type === 'token')
        .map(e => (e as { text: string }).text)
        .join('')
    ).toContain('hello')
  })

  it('maps provider errors to error events with their code, and no done', async () => {
    expect(await run(service, '!rate')).toEqual([{ type: 'error', code: 'rate' }])
    expect(await run(service, '!budget')).toEqual([{ type: 'error', code: 'budget' }])
    expect(await run(service, '!fail')).toEqual([{ type: 'error', code: 'unavailable' }])
  })

  it('turns an unexpected throw into unavailable', async () => {
    const boom: ChatProvider = {
      // eslint-disable-next-line require-yield
      async *stream() {
        throw new Error('socket hang up')
      }
    }
    expect(await run(new ChatService(boom), 'x')).toEqual([{ type: 'error', code: 'unavailable' }])
  })

  it('emits nothing more once the client is gone', async () => {
    const ac = new AbortController()
    const out: ChatEvent[] = []
    for await (const e of service.stream(request('one two three four'), ac.signal)) {
      out.push(e)
      ac.abort()
    }
    expect(out.length).toBeLessThanOrEqual(2)
    expect(out.some(e => e.type === 'done' || e.type === 'error')).toBe(false)
  })

  it('shows a tool round and a source chip for !tool', async () => {
    const types = (await run(service, '!tool')).map(e => e.type)
    expect(types.slice(0, 2)).toEqual(['tool_start', 'tool_end'])
    expect(types).toContain('sources')
  })

  it('exports ChatUpstreamError with its code', () => {
    expect(new ChatUpstreamError('rate').code).toBe('rate')
  })
})
