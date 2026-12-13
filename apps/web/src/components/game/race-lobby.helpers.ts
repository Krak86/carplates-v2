import type { RaceCar, RacePlayer, RaceResult } from '@carplates/shared'

import { botLevelOf } from '@/lib/racer/bot'
import { CAR_BODIES, type CarBody, type RacerConfig } from '@/lib/racer/config'

import type { LobbyAction, LobbyState } from './race-lobby.types'

export const initialLobbyState: LobbyState = {
  connection: 'idle',
  you: null,
  token: null,
  max: 0,
  players: [],
  incoming: [],
  outgoing: null,
  idleKickAt: null,
  match: null,
  result: null,
  closedBecause: null,
  notice: null,
  rttMs: null
}

/** Errors that end the visit: the server also closes the socket, there is nothing to retry. */
const FATAL_ERRORS: readonly string[] = ['lobby-full', 'ip-limit', 'rate-limited']

/** The challenge countdown is never longer than this, whatever the clock difference with the server says. */
export const CHALLENGE_SECONDS_MAX = 30

/** `rate-limited` is also the answer to a too early 🎲, so it only ends the visit before the join (`joined` = we had a `welcome`). */
export const isFatalError = (code: string, joined: boolean): boolean =>
  FATAL_ERRORS.includes(code) && (code !== 'rate-limited' || !joined)

/** Round trips kept to estimate the latency to the server (the median: one spike or one lucky fast answer does not move it). */
export const RTT_SAMPLES = 5

/** The median of the round trips (ms), or null with no sample. */
export function medianRtt(rtts: readonly number[]): number | null {
  if (rtts.length === 0) return null
  return [...rtts].sort((a, b) => a - b)[Math.floor(rtts.length / 2)]!
}

export type ConnectionQuality = 'good' | 'ok' | 'poor'

/** Round trip (ms) up to which the connection is good / still fine for a race; above the second the race may stutter. */
export const RTT_GOOD_MS = 100
export const RTT_OK_MS = 250

/** How the connection will feel in a race, from the median round trip (null = not measured yet). */
export function connectionQuality(rttMs: number | null): ConnectionQuality | null {
  if (rttMs === null) return null
  if (rttMs <= RTT_GOOD_MS) return 'good'
  return rttMs <= RTT_OK_MS ? 'ok' : 'poor'
}

/**
 * Server clock minus the device clock, for a server timestamp `serverNow` that reached us at device time `receivedAt`.
 * The message spent about half of the typical round trip on the way, so the server clock has moved on by that much since:
 * without it a player on a slow link gets the green light that late (and sees the opponent that far behind).
 */
export function serverClockOffset(serverNow: number | undefined, receivedAt: number, rtts: readonly number[]): number {
  if (serverNow === undefined) return 0
  const sorted = [...rtts].sort((a, b) => a - b)
  const oneWay = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)]! / 2 : 0
  return serverNow + oneWay - receivedAt
}

/** Seconds left of a challenge, 0…30. `expiresAt` is server time, so a wrong device clock is clamped, not trusted. */
export function secondsLeft(expiresAt: number, now: number): number {
  return Math.max(0, Math.min(CHALLENGE_SECONDS_MAX, Math.ceil((expiresAt - now) / 1000)))
}

export const toRaceCar = (c: Pick<RacerConfig, 'body' | 'color'>): RaceCar => ({ body: c.body, color: c.color })

/** A car from the wire: the server only checks the lengths, so an unknown body or colour falls back to a plain sedan. */
export function carLook(car: RaceCar | null): { body: CarBody; color: string } {
  const body = CAR_BODIES.find(b => b === car?.body) ?? 'sedan'
  const color = car && /^#[0-9a-f]{6}$/i.test(car.color) ? car.color : '#f2f2f2'
  return { body, color }
}

function upsert(players: RacePlayer[], changed: RacePlayer[]): RacePlayer[] {
  const next = [...players]
  for (const p of changed) {
    const i = next.findIndex(x => x.id === p.id)
    if (i >= 0) next[i] = p
    else next.push(p)
  }
  return next
}

/** Free players first, then the others; the order is stable (join order) inside each group. */
export function sortedPlayers(players: RacePlayer[], youId: string | undefined): RacePlayer[] {
  const rank = (p: RacePlayer): number => (p.status === 'free' ? 0 : p.status === 'challenged' ? 1 : 2)
  return players.filter(p => p.id !== youId).sort((a, b) => rank(a) - rank(b))
}

export function lobbyReducer(state: LobbyState, action: LobbyAction): LobbyState {
  switch (action.type) {
    case 'connecting':
      return { ...initialLobbyState, connection: 'connecting' }
    case 'reconnecting':
      return { ...state, connection: 'reconnecting' }
    case 'closed':
      return {
        ...state,
        connection: 'closed',
        closedBecause: action.because,
        idleKickAt: null,
        result: connectionLostResult(state)
      }
    case 'leave-match':
      return { ...state, match: null, result: null, notice: null }
    case 'reset':
      return initialLobbyState
    case 'idle-answered':
      return { ...state, idleKickAt: null }
    case 'decline':
      return { ...state, incoming: state.incoming.filter(c => c.id !== action.id) }
    case 'dismiss-notice':
      return { ...state, notice: null }
    case 'rtt':
      return state.rttMs === action.ms ? state : { ...state, rttMs: action.ms }
    case 'server':
      return serverMessage(state, action.msg, action.offset ?? 0)
  }
}

/** A race cut short by our own connection: no winner, "disconnect". */
function connectionLostResult(state: LobbyState): LobbyState['result'] {
  // a practice race runs in the browser: the socket does not matter to it
  if (state.result || !state.match || botLevelOf(state.match.opponent.id)) return state.result
  return { winner: null, timeMs: null, reason: 'disconnect' }
}

function serverMessage(
  state: LobbyState,
  msg: Extract<LobbyAction, { type: 'server' }>['msg'],
  offset: number
): LobbyState {
  switch (msg.t) {
    case 'welcome': {
      // a new identity (the resume window was over) has no race any more
      const same = !state.you || state.you.id === msg.you.id
      return {
        ...state,
        connection: 'online',
        you: msg.you,
        token: msg.token,
        max: msg.max,
        closedBecause: null,
        match: same ? state.match : null,
        result: same ? state.result : null
      }
    }
    case 'lobby':
      return { ...state, players: msg.players, max: msg.max }
    case 'delta': {
      const players = upsert(
        state.players.filter(p => !msg.remove.includes(p.id)),
        msg.upsert
      )
      const you = msg.upsert.find(p => p.id === state.you?.id) ?? state.you
      // a challenger or a target that left takes its card with it
      return {
        ...state,
        players,
        you,
        incoming: state.incoming.filter(c => !msg.remove.includes(c.from)),
        outgoing: state.outgoing && msg.remove.includes(state.outgoing.to) ? null : state.outgoing
      }
    }
    case 'challenge':
      if (state.incoming.some(c => c.id === msg.id)) return state
      return { ...state, incoming: [...state.incoming, { id: msg.id, from: msg.from, expiresAt: msg.expiresAt }] }
    case 'challenged':
      return { ...state, outgoing: { id: msg.id, to: msg.to, expiresAt: msg.expiresAt }, notice: null }
    case 'challenge-end': {
      const mine = state.outgoing?.id === msg.id ? state.outgoing : null
      const next = {
        ...state,
        incoming: state.incoming.filter(c => c.id !== msg.id),
        outgoing: mine ? null : state.outgoing
      }
      // only the challenger hears "declined / expired"; withdrawing one's own challenge needs no message
      if (!mine || msg.reason === 'cancelled') return next
      return {
        ...next,
        notice: { kind: 'ended', reason: msg.reason, to: state.players.find(p => p.id === mine.to) ?? null }
      }
    }
    case 'start':
      return {
        ...state,
        incoming: [],
        outgoing: null,
        notice: null,
        // a resent `start` (after a resume) is the same race: keep its result state
        result: state.match?.room === msg.room ? state.result : null,
        match: {
          room: msg.room,
          seed: msg.seed,
          startAt: msg.startAt,
          greenAt: msg.startAt - offset,
          slot: msg.slot,
          opponent: msg.opponent,
          finishKm: msg.finishKm,
          resume: msg.resume
        }
      }
    case 'result':
      // the race screen stays up with the results card until the player leaves it
      return { ...state, result: { winner: msg.winner, timeMs: msg.timeMs, reason: msg.reason } }
    case 'idle':
      return { ...state, idleKickAt: msg.kickAt }
    case 'kick':
      return { ...state, connection: 'closed', closedBecause: msg.reason, idleKickAt: null }
    case 'error':
      if (msg.code === 'resume-failed') return state // the hook joins again with a new name
      // a state / hit that crossed the end of the race, or a refused one: nothing for the player to read (after the result, errors such as a rematch refused are shown)
      if (msg.code === 'not-in-room' || (state.match && !state.result && !isFatalError(msg.code, !!state.you)))
        return state
      if (isFatalError(msg.code, !!state.you)) return { ...state, connection: 'closed', closedBecause: msg.code }
      return { ...state, notice: { kind: 'error', code: msg.code } }
    case 'pong':
    case 'opp-state': // the hook hands these to the engine without a render
    case 'opp-hit':
      return state
  }
}

/** The paint row of the car grid. */
export const PAINTS = ['#f2f2f2', '#1c1c1c', '#c4161c', '#1d4e9e', '#3fae4d', '#f2c200', '#e8710a', '#6b7075'] as const

/** The VS splash lasts this long, then the 3-2-1 countdown (the server gives 6 s from the accept to the green light). */
export const COUNTDOWN_SECONDS = 3
/** "GO!" stays on screen this long after the green light. */
export const GO_MS = 800

export type MatchPhase = { kind: 'splash' } | { kind: 'count'; n: number } | { kind: 'go' } | { kind: 'race' }

/** Where the pre-race show is at `now`: the VS splash, the 3-2-1 (n = the second shown), "GO!", then the race itself. */
export function matchPhase(greenAt: number, now: number): MatchPhase {
  const left = greenAt - now
  if (left > COUNTDOWN_SECONDS * 1000) return { kind: 'splash' }
  if (left > 0) return { kind: 'count', n: Math.ceil(left / 1000) }
  return left > -GO_MS ? { kind: 'go' } : { kind: 'race' }
}

/** A race time from the server: "3:07.4" (m:ss.t), "42.1" under a minute. */
export function formatRaceTime(ms: number): string {
  const tenths = Math.floor(ms / 100) % 10
  const total = Math.floor(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}` : `${seconds}.${tenths}`
}

/** What the results card says, from the viewer's side. */
export type RaceOutcome = 'win' | 'lose' | 'none'

export function raceOutcome(result: RaceResult, youId: string | undefined): RaceOutcome {
  if (result.winner === null) return 'none'
  return result.winner === youId ? 'win' : 'lose'
}
