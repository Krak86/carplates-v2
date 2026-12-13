import type { ChallengeRecord, PlayerRecord, RoomRecord } from './race.types.js'

/**
 * Where the lobby, challenges and rooms live. Async because the production store is Redis (step 2b: lobby hash, rooms with a TTL,
 * so a race survives a blue/green switch); the in-memory one below is for tests and local runs. Records are plain JSON.
 */
export interface RaceStore {
  getPlayer(id: string): Promise<PlayerRecord | null>
  findPlayerByToken(token: string): Promise<PlayerRecord | null>
  putPlayer(player: PlayerRecord): Promise<void>
  deletePlayer(id: string): Promise<void>
  listPlayers(): Promise<PlayerRecord[]>

  getRoom(id: string): Promise<RoomRecord | null>
  putRoom(room: RoomRecord): Promise<void>
  deleteRoom(id: string): Promise<void>
  listRooms(): Promise<RoomRecord[]>

  getChallenge(id: string): Promise<ChallengeRecord | null>
  putChallenge(challenge: ChallengeRecord): Promise<void>
  deleteChallenge(id: string): Promise<void>
  listChallenges(): Promise<ChallengeRecord[]>

  /** "Challenger may not challenge this player until": key = `from:to`. */
  getCooldown(key: string): Promise<number | null>
  setCooldown(key: string, until: number): Promise<void>
  purgeCooldowns(now: number): Promise<void>

  /** A short lock so only one api instance runs the periodic sweep (blue and green overlap during a deploy). */
  tryLock(name: string, ttlMs: number): Promise<boolean>
}

export class MemoryRaceStore implements RaceStore {
  private readonly players = new Map<string, PlayerRecord>()
  private readonly rooms = new Map<string, RoomRecord>()
  private readonly challenges = new Map<string, ChallengeRecord>()
  private readonly cooldowns = new Map<string, number>()

  // Copies in and out, like a real store: a service that mutates a record without `put` must not work by accident.
  private static copy<T>(value: T): T {
    return structuredClone(value)
  }

  async getPlayer(id: string): Promise<PlayerRecord | null> {
    const p = this.players.get(id)
    return p ? MemoryRaceStore.copy(p) : null
  }
  async findPlayerByToken(token: string): Promise<PlayerRecord | null> {
    for (const p of this.players.values()) if (p.token === token) return MemoryRaceStore.copy(p)
    return null
  }
  async putPlayer(player: PlayerRecord): Promise<void> {
    this.players.set(player.id, MemoryRaceStore.copy(player))
  }
  async deletePlayer(id: string): Promise<void> {
    this.players.delete(id)
  }
  async listPlayers(): Promise<PlayerRecord[]> {
    return [...this.players.values()].map(p => MemoryRaceStore.copy(p))
  }

  async getRoom(id: string): Promise<RoomRecord | null> {
    const r = this.rooms.get(id)
    return r ? MemoryRaceStore.copy(r) : null
  }
  async putRoom(room: RoomRecord): Promise<void> {
    this.rooms.set(room.id, MemoryRaceStore.copy(room))
  }
  async deleteRoom(id: string): Promise<void> {
    this.rooms.delete(id)
  }
  async listRooms(): Promise<RoomRecord[]> {
    return [...this.rooms.values()].map(r => MemoryRaceStore.copy(r))
  }

  async getChallenge(id: string): Promise<ChallengeRecord | null> {
    const c = this.challenges.get(id)
    return c ? MemoryRaceStore.copy(c) : null
  }
  async putChallenge(challenge: ChallengeRecord): Promise<void> {
    this.challenges.set(challenge.id, MemoryRaceStore.copy(challenge))
  }
  async deleteChallenge(id: string): Promise<void> {
    this.challenges.delete(id)
  }
  async listChallenges(): Promise<ChallengeRecord[]> {
    return [...this.challenges.values()].map(c => MemoryRaceStore.copy(c))
  }

  async getCooldown(key: string): Promise<number | null> {
    return this.cooldowns.get(key) ?? null
  }
  async setCooldown(key: string, until: number): Promise<void> {
    this.cooldowns.set(key, until)
  }
  async purgeCooldowns(now: number): Promise<void> {
    for (const [key, until] of this.cooldowns) if (until <= now) this.cooldowns.delete(key)
  }

  /** One process: nobody else to exclude. */
  async tryLock(): Promise<boolean> {
    return true
  }
}
