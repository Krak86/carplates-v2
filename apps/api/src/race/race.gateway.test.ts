import { EventEmitter } from 'node:events'
import type { IncomingMessage } from 'node:http'
import { Logger } from '@nestjs/common'
import type { ThrottlerStorage } from '@nestjs/throttler'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RACE_MESSAGES_PER_SECOND_MAX, RACE_PING_SECONDS, type ServerMessage } from '@carplates/shared'

import { clientIp, RaceGateway, SWEEP_EVERY_MS, type RaceSocket } from './race.gateway.js'
import type { RaceBus, RaceBusEnvelope } from './race.bus.js'
import { LocalRaceBus } from './race.bus.js'
import { RaceMetricsService } from './race.metrics.js'
import { makeRace } from './race.test-utils.js'
import type { RaceOptions } from './race.types.js'

class FakeSocket extends EventEmitter {
  readyState = 1
  bufferedAmount = 0
  sent: ServerMessage[] = []
  closed: { code?: number; reason?: string } | null = null
  terminated = false
  pings = 0
  /** A browser answers a ping by itself; the heartbeat test turns this off. */
  autoPong = true

  send(data: string, cb?: () => void): void {
    this.sent.push(JSON.parse(data) as ServerMessage)
    cb?.()
  }
  close(code?: number, reason?: string): void {
    if (this.readyState === 3) return
    this.closed = { code, reason }
    this.readyState = 3
    this.emit('close')
  }
  terminate(): void {
    this.terminated = true
    this.readyState = 3
    this.emit('close')
  }
  ping(): void {
    this.pings++
    if (this.autoPong) this.emit('pong')
  }
  /** What the client sends. */
  say(msg: object | string): void {
    this.emit('message', Buffer.from(typeof msg === 'string' ? msg : JSON.stringify(msg)), false)
  }
  types(): string[] {
    return this.sent.map(m => m.t)
  }
  last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> | undefined {
    return this.sent.findLast(m => m.t === t) as Extract<ServerMessage, { t: T }> | undefined
  }
}

const car = { body: 'sedan', color: 'red' }
const request = (ip = '10.0.0.1', headers: Record<string, string> = {}): IncomingMessage =>
  ({ headers, socket: { remoteAddress: ip } }) as unknown as IncomingMessage

const allowed = { totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }

function setup(options: Partial<RaceOptions> = {}, bus: RaceBus = new LocalRaceBus()) {
  const race = makeRace()
  const metrics = new RaceMetricsService(race.lobby, race.rooms, race.limits)
  const increment = vi.fn(async () => allowed)
  const opts: RaceOptions = { connectThrottle: true, origin: null, trustProxy: false, ...options }
  const gateway = new RaceGateway(
    race.lobby,
    race.challenges,
    race.rooms,
    race.store,
    bus,
    race.limits,
    opts,
    { increment } as unknown as ThrottlerStorage,
    metrics
  )
  gateway.onModuleInit()
  const sockets: FakeSocket[] = []
  const connect = async (ip = '10.0.0.1', headers: Record<string, string> = {}): Promise<FakeSocket> => {
    const ws = new FakeSocket()
    sockets.push(ws)
    gateway.handleConnection(ws as unknown as RaceSocket, request(ip, headers))
    await flush()
    return ws
  }
  const join = async (ip?: string): Promise<FakeSocket> => {
    const ws = await connect(ip)
    ws.say({ t: 'hello', car })
    await flush()
    return ws
  }
  return { ...race, gateway, metrics, increment, connect, join, sockets }
}

/** Lets the per-socket promise chains and the in-memory store settle (fake timers are on). */
const flush = async (ms = 1): Promise<void> => void (await vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
  vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('RaceGateway frames', () => {
  it('answers hello with welcome + the lobby, and tells the others with a delta (not the joiner)', async () => {
    const t = setup()
    const a = await t.join()
    expect(a.types()).toEqual(['welcome', 'lobby'])
    const b = await t.join('10.0.0.2')
    expect(b.types()).toEqual(['welcome', 'lobby'])
    expect(a.last('delta')?.upsert).toHaveLength(1)
    expect(b.types()).not.toContain('delta')
    expect(b.last('lobby')?.players).toHaveLength(2)
  })

  it('answers a bad frame with bad-message and any action before hello with not-joined', async () => {
    const t = setup()
    const ws = await t.connect()
    ws.say('nope')
    ws.say({ t: 'reroll' })
    ws.emit('message', Buffer.from('{}'), true)
    await flush()
    expect(ws.sent).toEqual([
      { t: 'error', code: 'bad-message' },
      { t: 'error', code: 'not-joined' },
      { t: 'error', code: 'bad-message' }
    ])
  })

  it('does not accept a second hello on the same socket', async () => {
    const t = setup()
    const ws = await t.join()
    ws.say({ t: 'hello', car })
    await flush()
    expect(ws.last('error')?.code).toBe('bad-message')
    expect(await t.lobby.count()).toBe(1)
  })

  it('maps a service refusal to an error frame', async () => {
    const t = setup()
    const ws = await t.join()
    ws.say({ t: 'challenge', to: ws.last('welcome')!.you.id })
    await flush()
    expect(ws.last('error')).toEqual({ t: 'error', code: 'self' })
  })

  it('touches the player on every message except ping', async () => {
    const t = setup()
    const ws = await t.join()
    const id = ws.last('welcome')!.you.id
    const joinedAt = (await t.lobby.get(id))!.lastActiveAt
    await flush(5000)
    ws.say({ t: 'ping' })
    await flush()
    expect(ws.last('pong')).toBeDefined()
    expect((await t.lobby.get(id))!.lastActiveAt).toBe(joinedAt)
    ws.say({ t: 'here' })
    await flush()
    expect((await t.lobby.get(id))!.lastActiveAt).toBeGreaterThan(joinedAt)
  })

  it('closes a socket that sends more than the allowed messages per second, and removes the player', async () => {
    const t = setup()
    const a = await t.join()
    const b = await t.join('10.0.0.2')
    const id = a.last('welcome')!.you.id
    for (let i = 0; i <= RACE_MESSAGES_PER_SECOND_MAX; i++) a.say({ t: 'ping' })
    await flush()
    expect(a.last('kick')).toEqual({ t: 'kick', reason: 'abuse' })
    expect(a.closed?.code).toBe(1008)
    expect(await t.lobby.get(id)).toBeNull()
    expect(b.last('delta')?.remove).toEqual([id])
  })

  it('allows exactly the limit within a second, and counts again the next second', async () => {
    const t = setup()
    const a = await t.join()
    for (let i = 0; i < RACE_MESSAGES_PER_SECOND_MAX - 1; i++) a.say({ t: 'ping' }) // the hello was the first
    await flush(1100)
    for (let i = 0; i < RACE_MESSAGES_PER_SECOND_MAX; i++) a.say({ t: 'ping' })
    await flush()
    expect(a.closed).toBeNull()
  })

  it('answers lobby-full and closes with try-again-later', async () => {
    const t = setup()
    t.limits.lobbyMax = 1
    await t.join()
    const b = await t.connect('10.0.0.2')
    b.say({ t: 'hello', car })
    await flush()
    expect(b.last('error')?.code).toBe('lobby-full')
    expect(b.closed?.code).toBe(1013)
  })

  it('closes a socket that never says hello', async () => {
    const t = setup()
    const ws = await t.connect()
    await flush(12_000)
    expect(ws.closed?.reason).toBe('no-hello')
  })
})

describe('RaceGateway connection limits', () => {
  it('refuses the 4th connection of one IP with ip-limit', async () => {
    const t = setup()
    for (let i = 0; i < 3; i++) await t.connect('1.2.3.4')
    const fourth = await t.connect('1.2.3.4')
    expect(fourth.sent).toEqual([{ t: 'error', code: 'ip-limit' }])
    expect(fourth.closed?.code).toBe(1008)
    expect((await t.connect('1.2.3.5')).closed).toBeNull()
  })

  it('frees a slot when a socket closes', async () => {
    const t = setup()
    const first = await t.connect('1.2.3.4')
    await t.connect('1.2.3.4')
    await t.connect('1.2.3.4')
    first.close()
    expect((await t.connect('1.2.3.4')).closed).toBeNull()
  })

  it('refuses a connection the throttler blocks (10 new connections a minute per IP)', async () => {
    const t = setup()
    t.increment.mockResolvedValueOnce({ ...allowed, totalHits: 11, isBlocked: true })
    const ws = await t.connect('1.2.3.4')
    expect(t.increment).toHaveBeenCalledWith('race-connect:1.2.3.4', 60_000, 10, 0, 'race-connect')
    expect(ws.last('error')?.code).toBe('rate-limited')
    expect(ws.closed?.code).toBe(1008)
  })

  it('skips the throttle when it is off, and lets the connection through when the store fails', async () => {
    const off = setup({ connectThrottle: false })
    expect((await off.connect()).closed).toBeNull()
    expect(off.increment).not.toHaveBeenCalled()
    const broken = setup()
    broken.increment.mockRejectedValueOnce(new Error('redis down'))
    expect((await broken.connect()).closed).toBeNull()
  })

  it('rejects a browser origin other than the site', async () => {
    const t = setup({ origin: 'https://carsua.app' })
    expect((await t.connect('1.1.1.1', { origin: 'https://evil.example' })).closed?.code).toBe(1008)
    expect((await t.connect('1.1.1.2', { origin: 'https://carsua.app' })).closed).toBeNull()
    expect((await t.connect('1.1.1.3')).closed).toBeNull() // not a browser
  })

  it('reads the client IP from X-Forwarded-For only behind a proxy', () => {
    const req = request('10.0.0.9', { 'x-forwarded-for': '203.0.113.7, 10.0.0.9' })
    expect(clientIp(req, true)).toBe('203.0.113.7')
    expect(clientIp(req, false)).toBe('10.0.0.9')
    expect(clientIp(request('10.0.0.9'), true)).toBe('10.0.0.9')
  })
})

describe('RaceGateway lifecycle', () => {
  it('keeps a dropped player for the resume window and lets the token take the name back', async () => {
    const t = setup()
    const a = await t.join()
    const { you, token } = a.last('welcome')!
    a.close()
    await flush()
    expect((await t.lobby.get(you.id))!.offlineSince).not.toBeNull()
    const again = await t.connect()
    again.say({ t: 'hello', car: null, resume: token })
    await flush()
    expect(again.last('welcome')!.you).toEqual(you)
    expect((await t.lobby.get(you.id))!.offlineSince).toBeNull()
    await flush(10_000)
    expect(await t.lobby.get(you.id)).not.toBeNull() // the sweep keeps a player who came back
  })

  it('replaces an old socket of the same player and does not mark the player offline when it closes', async () => {
    const t = setup()
    const a = await t.join()
    const { you, token } = a.last('welcome')!
    const b = await t.connect('10.0.0.2')
    b.say({ t: 'hello', car: null, resume: token })
    await flush()
    expect(a.last('kick')).toEqual({ t: 'kick', reason: 'replaced' })
    expect(a.closed?.code).toBe(1000)
    expect((await t.lobby.get(you.id))!.offlineSince).toBeNull()
  })

  it('refuses a bad resume token', async () => {
    const t = setup()
    const ws = await t.connect()
    ws.say({ t: 'hello', car: null, resume: 'not-a-real-token' })
    await flush()
    expect(ws.last('error')?.code).toBe('resume-failed')
    expect(ws.closed).toBeNull()
  })

  it('runs the sweep: "Still here?", then the kick closes the socket and tells the others', async () => {
    const t = setup()
    const a = await t.join()
    const b = await t.join('10.0.0.2')
    const id = a.last('welcome')!.you.id
    // b stays active
    await flush(t.limits.idleMs - 5000)
    b.say({ t: 'here' })
    await flush(SWEEP_EVERY_MS * 4)
    expect(a.last('idle')).toBeDefined()
    await flush(t.limits.idleGraceMs + SWEEP_EVERY_MS)
    expect(a.last('kick')).toEqual({ t: 'kick', reason: 'idle' })
    expect(a.closed).not.toBeNull()
    expect(await t.lobby.get(id)).toBeNull()
    expect(b.last('delta')?.remove).toEqual([id])
  })

  it('ends a race when a player stays offline past the resume window: the other wins by disconnect', async () => {
    const t = setup()
    const a = await t.join()
    const b = await t.join('10.0.0.2')
    const [idA, idB] = [a.last('welcome')!.you.id, b.last('welcome')!.you.id]
    a.say({ t: 'challenge', to: idB })
    await flush()
    const challenge = b.last('challenge')!
    b.say({ t: 'accept', id: challenge.id })
    await flush()
    expect(a.last('start')?.opponent.id).toBe(idB)
    expect(a.last('start')?.seed).toBe(b.last('start')?.seed)
    a.close()
    await flush(t.limits.raceResumeMs + SWEEP_EVERY_MS * 2)
    expect(b.last('result')).toMatchObject({ winner: idB, reason: 'disconnect' })
    expect(await t.lobby.get(idA)).toBeNull()
    expect((await t.lobby.get(idB))!.status).toBe('free')
  })

  it('resends start to a player who resumes during a race', async () => {
    const t = setup()
    const a = await t.join()
    const b = await t.join('10.0.0.2')
    const idB = b.last('welcome')!.you.id
    const { token } = a.last('welcome')!
    a.say({ t: 'challenge', to: idB })
    await flush()
    b.say({ t: 'accept', id: b.last('challenge')!.id })
    await flush()
    const first = a.last('start')!
    a.close()
    await flush(1000)
    const again = await t.connect()
    again.say({ t: 'hello', car: null, resume: token })
    await flush()
    const { now: sentAt, ...same } = first
    const { now: resentAt, ...again1 } = again.last('start')!
    expect(again1).toEqual(same)
    expect(resentAt!).toBeGreaterThan(sentAt!) // a fresh server time, for the client's clock offset
    expect(b.last('result')).toBeUndefined() // the race goes on
  })

  it('does not send start to a player who resumes outside a race', async () => {
    const t = setup()
    const a = await t.join()
    const { token } = a.last('welcome')!
    a.close()
    await flush()
    const again = await t.connect()
    again.say({ t: 'hello', car: null, resume: token })
    await flush()
    expect(again.last('start')).toBeUndefined()
  })

  it('ends a challenge when the challenger is removed', async () => {
    const t = setup()
    const a = await t.join()
    const b = await t.join('10.0.0.2')
    a.say({ t: 'challenge', to: b.last('welcome')!.you.id })
    await flush()
    const open = b.last('challenge')!
    a.close()
    await flush(t.limits.resumeMs + SWEEP_EVERY_MS * 2)
    expect(b.sent.some(m => m.t === 'challenge-end' && m.id === open.id)).toBe(true)
    expect(await t.store.listChallenges()).toEqual([])
  })

  it('relays race state to the opponent and rejects it from a player who is not racing', async () => {
    const t = setup()
    const a = await t.join()
    const b = await t.join('10.0.0.2')
    a.say({ t: 'state', z: 0, x: 0, speed: 0 })
    await flush()
    expect(a.last('error')?.code).toBe('not-in-room')
    a.say({ t: 'challenge', to: b.last('welcome')!.you.id })
    await flush()
    b.say({ t: 'accept', id: b.last('challenge')!.id })
    await flush()
    await flush(t.limits.startDelayMs)
    a.say({ t: 'state', z: 100, x: 0.2, speed: 3000 })
    await flush()
    expect(b.last('opp-state')).toMatchObject({ z: 100, x: 0.2, speed: 3000 })
  })

  it('pings every 25 s and terminates a socket that never answered', async () => {
    const t = setup()
    const ws = await t.join()
    ws.autoPong = false
    await flush(RACE_PING_SECONDS * 1000)
    expect(ws.pings).toBe(1)
    ws.emit('pong')
    await flush(RACE_PING_SECONDS * 1000)
    expect(ws.pings).toBe(2)
    expect(ws.terminated).toBe(false)
    await flush(RACE_PING_SECONDS * 1000) // no pong for the second ping
    expect(ws.terminated).toBe(true)
  })

  it('drops a socket that does not read (a huge send buffer)', async () => {
    const t = setup()
    const a = await t.join()
    const b = await t.join('10.0.0.2')
    a.bufferedAmount = 10_000_000
    b.say({ t: 'reroll' })
    await flush()
    expect(a.terminated).toBe(true)
  })

  it('closes every socket with "going away" on shutdown', async () => {
    const t = setup()
    const ws = await t.join()
    await t.gateway.onModuleDestroy()
    expect(ws.closed?.code).toBe(1001)
  })

  it('closes the socket when a service throws (the client reconnects and resumes)', async () => {
    const t = setup()
    const ws = await t.join()
    vi.spyOn(t.store, 'getPlayer').mockRejectedValue(new Error('redis down'))
    ws.say({ t: 'here' })
    await flush()
    expect(ws.closed?.code).toBe(1011)
  })
})

describe('RaceGateway bus', () => {
  const fakeBus = () => {
    const published: RaceBusEnvelope[] = []
    let handler: ((e: RaceBusEnvelope) => void) | null = null
    const bus: RaceBus = {
      publish: async e => void published.push(e),
      subscribe: async h => void (handler = h),
      close: async () => undefined
    }
    return { bus, published, receive: (e: RaceBusEnvelope) => handler?.(e) }
  }

  it('publishes what may be for another instance, but not a message to a local player', async () => {
    const f = fakeBus()
    const t = setup({}, f.bus)
    const a = await t.join()
    await t.join('10.0.0.2')
    const published = f.published.flatMap(e => e.out.map(o => o.to))
    expect(published).toEqual(['all', 'all']) // the join deltas; the welcomes were for local sockets
    a.say({ t: 'reroll' })
    await flush()
    expect(f.published.length).toBe(3)
  })

  it('delivers a message from another instance and closes the sockets it names', async () => {
    const f = fakeBus()
    const t = setup({}, f.bus)
    const a = await t.join()
    const id = a.last('welcome')!.you.id
    f.receive({ out: [{ to: id, msg: { t: 'pong' } }], closed: [] })
    expect(a.last('pong')).toBeDefined()
    f.receive({ out: [], closed: [id] })
    expect(a.closed?.reason).toBe('removed')
  })

  it('does not sweep when another instance holds the lock', async () => {
    const t = setup()
    const a = await t.join()
    vi.spyOn(t.store, 'tryLock').mockResolvedValue(false)
    await flush(t.limits.idleMs + SWEEP_EVERY_MS * 2)
    expect(a.last('idle')).toBeUndefined()
  })
})
