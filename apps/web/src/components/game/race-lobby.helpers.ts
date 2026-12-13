import { CAR_BODIES, type CarBody, type RacerConfig } from '@/lib/racer/config'
import type { RaceCar, RacePlayer } from '@carplates/shared'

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
  closedBecause: null,
  notice: null
}

/** Errors that end the visit: the server also closes the socket, there is nothing to retry. */
const FATAL_ERRORS: readonly string[] = ['lobby-full', 'ip-limit', 'rate-limited']

/** The challenge countdown is never longer than this, whatever the clock difference with the server says. */
export const CHALLENGE_SECONDS_MAX = 30

/** `rate-limited` is also the answer to a too early 🎲, so it only ends the visit before the join (`joined` = we had a `welcome`). */
export const isFatalError = (code: string, joined: boolean): boolean =>
  FATAL_ERRORS.includes(code) && (code !== 'rate-limited' || !joined)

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
      return { ...state, connection: 'closed', closedBecause: action.because, idleKickAt: null }
    case 'reset':
      return initialLobbyState
    case 'idle-answered':
      return { ...state, idleKickAt: null }
    case 'decline':
      return { ...state, incoming: state.incoming.filter(c => c.id !== action.id) }
    case 'dismiss-notice':
      return { ...state, notice: null }
    case 'server':
      return serverMessage(state, action.msg)
  }
}

function serverMessage(state: LobbyState, msg: Extract<LobbyAction, { type: 'server' }>['msg']): LobbyState {
  switch (msg.t) {
    case 'welcome':
      return { ...state, connection: 'online', you: msg.you, token: msg.token, max: msg.max, closedBecause: null }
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
        match: { room: msg.room, seed: msg.seed, startAt: msg.startAt, slot: msg.slot, opponent: msg.opponent }
      }
    case 'result':
      return { ...state, match: null }
    case 'idle':
      return { ...state, idleKickAt: msg.kickAt }
    case 'kick':
      return { ...state, connection: 'closed', closedBecause: msg.reason, idleKickAt: null }
    case 'error':
      if (msg.code === 'resume-failed') return state // the hook joins again with a new name
      if (isFatalError(msg.code, !!state.you)) return { ...state, connection: 'closed', closedBecause: msg.code }
      return { ...state, notice: { kind: 'error', code: msg.code } }
    case 'pong':
    case 'opp-state': // step 4
    case 'opp-hit':
      return state
  }
}

/** The paint row of the car grid. */
export const PAINTS = ['#f2f2f2', '#1c1c1c', '#c4161c', '#1d4e9e', '#3fae4d', '#f2c200', '#e8710a', '#6b7075'] as const
