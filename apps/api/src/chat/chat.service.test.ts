import { NotFoundException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import type { ChatEvent, ChatRequest } from '@carplates/shared'

import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import type { ChatTrace, ChatTraceSink } from './chat-trace.js'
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
    const local = { usesGoogle: false, stream: new FakeChatProvider().stream }
    expect(new ChatService(local).status('UA')).toEqual({ enabled: true, google: false })
    const mixed = { usesGoogle: true, localModel: 'small', stream: new FakeChatProvider().stream }
    expect(new ChatService(mixed).status('UA')).toEqual({ enabled: true, localModel: 'small' })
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
    expect(events.slice(0, 2)).toMatchObject([{ type: 'model', kind: 'cloud' }, { type: 'token' }])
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
    expect(types.slice(0, 3)).toEqual(['model', 'tool_start', 'tool_end'])
    expect(types).toContain('sources')
  })

  it('switches to a colleague for the magic questions, and replies with no model for !fixed', async () => {
    const [slow, live, fixed] = await Promise.all(['!slow', '!live', '!fixed'].map(q => run(service, q)))
    expect(slow?.filter(e => e.type === 'model')).toMatchObject([
      { kind: 'local' },
      { kind: 'cloud', fallback: 'slow' }
    ])
    expect(live?.filter(e => e.type === 'model')).toMatchObject([{ kind: 'cloud', fallback: 'live_data' }])
    expect(fixed?.slice(0, 3).map(e => e.type)).toEqual(['model', 'fixed_reply', 'token'])
  }, 15_000)

  it('saves one trace per answer and puts its id in done', async () => {
    const saved: { id: string; trace: ChatTrace }[] = []
    const traced = new ChatService(new FakeChatProvider(), {
      save: async (id, trace) => void saved.push({ id, trace }),
      feedback: async () => true
    })
    const events = await run(traced, 'hello')
    const done = events.at(-1)
    expect(done).toMatchObject({ type: 'done', answerId: saved[0]?.id })
    expect(saved).toHaveLength(1)
    expect(saved[0]?.trace).toMatchObject({ lang: 'en', errorCode: null })
    expect(saved[0]?.trace.msFirstToken).toBeGreaterThanOrEqual(0)
    expect(saved[0]?.trace.msDone).toBeGreaterThanOrEqual(saved[0]?.trace.msFirstToken ?? 0)
  })

  it('traces a failed answer with its error code and no done', async () => {
    const saved: ChatTrace[] = []
    const traced = new ChatService(new FakeChatProvider(), {
      save: async (_id, trace) => void saved.push(trace),
      feedback: async () => true
    })
    expect(await run(traced, '!budget')).toEqual([{ type: 'error', code: 'budget' }])
    expect(saved[0]?.errorCode).toBe('budget')
  })

  it('traces who answered: the last model event wins, and a fixed reply means no model', async () => {
    const saved: ChatTrace[] = []
    const sink: ChatTraceSink = { save: async (_id, trace) => void saved.push(trace), feedback: async () => true }
    const emitting = (events: ChatEvent[]): ChatService =>
      new ChatService(
        {
          async *stream() {
            yield* events
          }
        },
        sink
      )
    const local: ChatEvent = { type: 'model', kind: 'local', name: 'small' }
    const cloud: ChatEvent = { type: 'model', kind: 'cloud', name: 'big', fallback: 'slow' }

    await run(emitting([local, cloud, { type: 'token', text: 'a' }]), 'x')
    expect(saved[0]).toMatchObject({ provider: 'cloud', model: 'big', fallbackReason: 'slow', geminiCalls: 0 })

    await run(emitting([cloud, { type: 'fixed_reply' }, { type: 'token', text: 'a' }]), 'x')
    expect(saved[1]).toMatchObject({ provider: null, model: null, fallbackReason: 'slow' })
  })

  it('does not trace an aborted answer', async () => {
    const saved: ChatTrace[] = []
    const traced = new ChatService(new FakeChatProvider(), {
      save: async (_id, trace) => void saved.push(trace),
      feedback: async () => true
    })
    const ac = new AbortController()
    for await (const _ of traced.stream(request('one two three four'), ac.signal)) ac.abort()
    expect(saved).toHaveLength(0)
  })

  describe('feedback', () => {
    const id = '0b8f6a52-6c0a-4f0e-9d4e-2f7c1b1c9a11'
    const sink = (known: string[], calls: unknown[] = []): ChatTraceSink => ({
      save: async () => undefined,
      feedback: async (answer, body) => {
        calls.push([answer, body])
        return known.includes(answer)
      }
    })

    it('passes a known answer id and the body through', async () => {
      const calls: unknown[] = []
      await new ChatService(new FakeChatProvider(), sink([id], calls)).feedback(id, { rating: 'down', reason: 'wrong' })
      expect(calls).toEqual([[id, { rating: 'down', reason: 'wrong' }]])
    })

    it('404s an unknown id, a non-uuid (the store is not asked) and a chat without tracing, all the same', async () => {
      const calls: unknown[] = []
      const traced = new ChatService(new FakeChatProvider(), sink([], calls))
      await expect(traced.feedback(id, { rating: 'up' })).rejects.toBeInstanceOf(NotFoundException)
      calls.length = 0
      await expect(traced.feedback('not-a-uuid', { rating: 'up' })).rejects.toBeInstanceOf(NotFoundException)
      expect(calls).toHaveLength(0)
      await expect(new ChatService(new FakeChatProvider()).feedback(id, { rating: 'up' })).rejects.toMatchObject({
        status: 404
      })
    })
  })

  it('exports ChatUpstreamError with its code', () => {
    expect(new ChatUpstreamError('rate').code).toBe('rate')
  })
})
