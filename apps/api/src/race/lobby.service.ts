import { randomBytes } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import {
  AVATAR_COUNT,
  RACER_NAME_COUNT,
  type RaceCar,
  type RaceName,
  type RacePlayer,
  type RaceStatus
} from '@carplates/shared'
import {
  RACE_LIMITS,
  RACE_RNG,
  RACE_STORE,
  publicPlayer,
  type Failure,
  type Outbound,
  type PlayerRecord,
  type RaceLimitsValue,
  type RaceRng
} from './race.types.js'
import type { RaceStore } from './race.store.js'

export type JoinResult = { ok: true; player: RacePlayer; token: string; out: Outbound[] } | Failure
export type ResumeResult = { ok: true; player: RacePlayer; token: string; out: Outbound[] } | Failure
export type LobbySweep = {
  out: Outbound[]
  /** Players removed now: close their sockets, drop their challenges and rooms. */ removed: string[]
}

/**
 * The online lobby: who is connected, their name (an id + a number so it is unique) and avatar (the least used), the idle
 * kick and the resume window. Pure logic over a `RaceStore`; the gateway (step 2b) only moves messages and calls `sweep`.
 */
@Injectable()
export class LobbyService {
  constructor(
    @Inject(RACE_STORE) private readonly store: RaceStore,
    @Inject(RACE_LIMITS) private readonly limits: RaceLimitsValue,
    @Inject(RACE_RNG) private readonly rng: RaceRng
  ) {}

  private pick<T>(items: readonly T[]): T {
    return items[Math.min(items.length - 1, Math.floor(this.rng() * items.length))] as T
  }

  /** A free name: a random id nobody uses; when all are used (or `wanted` is), the smallest free number is appended ("… 2", "… 3"). */
  async assignName(excludeId?: string, wanted?: number): Promise<RaceName> {
    const taken = new Map<number, Set<number>>()
    for (const p of await this.store.listPlayers()) {
      if (p.id === excludeId) continue
      const numbers = taken.get(p.name.id) ?? new Set<number>()
      numbers.add(p.name.n)
      taken.set(p.name.id, numbers)
    }
    let id = wanted
    if (id === undefined) {
      const free: number[] = []
      for (let i = 0; i < RACER_NAME_COUNT; i++) if (!taken.has(i)) free.push(i)
      id = free.length ? this.pick(free) : Math.floor(this.rng() * RACER_NAME_COUNT)
    }
    const used = taken.get(id)
    let n = 1
    while (used?.has(n)) n++
    return { id, n }
  }

  /** The least-used avatar (ties at random); `avoid` is skipped when another one is equally unused. */
  async assignAvatar(excludeId?: string, avoid?: number): Promise<number> {
    const counts = new Array<number>(AVATAR_COUNT).fill(0)
    for (const p of await this.store.listPlayers())
      if (p.id !== excludeId) counts[p.avatar] = (counts[p.avatar] ?? 0) + 1
    const min = Math.min(...counts)
    let candidates = counts.flatMap((count, avatar) => (count === min ? [avatar] : []))
    if (avoid !== undefined && candidates.length > 1) candidates = candidates.filter(a => a !== avoid)
    return this.pick(candidates)
  }

  async count(): Promise<number> {
    return (await this.store.listPlayers()).length
  }

  async get(id: string): Promise<PlayerRecord | null> {
    return this.store.getPlayer(id)
  }

  async snapshot(): Promise<RacePlayer[]> {
    return (await this.store.listPlayers()).map(publicPlayer)
  }

  async join(car: RaceCar | null): Promise<JoinResult> {
    if ((await this.count()) >= this.limits.lobbyMax) return { ok: false, error: 'lobby-full' }
    const now = Date.now()
    const record: PlayerRecord = {
      id: randomBytes(6).toString('hex'),
      name: await this.assignName(),
      avatar: await this.assignAvatar(),
      car,
      status: 'free',
      roomId: null,
      token: randomBytes(18).toString('base64url'),
      joinedAt: now,
      lastActiveAt: now,
      idleWarnedAt: null,
      lastRerollAt: 0,
      offlineSince: null
    }
    await this.store.putPlayer(record)
    return { ok: true, player: publicPlayer(record), token: record.token, out: await this.greeting(record, true) }
  }

  /** `welcome` + the whole lobby for the new socket, and (for a new player) the delta for everybody else. */
  private async greeting(record: PlayerRecord, announce: boolean): Promise<Outbound[]> {
    const out: Outbound[] = [
      {
        to: record.id,
        msg: { t: 'welcome', you: publicPlayer(record), token: record.token, max: this.limits.lobbyMax }
      },
      { to: record.id, msg: { t: 'lobby', players: await this.snapshot(), max: this.limits.lobbyMax } }
    ]
    if (announce)
      out.push({ to: 'all', except: record.id, msg: { t: 'delta', upsert: [publicPlayer(record)], remove: [] } })
    return out
  }

  /** How long a dropped socket may come back: longer in a race, so a tunnel or a network switch does not cost the win. */
  private resumeWindow(record: PlayerRecord): number {
    return record.roomId ? this.limits.raceResumeMs : this.limits.resumeMs
  }

  /** A dropped socket comes back with its token within `resumeMs` and keeps its name, avatar and room. */
  async resume(token: string): Promise<ResumeResult> {
    const record = await this.store.findPlayerByToken(token)
    if (!record) return { ok: false, error: 'resume-failed' }
    if (record.offlineSince !== null && Date.now() - record.offlineSince > this.resumeWindow(record))
      return { ok: false, error: 'resume-failed' }
    record.offlineSince = null
    record.lastActiveAt = Date.now()
    record.idleWarnedAt = null
    await this.store.putPlayer(record)
    return { ok: true, player: publicPlayer(record), token: record.token, out: await this.greeting(record, false) }
  }

  /** The socket closed: keep the player for `resumeMs`, then `sweep` removes them. */
  async disconnect(id: string): Promise<void> {
    const record = await this.store.getPlayer(id)
    if (!record || record.offlineSince !== null) return
    record.offlineSince = Date.now()
    await this.store.putPlayer(record)
  }

  /** Remove now (kicked, or left for good): the others get the delta. */
  async remove(id: string): Promise<Outbound[]> {
    const record = await this.store.getPlayer(id)
    if (!record) return []
    await this.store.deletePlayer(id)
    return [{ to: 'all', msg: { t: 'delta', upsert: [], remove: [id] } }]
  }

  /** Any real action (not `ping`): resets the idle timer and cancels a pending "Still here?". */
  async touch(id: string): Promise<void> {
    const record = await this.store.getPlayer(id)
    if (!record) return
    record.lastActiveAt = Date.now()
    record.idleWarnedAt = null
    await this.store.putPlayer(record)
  }

  async setCar(id: string, car: RaceCar): Promise<Outbound[]> {
    const record = await this.store.getPlayer(id)
    if (!record) return []
    record.car = car
    await this.store.putPlayer(record)
    return [{ to: 'all', msg: { t: 'delta', upsert: [publicPlayer(record)], remove: [] } }]
  }

  /** 🎲: a new name and avatar together, at most once per `rerollMs`, only outside a race. */
  async reroll(id: string): Promise<{ ok: true; out: Outbound[] } | Failure> {
    const record = await this.store.getPlayer(id)
    if (!record) return { ok: false, error: 'not-joined' }
    const now = Date.now()
    if (now - record.lastRerollAt < this.limits.rerollMs || record.status === 'racing')
      return { ok: false, error: 'rate-limited' }
    record.name = await this.assignName(id)
    record.avatar = await this.assignAvatar(id, record.avatar)
    record.lastRerollAt = now
    record.lastActiveAt = now
    record.idleWarnedAt = null
    await this.store.putPlayer(record)
    return { ok: true, out: [{ to: 'all', msg: { t: 'delta', upsert: [publicPlayer(record)], remove: [] } }] }
  }

  /** Used by the challenge and room services; a delta only when something changed. */
  async setStatus(id: string, status: RaceStatus, roomId: string | null = null): Promise<Outbound[]> {
    const record = await this.store.getPlayer(id)
    if (!record || (record.status === status && record.roomId === roomId)) return []
    record.status = status
    record.roomId = roomId
    await this.store.putPlayer(record)
    return [{ to: 'all', msg: { t: 'delta', upsert: [publicPlayer(record)], remove: [] } }]
  }

  /** Run every few seconds: drops players whose resume window passed, warns idle ones, kicks those who did not answer. */
  async sweep(): Promise<LobbySweep> {
    const now = Date.now()
    const out: Outbound[] = []
    const removed: string[] = []
    for (const record of await this.store.listPlayers()) {
      if (record.offlineSince !== null) {
        if (now - record.offlineSince > this.resumeWindow(record)) removed.push(record.id)
        continue
      }
      if (record.status === 'racing') continue // a race has its own idle rule
      if (record.idleWarnedAt !== null) {
        if (now - record.idleWarnedAt >= this.limits.idleGraceMs) {
          out.push({ to: record.id, msg: { t: 'kick', reason: 'idle' } })
          removed.push(record.id)
        }
      } else if (now - record.lastActiveAt >= this.limits.idleMs) {
        record.idleWarnedAt = now
        await this.store.putPlayer(record)
        out.push({ to: record.id, msg: { t: 'idle', kickAt: now + this.limits.idleGraceMs } })
      }
    }
    for (const id of removed) {
      await this.store.deletePlayer(id)
    }
    if (removed.length) out.push({ to: 'all', msg: { t: 'delta', upsert: [], remove: removed } })
    return { out, removed }
  }
}
