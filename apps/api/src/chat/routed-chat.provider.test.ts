import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChatErrorCode, ChatEvent, ChatRequest, SemanticHit } from '@carplates/shared'

import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import { LocalChatProvider, LOCAL_LONG_WAIT_MS } from './local-chat.provider.js'
import type { LocalLlmPort } from './local-llm-client.js'
import { LOCAL_BREAKER_MS, RoutedChatProvider } from './routed-chat.provider.js'

const hit: SemanticHit = {
  docId: 'faq:1',
  source: 'help',
  title: 'Plates',
  snippet: 'A plate can be kept when the car is sold.',
  url: '/about',
  distance: 0.2
}

const ask = (content: string): ChatRequest => ({ messages: [{ role: 'user', content }], lang: 'en' })
const HELP = 'Can I keep my plate?'
const PLATE = 'What car is BE 7116 AA?'

/** `hang` = never sends a word, until the signal aborts (then ends quietly, like the real client). */
type Script = string[] | 'down' | 'hang'

function localPort(...scripts: Script[]): LocalLlmPort & { calls: AbortSignal[] } {
  const calls: AbortSignal[] = []
  return {
    calls,
    async *stream({ signal }) {
      calls.push(signal)
      const script = scripts[Math.min(calls.length, scripts.length) - 1] ?? []
      if (script === 'down') throw new ChatUpstreamError('unavailable')
      if (script === 'hang') {
        await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))
        return
      }
      yield* script
    }
  }
}

function cloudStub(...script: (string | ChatErrorCode)[]) {
  const stream = vi.fn(async function* (): AsyncGenerator<ChatEvent> {
    for (const step of script) {
      if (step === 'rate' || step === 'unavailable' || step === 'budget') throw new ChatUpstreamError(step)
      yield { type: 'token', text: step }
    }
  })
  return { provider: { stream } satisfies ChatProvider, name: 'gemini-test', stream }
}

const local = (port: LocalLlmPort, hits: SemanticHit[] = [hit]): LocalChatProvider =>
  new LocalChatProvider(port, { search: async () => ({ hits, miss: hits.length === 0 }) as never })

async function collect(provider: ChatProvider, content: string, signal = new AbortController().signal) {
  const out: ChatEvent[] = []
  for await (const event of provider.stream(ask(content), signal)) out.push(event)
  return out
}

const text = (events: ChatEvent[]): string => events.flatMap(e => (e.type === 'token' ? [e.text] : [])).join('')
const models = (events: ChatEvent[]) => events.filter(e => e.type === 'model')
const links = (events: ChatEvent[]) => events.flatMap(e => (e.type === 'sources' ? e.sources.map(s => s.url) : []))

const localCloud = (reason?: string) => [
  { type: 'model', kind: 'local', name: 'Gemma 4 E2B' },
  { type: 'model', kind: 'cloud', name: 'gemini-test', fallback: reason }
]

afterEach(() => vi.useRealTimers())

describe('gemini', () => {
  it('passes Gemini through, errors included', async () => {
    const cloud = cloudStub('Hello')
    const events = await collect(new RoutedChatProvider({ mode: 'gemini', cloud }), PLATE)
    expect(events).toEqual([
      { type: 'model', kind: 'cloud', name: 'gemini-test' },
      { type: 'token', text: 'Hello' }
    ])
    await expect(collect(new RoutedChatProvider({ mode: 'gemini', cloud: cloudStub('rate') }), HELP)).rejects.toEqual(
      new ChatUpstreamError('rate')
    )
  })
})

describe('local', () => {
  const provider = (port: LocalLlmPort, hits?: SemanticHit[]) =>
    new RoutedChatProvider({ mode: 'local', local: local(port, hits) })

  it('answers from our texts with their links', async () => {
    const events = await collect(provider(localPort(['Yes, ', 'you can.'])), HELP)
    expect(models(events)).toEqual([{ type: 'model', kind: 'local', name: 'Gemma 4 E2B' }])
    expect(text(events)).toBe('Yes, you can.')
    expect(links(events)).toEqual(['/about'])
  })

  it('gives a plate question the fixed reply without calling the model', async () => {
    const port = localPort(['no'])
    const events = await collect(provider(port), PLATE)
    expect(models(events)).toEqual([])
    expect(events[0]).toEqual({ type: 'fixed_reply' })
    expect(links(events)).toEqual([`/${encodeURIComponent('ВЕ7116АА')}`])
    expect(port.calls).toHaveLength(0)
  })

  it.each([
    ['split into pieces', ['NO', '_ANS', 'WER']],
    ['in markdown', ['**', 'NO_ANSWER', '**']],
    ['translated', ['Нем', 'аї відпо', 'віді']]
  ])('never shows NO_ANSWER %s', async (_name, pieces) => {
    const events = await collect(provider(localPort(pieces)), HELP)
    expect(text(events)).not.toContain('NO')
    expect(links(events)).toEqual(['/stats', '/auctions'])
  })

  it('shows a text that only starts like NO_ANSWER', async () => {
    expect(text(await collect(provider(localPort(['NO', ', you cannot.'])), HELP))).toBe('NO, you cannot.')
  })

  it('never shows a refusal written as a sentence', async () => {
    const port = localPort(['Немає інформації про це', ' у наданих документах. ', 'Шукайте далі.'])
    const events = await collect(provider(port), HELP)
    expect(text(events)).not.toContain('інформації')
    expect(links(events)).toEqual(['/stats', '/auctions'])
  })

  it('does not call the model without a matching text', async () => {
    const port = localPort(['guess'])
    expect(links(await collect(provider(port, []), HELP))).toEqual(['/stats', '/auctions'])
    expect(port.calls).toHaveLength(0)
  })

  it('waits 45 s, then fails as unavailable', async () => {
    vi.useFakeTimers()
    const port = localPort('hang')
    const failed = expect(collect(provider(port), HELP)).rejects.toMatchObject({ code: 'unavailable' })
    await vi.advanceTimersByTimeAsync(LOCAL_LONG_WAIT_MS - 1)
    expect(port.calls[0]?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await failed
  })

  it('answers one question at a time, the next one waits', async () => {
    let finish = (): void => {}
    let running = 0
    let most = 0
    const port: LocalLlmPort = {
      async *stream() {
        most = Math.max(most, ++running)
        await new Promise<void>(resolve => (finish = resolve))
        running--
        yield 'ok'
      }
    }
    const routed = provider(port)
    const first = collect(routed, HELP)
    const second = collect(routed, HELP)
    await vi.waitFor(() => expect(running).toBe(1))
    finish()
    await first
    await vi.waitFor(() => expect(running).toBe(1))
    finish()
    expect(text(await second)).toBe('ok')
    expect(most).toBe(1)
  })

  it('aborts the model call when the visitor leaves', async () => {
    const port = localPort('hang')
    const controller = new AbortController()
    const done = collect(provider(port), HELP, controller.signal)
    await vi.waitFor(() => expect(port.calls).toHaveLength(1))
    controller.abort()
    expect(text(await done)).toBe('')
    expect(port.calls[0]?.aborted).toBe(true)
  })

  it('drops a waiting question whose visitor left, and still answers the next one', async () => {
    const port = localPort('hang', ['ok'])
    const routed = provider(port)
    const [first, second] = [new AbortController(), new AbortController()]
    const running = collect(routed, HELP, first.signal)
    await vi.waitFor(() => expect(port.calls).toHaveLength(1))
    const waiting = collect(routed, HELP, second.signal)
    second.abort()
    expect(text(await waiting)).toBe('')
    first.abort()
    await running
    expect(text(await collect(routed, HELP))).toBe('ok')
    expect(port.calls).toHaveLength(2)
  })
})

describe('gemini_first', () => {
  const provider = (cloud: ReturnType<typeof cloudStub>, port: LocalLlmPort) =>
    new RoutedChatProvider({ mode: 'gemini_first', cloud, local: local(port), localTimeoutMs: 15_000 })

  it('lets Gemini answer', async () => {
    const port = localPort(['no'])
    expect(text(await collect(provider(cloudStub('Hi'), port), HELP))).toBe('Hi')
    expect(port.calls).toHaveLength(0)
  })

  it.each([
    ['budget', 'budget'],
    ['rate', 'unavailable'],
    ['unavailable', 'unavailable']
  ] as const)('switches to local on %s', async (code, reason) => {
    const events = await collect(provider(cloudStub(code), localPort(['Yes.'])), HELP)
    expect(models(events)).toEqual([
      { type: 'model', kind: 'cloud', name: 'gemini-test' },
      { type: 'model', kind: 'local', name: 'Gemma 4 E2B', fallback: reason }
    ])
    expect(text(events)).toBe('Yes.')
  })

  it('does not switch after the first word', async () => {
    const port = localPort(['no'])
    await expect(collect(provider(cloudStub('Hi', 'rate'), port), HELP)).rejects.toMatchObject({ code: 'rate' })
    expect(port.calls).toHaveLength(0)
  })

  it('gives a plate question the fixed reply when Gemini fails', async () => {
    const port = localPort(['no'])
    const events = await collect(provider(cloudStub('budget'), port), PLATE)
    expect(events.map(e => e.type)).toEqual(['model', 'fixed_reply', 'token', 'sources'])
    expect(port.calls).toHaveLength(0)
  })

  it.each([
    ['has no answer', 'NO_ANSWER'],
    ['finds nothing to say', '**NO_ANSWER**']
  ])('leaves links when Gemini fails and our model %s', async (_name, answer) => {
    const events = await collect(provider(cloudStub('rate'), localPort([answer])), HELP)
    expect(events.map(e => e.type)).toEqual(['model', 'model', 'fixed_reply', 'token', 'sources'])
    expect(links(events)).toEqual(['/stats', '/auctions'])
  })

  it('fails as unavailable when both models are down', async () => {
    await expect(collect(provider(cloudStub('rate'), localPort('down')), HELP)).rejects.toMatchObject({
      code: 'unavailable'
    })
  })
})

describe('local_first', () => {
  const provider = (cloud: ReturnType<typeof cloudStub>, local_: LocalChatProvider, now?: () => number) =>
    new RoutedChatProvider({ mode: 'local_first', cloud, local: local_, localTimeoutMs: 15_000, now })

  it('lets our model answer', async () => {
    const cloud = cloudStub('no')
    expect(text(await collect(provider(cloud, local(localPort(['Yes.']))), HELP))).toBe('Yes.')
    expect(cloud.stream).not.toHaveBeenCalled()
  })

  it('hands a plate question straight to Gemini', async () => {
    const port = localPort(['no'])
    const events = await collect(provider(cloudStub('A Skoda.'), local(port)), PLATE)
    expect(models(events)).toEqual([{ type: 'model', kind: 'cloud', name: 'gemini-test', fallback: 'live_data' }])
    expect(port.calls).toHaveLength(0)
  })

  it.each([
    ['NO_ANSWER', local(localPort(['NO_ANSWER'])), 'not_found'],
    ['no matching text', local(localPort(['guess']), []), 'not_found'],
    ['a server that is down', local(localPort('down')), 'unavailable'],
    ['an empty answer', local(localPort([])), 'unavailable']
  ])('switches to Gemini on %s', async (_name, ours, reason) => {
    const events = await collect(provider(cloudStub('Hi'), ours), HELP)
    expect(models(events)).toEqual(localCloud(reason))
    expect(text(events)).toBe('Hi')
  })

  it('switches when there is no first word in time', async () => {
    vi.useFakeTimers()
    const done = collect(provider(cloudStub('Hi'), local(localPort('hang'))), HELP)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(models(await done)).toEqual(localCloud('slow'))
  })

  it('switches at once while our model is busy', async () => {
    const port = localPort('hang', ['no'])
    const routed = provider(cloudStub('Hi'), local(port))
    const controller = new AbortController()
    const first = collect(routed, HELP, controller.signal)
    await vi.waitFor(() => expect(port.calls).toHaveLength(1))
    expect(models(await collect(routed, HELP))).toEqual(localCloud('unavailable'))
    controller.abort()
    await first
  })

  it('leaves a link when Gemini cannot be used for live data, and fails when it was a slow or broken model', async () => {
    const events = await collect(provider(cloudStub('budget'), local(localPort(['NO_ANSWER']))), HELP)
    expect(links(events)).toEqual(['/stats', '/auctions'])
    await expect(collect(provider(cloudStub('budget'), local(localPort('down'))), HELP)).rejects.toMatchObject({
      code: 'budget'
    })
  })

  it('skips our model for 5 minutes after 3 failures in a row', async () => {
    let time = 0
    const port = localPort('down', 'down', 'down', ['Yes.'])
    const routed = provider(cloudStub('Hi'), local(port), () => time)
    for (let i = 0; i < 3; i++) await collect(routed, HELP)
    expect(models(await collect(routed, HELP))).toEqual([
      { type: 'model', kind: 'cloud', name: 'gemini-test', fallback: 'unavailable' }
    ])
    expect(port.calls).toHaveLength(3)
    time = LOCAL_BREAKER_MS
    expect(text(await collect(routed, HELP))).toBe('Yes.')
  })

  it('links to the plate when Gemini cannot look it up', async () => {
    const events = await collect(provider(cloudStub('budget'), local(localPort(['no']))), PLATE)
    expect(events.map(e => e.type)).toEqual(['model', 'fixed_reply', 'token', 'sources'])
    expect(links(events)).toEqual([`/${encodeURIComponent('ВЕ7116АА')}`])
  })

  it('does not switch when our model breaks after a shown sentence', async () => {
    const cloud = cloudStub('no')
    const port: LocalLlmPort = {
      async *stream() {
        yield 'Yes. '
        throw new ChatUpstreamError('unavailable')
      }
    }
    const events: ChatEvent[] = []
    const read = async () => {
      for await (const event of provider(cloud, local(port)).stream(ask(HELP), new AbortController().signal))
        events.push(event)
    }
    await expect(read()).rejects.toMatchObject({ code: 'unavailable' })
    expect(text(events)).toBe('Yes. ')
    expect(cloud.stream).not.toHaveBeenCalled()
  })

  it('switches when our model breaks inside the first sentence, which is not shown yet', async () => {
    const port: LocalLlmPort = {
      async *stream() {
        yield 'Yes, '
        throw new ChatUpstreamError('unavailable')
      }
    }
    const events = await collect(provider(cloudStub('Hi'), local(port)), HELP)
    expect(models(events)).toEqual(localCloud('unavailable'))
    expect(text(events)).toBe('Hi')
  })

  it.each([
    ['an answer', ['Yes.']],
    ['NO_ANSWER', ['NO_ANSWER']]
  ])('counts failures only in a row: %s resets the count', async (_name, between) => {
    const port = localPort('down', 'down', between, 'down', 'down', ['Yes.'])
    const routed = provider(cloudStub('Hi'), local(port))
    for (let i = 0; i < 5; i++) await collect(routed, HELP)
    expect(text(await collect(routed, HELP))).toBe('Yes.')
    expect(port.calls).toHaveLength(6)
  })

  it('does not count a busy model as a failure', async () => {
    const port = localPort('hang', ['Yes.'])
    const routed = provider(cloudStub('Hi'), local(port))
    const controller = new AbortController()
    const first = collect(routed, HELP, controller.signal)
    await vi.waitFor(() => expect(port.calls).toHaveLength(1))
    for (let i = 0; i < 3; i++) await collect(routed, HELP)
    controller.abort()
    await first
    expect(text(await collect(routed, HELP))).toBe('Yes.')
  })
})
