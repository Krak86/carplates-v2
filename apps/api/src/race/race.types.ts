import type {
  RaceCar,
  RaceErrorCode,
  RaceLimits,
  RaceName,
  RacePlayer,
  RaceStatus,
  ServerMessage
} from '@carplates/shared'

/** Injection tokens (the api runs on esbuild, so every constructor dependency needs an explicit `@Inject`). */
export const RACE_STORE = Symbol('RACE_STORE')
export const RACE_LIMITS = Symbol('RACE_LIMITS')
/** `() => number` in [0, 1): `Math.random` in production, a fixed sequence in tests. */
export const RACE_RNG = Symbol('RACE_RNG')

export type RaceRng = () => number
export type RaceLimitsValue = RaceLimits

/** A message the gateway must deliver: to one player, or to everybody (`to: 'all'`, optionally except one). */
export type Outbound = { to: string | 'all'; except?: string; msg: ServerMessage }

export type Failure = { ok: false; error: RaceErrorCode }

export type PlayerRecord = {
  id: string
  name: RaceName
  avatar: number
  car: RaceCar | null
  status: RaceStatus
  roomId: string | null
  /** Secret for `hello.resume`. */
  token: string
  joinedAt: number
  /** Last real action (a `ping` is not one). */
  lastActiveAt: number
  /** Set when "Still here?" was sent; cleared by any action. */
  idleWarnedAt: number | null
  lastRerollAt: number
  /** Set while the socket is gone; the player may resume within `resumeMs`. */
  offlineSince: number | null
}

export type ChallengeRecord = { id: string; from: string; to: string; createdAt: number; expiresAt: number }

/** What the server knows about one car in a race. */
export type CarTrack = {
  z: number
  x: number
  speed: number
  /** Time of the last accepted state update; null before the first one. */
  at: number | null
  /** Time of the last accepted `hit`. */
  lastHitAt: number
  /** Implausible updates so far. */
  strikes: number
  /** Hit ids already counted (the newest few). */
  hitIds: number[]
}

export type RoomRecord = {
  id: string
  seed: number
  /** Green light, epoch ms. */
  startAt: number
  createdAt: number
  players: [string, string]
  cars: Record<string, CarTrack>
  /** Last time each player sent an accepted state update (or the room was created). */
  lastSeenAt: Record<string, number>
}

export const publicPlayer = (p: PlayerRecord): RacePlayer => ({
  id: p.id,
  name: p.name,
  avatar: p.avatar,
  status: p.status,
  car: p.car
})
