import type { ChallengeEndReason, KickReason, RaceErrorCode, RacePlayer, ServerMessage } from '@carplates/shared'

export type LobbyConnection = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'closed'

export type IncomingChallenge = { id: string; from: string; expiresAt: number }
export type OutgoingChallenge = { id: string; to: string; expiresAt: number }

/** The race the server started: kept for step 4 (the racing screen); step 3 only shows the matched versus screen. */
export type RaceMatch = {
  room: string
  seed: number
  startAt: number
  slot: 0 | 1
  opponent: RacePlayer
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
  /** Why the socket will not come back: the server kicked us, or refused the join. */
  closedBecause: KickReason | RaceErrorCode | 'hidden' | 'lost' | null
  notice: LobbyNotice | null
}

export type LobbyAction =
  | { type: 'connecting' }
  | { type: 'reconnecting' }
  | { type: 'closed'; because: LobbyState['closedBecause'] }
  | { type: 'reset' }
  | { type: 'server'; msg: ServerMessage }
  | { type: 'idle-answered' }
  | { type: 'decline'; id: string }
  | { type: 'dismiss-notice' }
