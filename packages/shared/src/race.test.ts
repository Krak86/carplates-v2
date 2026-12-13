import { describe, expect, it } from 'vitest'
import { AVATAR_COUNT, parseClientMessage, serverMessageSchema } from './race.js'
import { RACER_NAME_COUNT, racerDisplayName, racerNameText } from './race-names.js'

describe('parseClientMessage', () => {
  it('accepts valid messages', () => {
    expect(parseClientMessage('{"t":"ping"}')).toEqual({ t: 'ping' })
    expect(parseClientMessage('{"t":"state","z":1,"x":0.5,"speed":-100}')).toEqual({
      t: 'state',
      z: 1,
      x: 0.5,
      speed: -100
    })
    expect(parseClientMessage('{"t":"hit","id":3,"side":-1,"rear":false}')).toEqual({
      t: 'hit',
      id: 3,
      side: -1,
      rear: false
    })
    expect(parseClientMessage('{"t":"challenge","to":"abc"}')).toEqual({ t: 'challenge', to: 'abc' })
  })

  it('drops bad JSON, unknown types, wrong fields and non-finite numbers', () => {
    for (const raw of [
      '',
      'nope',
      '[]',
      '{"t":"fly"}',
      '{"t":"state","z":"1","x":0,"speed":0}',
      '{"t":"hit","id":1,"side":2,"rear":true}',
      '{"t":"state","z":1e999,"x":0,"speed":0}'
    ])
      expect(parseClientMessage(raw)).toBeNull()
  })

  it('drops a frame over 512 bytes, counting bytes and not characters', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'ping', pad: 'x'.repeat(480) }))).not.toBeNull()
    expect(parseClientMessage(JSON.stringify({ t: 'ping', pad: 'x'.repeat(520) }))).toBeNull()
    // 300 characters but 600 bytes
    expect(parseClientMessage(JSON.stringify({ t: 'ping', pad: 'я'.repeat(300) }))).toBeNull()
  })
})

describe('serverMessageSchema', () => {
  const player = { id: 'a1', name: { id: 3, n: 2 }, avatar: AVATAR_COUNT - 1, status: 'free', car: null }

  it('accepts the lobby, start and result messages', () => {
    for (const msg of [
      { t: 'lobby', players: [player], max: 200 },
      { t: 'delta', upsert: [player], remove: ['b2'] },
      { t: 'start', room: 'r1', seed: 4294967295, startAt: 1_800_000_000_000, slot: 1, opponent: player },
      { t: 'result', winner: null, timeMs: null, reason: 'cap' },
      { t: 'opp-state', z: 1, x: 0, speed: 2, at: 5 }
    ])
      expect(serverMessageSchema.safeParse(msg).success).toBe(true)
  })

  it('rejects an avatar outside the set', () => {
    expect(
      serverMessageSchema.safeParse({ t: 'delta', upsert: [{ ...player, avatar: AVATAR_COUNT }], remove: [] }).success
    ).toBe(false)
  })
})

describe('racer names', () => {
  it('has 200 distinct names per language, none empty, none with a long dash', () => {
    expect(RACER_NAME_COUNT).toBe(200)
    for (const lang of ['ua', 'ru', 'en'] as const) {
      const texts = Array.from({ length: RACER_NAME_COUNT }, (_, id) => racerNameText(id, lang))
      expect(new Set(texts).size).toBe(RACER_NAME_COUNT)
      expect(texts.every(t => t.length > 3 && !t.includes('—'))).toBe(true)
    }
  })

  it('agrees the adjective with the noun and adds the number', () => {
    expect(racerNameText(0, 'en')).toBe('Turbo Bison')
    expect(racerNameText(20 + 3, 'ua')).toBe('Нічна Рись')
    expect(racerNameText(20 + 2, 'ru')).toBe('Ночной Волк')
    expect(racerDisplayName({ id: 20 + 3, n: 3 }, 'en')).toBe('Night Lynx 3')
    expect(racerDisplayName({ id: 20 + 3, n: 1 }, 'en')).toBe('Night Lynx')
  })

  it('returns an empty text for an unknown id', () => {
    expect(racerNameText(200, 'en')).toBe('')
    expect(racerNameText(-1, 'en')).toBe('')
  })
})
