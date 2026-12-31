import { describe, expect, it } from 'vitest'

import {
  CHAT_WIDTH_MIN,
  CHAT_PERSONAS,
  chatHelperIndex,
  chatPersonaIndex,
  applyRating,
  chatShareUrl,
  clampChatWidth,
  errorForStatus,
  prefillFromParam,
  initialChatState,
  reduceChat,
  toRequestMessages,
  toolLabelKey,
  dictatedMessage
} from './helpers'
import type { ChatAction, ChatState } from './types'

const run = (actions: ChatAction[], from: ChatState = initialChatState): ChatState => actions.reduce(reduceChat, from)
const asked = (): ChatState => run([{ type: 'send', text: 'hi' }])

describe('reduceChat', () => {
  it('send adds the user turn and an empty assistant turn, and starts streaming', () => {
    const s = asked()
    expect(s.phase).toBe('streaming')
    expect(s.turns.map(t => [t.role, t.text])).toEqual([
      ['user', 'hi'],
      ['assistant', '']
    ])
  })

  it('ignores send while busy', () => {
    expect(run([{ type: 'send', text: 'again' }], asked())).toEqual(asked())
  })

  it('appends tokens and finishes on done', () => {
    const s = run([{ type: 'token', text: 'He' }, { type: 'token', text: 'llo' }, { type: 'done' }], asked())
    expect(s.turns[1]?.text).toBe('Hello')
    expect(s.phase).toBe('done')
  })

  it('tracks tool steps: running, then done, back to streaming', () => {
    let s = run([{ type: 'tool_start', name: 'lookup_plate' }], asked())
    expect(s.phase).toBe('tool-running')
    expect(s.turns[1]?.tools).toEqual([{ name: 'lookup_plate', status: 'running' }])
    s = run([{ type: 'tool_end', name: 'lookup_plate' }], s)
    expect(s.phase).toBe('streaming')
    expect(s.turns[1]?.tools).toEqual([{ name: 'lookup_plate', status: 'done' }])
  })

  it('stays tool-running while another step is open, and ignores a tool_end for an unknown tool', () => {
    let s = run(
      [
        { type: 'tool_start', name: 'a' },
        { type: 'tool_start', name: 'b' },
        { type: 'tool_end', name: 'a' }
      ],
      asked()
    )
    expect(s.phase).toBe('tool-running')
    const before = s
    s = run([{ type: 'tool_end', name: 'zzz' }], s)
    expect(s).toBe(before)
  })

  it('keeps sources in the order received', () => {
    const sources = [
      { title: 'B', url: '/b' },
      { title: 'A', url: '/a' }
    ]
    expect(run([{ type: 'sources', sources }], asked()).turns[1]?.sources).toEqual(sources)
  })

  it('an error event ends the answer with its code, a partial answer stays', () => {
    const s = run(
      [
        { type: 'token', text: 'part' },
        { type: 'error', code: 'budget' }
      ],
      asked()
    )
    expect(s.phase).toBe('error')
    expect(s.error).toBe('budget')
    expect(s.turns[1]?.text).toBe('part')
  })

  it('abort keeps the partial text and marks the run cancelled; late events are ignored', () => {
    let s = run([{ type: 'token', text: 'part' }, { type: 'abort' }], asked())
    expect(s.phase).toBe('cancelled')
    s = run([{ type: 'token', text: 'late' }, { type: 'done' }, { type: 'error', code: 'rate' }], s)
    expect(s.phase).toBe('cancelled')
    expect(s.turns[1]?.text).toBe('part')
  })

  it('ignores server events and abort when idle', () => {
    expect(run([{ type: 'token', text: 'x' }, { type: 'abort' }, { type: 'done' }])).toBe(initialChatState)
  })

  it('retry replaces the failed assistant turn and streams again', () => {
    const failed = run(
      [
        { type: 'token', text: 'part' },
        { type: 'fail', code: 'unavailable' }
      ],
      asked()
    )
    const s = run([{ type: 'retry' }], failed)
    expect(s.phase).toBe('streaming')
    expect(s.error).toBeNull()
    expect(s.turns.map(t => [t.role, t.text])).toEqual([
      ['user', 'hi'],
      ['assistant', '']
    ])
  })

  it('does not retry a rate or budget error, nor an idle / done chat', () => {
    const rate = run([{ type: 'fail', code: 'rate' }], asked())
    expect(run([{ type: 'retry' }], rate)).toBe(rate)
    const budget = run([{ type: 'error', code: 'budget' }], asked())
    expect(run([{ type: 'retry' }], budget)).toBe(budget)
    const done = run([{ type: 'done' }], asked())
    expect(run([{ type: 'retry' }], done)).toBe(done)
  })

  it('cooldown_end unlocks only after a rate error', () => {
    const rate = run([{ type: 'fail', code: 'rate' }], asked())
    expect(run([{ type: 'cooldown_end' }], rate).phase).toBe('idle')
    const other = run([{ type: 'fail', code: 'unavailable' }], asked())
    expect(run([{ type: 'cooldown_end' }], other)).toBe(other)
  })

  it('a new question after a finished answer appends to the conversation', () => {
    const s = run([{ type: 'token', text: 'a' }, { type: 'done' }, { type: 'send', text: 'next' }], asked())
    expect(s.turns).toHaveLength(4)
    expect(s.phase).toBe('streaming')
  })
})

describe('feedback state', () => {
  const ID = '0b8f6a52-6c0a-4f0e-9d4e-2f7c1b1c9a11'
  const answered = (): ChatState =>
    run(
      [
        { type: 'token', text: 'ok' },
        { type: 'done', answerId: ID }
      ],
      asked()
    )

  it('done stores the answer id on the last answer, and tolerates a missing one', () => {
    expect(answered().turns[1]?.answerId).toBe(ID)
    expect(run([{ type: 'token', text: 'ok' }, { type: 'done' }], asked()).turns[1]?.answerId).toBeUndefined()
  })

  it('done keeps how long the answer took, with or without an answer id', () => {
    const s = run(
      [
        { type: 'token', text: 'ok' },
        { type: 'done', ms: 3200 }
      ],
      asked()
    )
    expect(s.turns[1]?.ms).toBe(3200)
  })

  it('rate sets the thumb on that answer only, and a new thumb replaces the old reason', () => {
    const down = reduceChat(answered(), { type: 'rate', answerId: ID, rating: 'down', reason: 'wrong' })
    expect(down.turns[1]).toMatchObject({ rating: 'down', reason: 'wrong' })
    expect(down.turns[0]?.rating).toBeUndefined()
    expect(down.phase).toBe('done')
    const up = reduceChat(down, { type: 'rate', answerId: ID, rating: 'up' })
    expect(up.turns[1]?.rating).toBe('up')
    expect(up.turns[1]?.reason).toBeUndefined()
  })

  it('rate ignores an unknown id and works while the next answer streams', () => {
    const state = answered()
    expect(reduceChat(state, { type: 'rate', answerId: 'x', rating: 'up' }).turns).toEqual(state.turns)
    const next = reduceChat(state, { type: 'send', text: 'again' })
    const rated = reduceChat(next, { type: 'rate', answerId: ID, rating: 'up' })
    expect(rated.phase).toBe('streaming')
    expect(rated.turns[1]?.rating).toBe('up')
  })

  it('applyRating leaves the other turns as they are', () => {
    const turns = answered().turns
    const out = applyRating(turns, ID, 'down', 'outdated')
    expect(out[0]).toBe(turns[0])
    expect(out[1]).toMatchObject({ rating: 'down', reason: 'outdated' })
  })
})

describe('toRequestMessages', () => {
  it('drops the trailing assistant turn and empty assistant turns', () => {
    const again = run([{ type: 'send', text: 'second' }], run([{ type: 'fail', code: 'unavailable' }], asked()))
    expect(toRequestMessages(again.turns)).toEqual([
      { role: 'user', content: 'hi' },
      { role: 'user', content: 'second' }
    ])
  })

  it('keeps the last 6 and caps the length', () => {
    const turns = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
      text: `m${i}`.padEnd(2000, 'x'),
      tools: [],
      sources: []
    }))
    const out = toRequestMessages([...turns, { role: 'user', text: 'last', tools: [], sources: [] }])
    expect(out).toHaveLength(6)
    expect(out.at(-1)).toEqual({ role: 'user', content: 'last' })
    expect(out.every(m => m.content.length <= 1000)).toBe(true)
  })
})

describe('mappings', () => {
  it('maps HTTP status to a UI error', () => {
    expect(errorForStatus(403)).toBe('region')
    expect(errorForStatus(503)).toBe('unavailable')
  })
  it('labels known tools and falls back for others', () => {
    expect(toolLabelKey('lookup_plate')).toBe('chat.tool.lookup_plate')
    expect(toolLabelKey('whatever')).toBe('chat.tool.other')
  })
})

describe('drawer width and share link', () => {
  it('clamps the width between the minimum and 70 % of the window', () => {
    expect(clampChatWidth(100, 1400)).toBe(CHAT_WIDTH_MIN)
    expect(clampChatWidth(500, 1400)).toBe(500)
    expect(clampChatWidth(5000, 1400)).toBe(979)
    expect(clampChatWidth(5000, 300)).toBe(CHAT_WIDTH_MIN)
  })

  it('builds the new-chat link and a masked, capped prefill', () => {
    expect(chatShareUrl('https://carsua.app')).toBe('https://carsua.app/?chat=1')
    expect(prefillFromParam(null)).toBe('')
    expect(prefillFromParam('x'.repeat(5000))).toHaveLength(1000)
    expect(prefillFromParam('check AA1234BB please')).not.toContain('AA1234BB')
  })
})

describe('reduceChat model events', () => {
  const local = { type: 'model', kind: 'local', name: 'Gemma 4 E2B' } as const
  const cloud = { type: 'model', kind: 'cloud', name: 'gemini-x' } as const
  const last = (actions: ChatAction[]) => run(actions, asked()).turns[1]

  it('names the model, then keeps the first one when a colleague joins', () => {
    expect(last([local])).toMatchObject({ model: { kind: 'local' }, asked: undefined })
    expect(last([local, { ...cloud, fallback: 'slow' }])).toMatchObject({
      model: { kind: 'cloud', fallback: 'slow' },
      asked: { kind: 'local' }
    })
  })

  it('has no first model on a direct handover', () => {
    expect(last([{ ...cloud, fallback: 'live_data' }])?.asked).toBeUndefined()
  })

  it('drops the chip and the colleague on a fixed reply', () => {
    const turn = last([local, { ...cloud, fallback: 'slow' }, { type: 'fixed_reply' }, { type: 'token', text: 'x' }])
    expect([turn?.model, turn?.asked, turn?.text]).toEqual([undefined, undefined, 'x'])
  })

  it('picks the next persona as the helper', () => {
    for (const seed of ['', 'a', 'b', 'c', 'd'])
      expect(chatHelperIndex(seed)).toBe((chatPersonaIndex(seed) + 1) % CHAT_PERSONAS.length)
  })
})

describe('dictatedMessage', () => {
  it('adds the speech to the draft and a heard plate in brackets', () => {
    expect(dictatedMessage('', { text: ' is it stolen? ' })).toBe('is it stolen?')
    expect(dictatedMessage('Hello. ', { text: 'номер а а 1234 в в викрадений?', query: 'АА1234ВВ' })).toBe(
      'Hello. номер а а 1234 в в викрадений? (АА1234ВВ)'
    )
  })

  it('does not repeat a plate the text already holds', () => {
    expect(dictatedMessage('', { text: 'is AA 1234 BB stolen?', query: 'АА1234ВВ' })).toBe('is AA 1234 BB stolen?')
  })
})
