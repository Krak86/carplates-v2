import { DEFAULT_RACE_LIMITS, type RaceLimits } from '@carplates/shared'
import { ChallengeService } from './challenge.service.js'
import { LobbyService } from './lobby.service.js'
import { MemoryRaceStore } from './race.store.js'
import type { Outbound } from './race.types.js'
import { RoomService } from './room.service.js'

/** A repeatable pseudo-random sequence (mulberry32), so name and avatar picks are the same on every run. */
export function seededRng(seed = 1): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The three services on one in-memory store, built the way the Nest module will wire them. */
export function makeRace(limits: Partial<RaceLimits> = {}): {
  store: MemoryRaceStore
  limits: RaceLimits
  lobby: LobbyService
  rooms: RoomService
  challenges: ChallengeService
} {
  const store = new MemoryRaceStore()
  const merged = { ...DEFAULT_RACE_LIMITS, ...limits }
  const rng = seededRng()
  const lobby = new LobbyService(store, merged, rng)
  const rooms = new RoomService(store, merged, lobby, rng)
  const challenges = new ChallengeService(store, merged, lobby, rooms)
  return { store, limits: merged, lobby, rooms, challenges }
}

export async function joinPlayer(lobby: LobbyService): Promise<{ id: string; token: string }> {
  const joined = await lobby.join({ body: 'sedan', color: 'red' })
  if (!joined.ok) throw new Error(joined.error)
  return { id: joined.player.id, token: joined.token }
}

/** Messages of type `t` sent to `to` (or to everybody). */
export const sent = (out: Outbound[], t: string, to?: string): Outbound[] =>
  out.filter(o => o.msg.t === t && (to === undefined || o.to === to))
