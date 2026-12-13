import type {
  ChallengeEndReason,
  KickReason,
  RaceErrorCode,
  RacePlayer,
  RaceResult,
  ServerMessage
} from '@carplates/shared'

export type LobbyConnection = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'closed'

export type IncomingChallenge = { id: string; from: string; expiresAt: number }
export type OutgoingChallenge = { id: string; to: string; expiresAt: number }

/** The race the server started: it stays until the player goes back to the lobby (after the result there is the results card). */
export type RaceMatch = {
  room: string
  seed: number
  /** Green light on the server clock. */
  startAt: number
  /** Green light on this device's clock (`startAt` minus the clock offset): what the countdown and the engine use. */
  greenAt: number
  slot: 0 | 1
  opponent: RacePlayer
  /** The finish distance the server checks (km); undefined = `TEST_DRIVE_KM`. */
  finishKm?: number
  /** A rejoin of a race in progress: where the server last saw our car. */
  resume?: { z: number; x: number }
}

/** A short-lived message under the versus screen. */
export type LobbyNotice =
  | { kind: 'ended'; reason: Exclude<ChallengeEndReason, 'cancelled'>; to: RacePlayer | null }
  | { kind: 'error'; code: RaceErrorCode }

export type LobbyState = {
  connection: LobbyConnection
  you: RacePlayer | null
  /** For `hello.resume` after a dropped socket. */
  token: string | null
  max: number
  players: RacePlayer[]
  incoming: IncomingChallenge[]
  outgoing: OutgoingChallenge | null
  /** "Still here?": the server disconnects at this time (server clock) unless the player answers. */
  idleKickAt: number | null
  match: RaceMatch | null
  /** How the race ended (also set when the connection was lost mid-race); null while it runs. */
  result: RaceResult | null
  /** Why the socket will not come back: the server kicked us, or refused the join. */
  closedBecause: KickReason | RaceErrorCode | 'hidden' | 'lost' | null
  notice: LobbyNotice | null
  /** Median round trip to the server in ms (null until the first pong). */
  rttMs: number | null
}

export type LobbyAction =
  | { type: 'connecting' }
  | { type: 'reconnecting' }
  | { type: 'closed'; because: LobbyState['closedBecause'] }
  | { type: 'reset' }
  /** `offset` = server clock minus this device's clock, measured when a `start` arrived (0 for other messages). */
  | { type: 'server'; msg: ServerMessage; offset?: number }
  /** "Back to lobby" after a race. */
  | { type: 'leave-match' }
  | { type: 'idle-answered' }
  | { type: 'decline'; id: string }
  | { type: 'dismiss-notice' }
  | { type: 'rtt'; ms: number }
