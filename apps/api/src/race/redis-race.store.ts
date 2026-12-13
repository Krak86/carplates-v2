import type { Redis } from 'ioredis'
import { z } from 'zod'
import { RACE_STATUSES, raceCarSchema, raceNameSchema } from '@carplates/shared'

import type { RaceStore } from './race.store.js'
import type { ChallengeRecord, PlayerRecord, RoomRecord } from './race.types.js'

const playerSchema = z.object({
  id: z.string(),
  name: raceNameSchema,
  avatar: z.number().int(),
  car: raceCarSchema.nullable(),
  status: z.enum(RACE_STATUSES),
  roomId: z.string().nullable(),
  token: z.string(),
  joinedAt: z.number(),
  lastActiveAt: z.number(),
  idleWarnedAt: z.number().nullable(),
  lastRerollAt: z.number(),
  offlineSince: z.number().nullable()
})
const challengeSchema = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  createdAt: z.number(),
  expiresAt: z.number()
})
const trackSchema = z.object({
  z: z.number(),
  x: z.number(),
  speed: z.number(),
  at: z.number().nullable(),
  lastHitAt: z.number(),
  strikes: z.number(),
  hitIds: z.array(z.number())
})
const roomSchema = z.object({
  id: z.string(),
  seed: z.number(),
  startAt: z.number(),
  createdAt: z.number(),
  players: z.tuple([z.string(), z.string()]),
  cars: z.record(z.string(), trackSchema),
  lastSeenAt: z.record(z.string(), z.number())
})

/** A token index entry outlives a crash at most this long (it is renewed by every `putPlayer`). */
const TOKEN_TTL_MS = 60 * 60_000

export type RedisRaceStoreOptions = {
  /** Key prefix; keys are `race:*` (the integration test uses its own, so it never touches live keys). */
  prefix?: string
  /** A room key expires this long after it was last written, so a crashed race cleans itself up. */
  roomTtlMs: number
}

/**
 * The production `RaceStore`: the lobby is one hash (`race:lobby`), each room its own key with a TTL (`race:room:<id>`, listed
 * by the set `race:rooms`), so a race survives a blue/green switch. Every record is plain JSON, parsed with Zod on the way
 * out; a corrupt entry reads as missing.
 */
export class RedisRaceStore implements RaceStore {
  private readonly p: string
  private readonly roomTtlMs: number

  constructor(
    private readonly redis: Redis,
    options: RedisRaceStoreOptions
  ) {
    this.p = options.prefix ?? 'race'
    this.roomTtlMs = options.roomTtlMs
  }

  private parse<T>(schema: z.ZodType<T>, raw: string | null): T | null {
    if (raw === null) return null
    try {
      const parsed = schema.safeParse(JSON.parse(raw))
      return parsed.success ? parsed.data : null
    } catch {
      return null
    }
  }

  private parseAll<T>(schema: z.ZodType<T>, raws: (string | null)[]): T[] {
    return raws.flatMap(raw => {
      const value = this.parse(schema, raw)
      return value ? [value] : []
    })
  }

  // ── Players ──
  async getPlayer(id: string): Promise<PlayerRecord | null> {
    return this.parse(playerSchema, await this.redis.hget(`${this.p}:lobby`, id))
  }
  async findPlayerByToken(token: string): Promise<PlayerRecord | null> {
    const id = await this.redis.get(`${this.p}:token:${token}`)
    return id ? this.getPlayer(id) : null
  }
  async putPlayer(player: PlayerRecord): Promise<void> {
    await this.redis
      .multi()
      .hset(`${this.p}:lobby`, player.id, JSON.stringify(player))
      .set(`${this.p}:token:${player.token}`, player.id, 'PX', TOKEN_TTL_MS)
      .exec()
  }
  async deletePlayer(id: string): Promise<void> {
    const record = await this.getPlayer(id)
    const tx = this.redis.multi().hdel(`${this.p}:lobby`, id)
    if (record) tx.del(`${this.p}:token:${record.token}`)
    await tx.exec()
  }
  async listPlayers(): Promise<PlayerRecord[]> {
    return this.parseAll(playerSchema, await this.redis.hvals(`${this.p}:lobby`))
  }

  // ── Rooms ──
  async getRoom(id: string): Promise<RoomRecord | null> {
    return this.parse(roomSchema, await this.redis.get(`${this.p}:room:${id}`))
  }
  async putRoom(room: RoomRecord): Promise<void> {
    await this.redis
      .multi()
      .set(`${this.p}:room:${room.id}`, JSON.stringify(room), 'PX', this.roomTtlMs)
      .sadd(`${this.p}:rooms`, room.id)
      .exec()
  }
  async deleteRoom(id: string): Promise<void> {
    await this.redis.multi().del(`${this.p}:room:${id}`).srem(`${this.p}:rooms`, id).exec()
  }
  async listRooms(): Promise<RoomRecord[]> {
    const ids = await this.redis.smembers(`${this.p}:rooms`)
    if (!ids.length) return []
    const raws = await this.redis.mget(ids.map(id => `${this.p}:room:${id}`))
    const gone = ids.filter((_, i) => raws[i] === null)
    // A room key that expired is still in the index: forget it.
    if (gone.length) await this.redis.srem(`${this.p}:rooms`, ...gone)
    return this.parseAll(roomSchema, raws)
  }

  // ── Challenges (a hash: they live seconds, the sweep ends them) ──
  async getChallenge(id: string): Promise<ChallengeRecord | null> {
    return this.parse(challengeSchema, await this.redis.hget(`${this.p}:challenges`, id))
  }
  async putChallenge(challenge: ChallengeRecord): Promise<void> {
    await this.redis.hset(`${this.p}:challenges`, challenge.id, JSON.stringify(challenge))
  }
  async deleteChallenge(id: string): Promise<void> {
    await this.redis.hdel(`${this.p}:challenges`, id)
  }
  async listChallenges(): Promise<ChallengeRecord[]> {
    return this.parseAll(challengeSchema, await this.redis.hvals(`${this.p}:challenges`))
  }

  // ── Cooldowns: one key each, expiring by itself ──
  async getCooldown(key: string): Promise<number | null> {
    const raw = await this.redis.get(`${this.p}:cd:${key}`)
    const until = raw === null ? Number.NaN : Number(raw)
    return Number.isFinite(until) ? until : null
  }
  async setCooldown(key: string, until: number): Promise<void> {
    const ttl = Math.ceil(until - Date.now())
    if (ttl > 0) await this.redis.set(`${this.p}:cd:${key}`, String(until), 'PX', ttl)
  }
  /** Redis expires them. */
  async purgeCooldowns(): Promise<void> {}

  async tryLock(name: string, ttlMs: number): Promise<boolean> {
    return (await this.redis.set(`${this.p}:lock:${name}`, '1', 'PX', ttlMs, 'NX')) === 'OK'
  }
}
