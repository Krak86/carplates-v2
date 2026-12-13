import { randomBytes } from 'node:crypto'
import { Redis } from 'ioredis'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_RACE_LIMITS } from '@carplates/shared'

import { ChallengeService } from './challenge.service.js'
import { LobbyService } from './lobby.service.js'
import type { RaceBusEnvelope } from './race.bus.js'
import { seededRng } from './race.test-utils.js'
import type { ChallengeRecord, PlayerRecord, RoomRecord } from './race.types.js'
import { RedisRaceBus } from './redis-race.bus.js'
import { RedisRaceStore } from './redis-race.store.js'
import { RoomService } from './room.service.js'

/**
 * `RedisRaceStore` + `RedisRaceBus` against a real Redis (`docker compose up -d redis`; `TEST_REDIS_URL` to point elsewhere).
 * Keys live under their own `race:test:<random>` prefix, so the live `race:*` keys of a dev api are never touched; locally the
 * file is skipped when Redis is not running, in CI (`CI` is set) that is an error.
 */
const url = process.env.TEST_REDIS_URL ?? 'redis://localhost:6379'
const probe = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 0, retryStrategy: () => null })
probe.on('error', () => undefined)
const reachable = await probe
  .connect()
  .then(() => true)
  .catch(() => false)
probe.disconnect()
if (!reachable && process.env.CI) throw new Error(`Redis is not reachable at ${url}`)

const prefix = `race:test:${randomBytes(4).toString('hex')}`

const player = (id: string, token = `token-${id}-xxxxxxxx`): PlayerRecord => ({
  id,
  name: { id: 3, n: 1 },
  avatar: 5,
  car: { body: 'sedan', color: 'red' },
  status: 'free',
  roomId: null,
  token,
  joinedAt: 1,
  lastActiveAt: 2,
  idleWarnedAt: null,
  lastRerollAt: 0,
  offlineSince: null
})
const room = (id: string): RoomRecord => ({
  id,
  seed: 42,
  startAt: 10,
  createdAt: 1,
  players: ['a', 'b'],
  cars: {
    a: { z: 0, x: 0, speed: 0, at: null, lastHitAt: 0, strikes: 0, hitIds: [] },
    b: { z: 0, x: 0, speed: 0, at: null, lastHitAt: 0, strikes: 0, hitIds: [] }
  },
  lastSeenAt: { a: 1, b: 1 }
})
const challenge = (id: string): ChallengeRecord => ({ id, from: 'a', to: 'b', createdAt: 1, expiresAt: 99 })

describe.skipIf(!reachable)('RedisRaceStore', () => {
  const redis = new Redis(url)
  const store = new RedisRaceStore(redis, { prefix, roomTtlMs: 60_000 })

  const wipe = async (): Promise<void> => {
    const keys = await redis.keys(`${prefix}:*`)
    if (keys.length) await redis.del(...keys)
  }
  beforeEach(wipe)
  afterAll(async () => {
    await wipe()
    await redis.quit()
  })

  it('stores players, finds them by token, and forgets the token on delete', async () => {
    await store.putPlayer(player('a', 'secret-token-a'))
    await store.putPlayer(player('b'))
    expect(await store.getPlayer('a')).toEqual(player('a', 'secret-token-a'))
    expect((await store.findPlayerByToken('secret-token-a'))?.id).toBe('a')
    expect((await store.listPlayers()).map(p => p.id).sort()).toEqual(['a', 'b'])
    await store.deletePlayer('a')
    expect(await store.getPlayer('a')).toBeNull()
    expect(await store.findPlayerByToken('secret-token-a')).toBeNull()
    expect((await store.listPlayers()).map(p => p.id)).toEqual(['b'])
  })

  it('stores rooms with a TTL and drops an expired one from the list', async () => {
    const short = new RedisRaceStore(redis, { prefix, roomTtlMs: 150 })
    await store.putRoom(room('long'))
    await short.putRoom(room('short'))
    expect((await store.listRooms()).map(r => r.id).sort()).toEqual(['long', 'short'])
    expect(await redis.pttl(`${prefix}:room:long`)).toBeGreaterThan(50_000)
    await new Promise(r => setTimeout(r, 300))
    expect(await store.getRoom('short')).toBeNull()
    expect((await store.listRooms()).map(r => r.id)).toEqual(['long'])
    expect(await redis.smembers(`${prefix}:rooms`)).toEqual(['long'])
    await store.deleteRoom('long')
    expect(await store.listRooms()).toEqual([])
  })

  it('stores challenges and cooldowns (a cooldown expires by itself)', async () => {
    await store.putChallenge(challenge('c1'))
    expect(await store.getChallenge('c1')).toEqual(challenge('c1'))
    expect(await store.listChallenges()).toHaveLength(1)
    await store.deleteChallenge('c1')
    expect(await store.getChallenge('c1')).toBeNull()

    const until = Date.now() + 150
    await store.setCooldown('a:b', until)
    expect(await store.getCooldown('a:b')).toBe(until)
    await store.setCooldown('a:c', Date.now() - 1) // already over: nothing stored
    expect(await store.getCooldown('a:c')).toBeNull()
    await new Promise(r => setTimeout(r, 300))
    expect(await store.getCooldown('a:b')).toBeNull()
  })

  it('reads a corrupt entry as missing', async () => {
    await redis.hset(`${prefix}:lobby`, 'bad', '{not json')
    await redis.hset(`${prefix}:lobby`, 'odd', JSON.stringify({ id: 'odd' }))
    await store.putPlayer(player('ok'))
    expect(await store.getPlayer('bad')).toBeNull()
    expect((await store.listPlayers()).map(p => p.id)).toEqual(['ok'])
  })

  it('hands the sweep lock to one caller at a time', async () => {
    expect(await store.tryLock('sweep', 200)).toBe(true)
    expect(await store.tryLock('sweep', 200)).toBe(false)
    await new Promise(r => setTimeout(r, 300))
    expect(await store.tryLock('sweep', 200)).toBe(true)
  })

  it('runs the lobby, challenge and room services on it: join, challenge, accept, finish', async () => {
    const limits = { ...DEFAULT_RACE_LIMITS, startDelayMs: 0 }
    const rng = seededRng()
    const lobby = new LobbyService(store, limits, rng)
    const rooms = new RoomService(store, limits, lobby, rng)
    const challenges = new ChallengeService(store, limits, lobby, rooms)
    const [a, b] = [await lobby.join(null), await lobby.join(null)]
    if (!a.ok || !b.ok) throw new Error('join')
    expect(a.player.name).not.toEqual(b.player.name)
    const created = await challenges.create(a.player.id, b.player.id)
    expect(created.ok).toBe(true)
    const [open] = await store.listChallenges()
    const accepted = await challenges.accept(open!.id, b.player.id)
    expect(accepted.ok).toBe(true)
    expect(await rooms.count()).toBe(1)
    expect((await lobby.get(a.player.id))?.status).toBe('racing')
    const resumed = await lobby.resume(a.token)
    expect(resumed.ok && resumed.player.id).toBe(a.player.id)
    // Both players left: the lobby sweep removes nobody who is online, and a forfeit frees the room.
    const forfeited = await rooms.forfeit(a.player.id)
    expect(forfeited.out.some(o => o.msg.t === 'result')).toBe(true)
    expect(await rooms.count()).toBe(0)
    expect((await lobby.get(a.player.id))?.status).toBe('free')
  })
})

describe.skipIf(!reachable)('RedisRaceBus', () => {
  it('passes an envelope to the other instance and not back to the sender', async () => {
    const redis = new Redis(url)
    const a = new RedisRaceBus(redis, prefix)
    const b = new RedisRaceBus(redis, prefix)
    const gotA: RaceBusEnvelope[] = []
    const gotB: RaceBusEnvelope[] = []
    await a.subscribe(e => gotA.push(e))
    await b.subscribe(e => gotB.push(e))
    const envelope: RaceBusEnvelope = { out: [{ to: 'p1', msg: { t: 'pong' } }], closed: ['p2'] }
    await a.publish(envelope)
    for (let i = 0; i < 50 && !gotB.length; i++) await new Promise(r => setTimeout(r, 20))
    expect(gotB).toEqual([envelope])
    expect(gotA).toEqual([])
    await a.publish({ out: [], closed: [] }) // nothing to say: nothing published
    await a.close()
    await b.close()
    await redis.quit()
  })
})
