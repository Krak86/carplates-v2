import { describe, expect, it } from 'vitest'

import {
  carLook,
  initialLobbyState,
  isFatalError,
  lobbyReducer,
  secondsLeft,
  sortedPlayers
} from './race-lobby.helpers'
import { player } from './race-lobby.test-utils'
import type { LobbyState } from './race-lobby.types'

const me = player('me')
const online: LobbyState = {
  ...initialLobbyState,
  connection: 'online',
  you: me,
  token: 'token-12345',
  max: 200,
  players: [me, player('a'), player('b', { status: 'racing' })]
}

describe('lobbyReducer', () => {
  it('welcome and lobby fill the state', () => {
    const welcomed = lobbyReducer(initialLobbyState, {
      type: 'server',
      msg: { t: 'welcome', you: me, token: 'token-12345', max: 200 }
    })
    expect(welcomed).toMatchObject({ connection: 'online', you: me, token: 'token-12345', max: 200 })
    const listed = lobbyReducer(welcomed, { type: 'server', msg: { t: 'lobby', players: [me, player('a')], max: 150 } })
    expect(listed.players).toHaveLength(2)
    expect(listed.max).toBe(150)
  })

  it('delta upserts, removes, and drops the cards of a player who left', () => {
    const withCards: LobbyState = {
      ...online,
      incoming: [{ id: 'c1', from: 'a', expiresAt: 1 }],
      outgoing: { id: 'c2', to: 'b', expiresAt: 1 }
    }
    const next = lobbyReducer(withCards, {
      type: 'server',
      msg: { t: 'delta', upsert: [player('c'), player('a', { status: 'challenged' })], remove: ['b'] }
    })
    expect(next.players.map(p => p.id).sort()).toEqual(['a', 'c', 'me'])
    expect(next.players.find(p => p.id === 'a')?.status).toBe('challenged')
    expect(next.outgoing).toBeNull()
    const gone = lobbyReducer(next, { type: 'server', msg: { t: 'delta', upsert: [], remove: ['a'] } })
    expect(gone.incoming).toEqual([])
  })

  it('the viewer’s own upsert (🎲) updates `you`', () => {
    const next = lobbyReducer(online, {
      type: 'server',
      msg: { t: 'delta', upsert: [player('me', { name: { id: 5, n: 2 } })], remove: [] }
    })
    expect(next.you?.name).toEqual({ id: 5, n: 2 })
  })

  it('an incoming challenge appears once and goes away when it ends', () => {
    const msg = { t: 'challenge', id: 'c1', from: 'a', expiresAt: 5 } as const
    const once = lobbyReducer(lobbyReducer(online, { type: 'server', msg }), { type: 'server', msg })
    expect(once.incoming).toHaveLength(1)
    const ended = lobbyReducer(once, { type: 'server', msg: { t: 'challenge-end', id: 'c1', reason: 'cancelled' } })
    expect(ended.incoming).toEqual([])
    expect(ended.notice).toBeNull()
  })

  it('the challenger is told "declined" / "expired", not about their own withdrawal', () => {
    const sent = lobbyReducer(online, { type: 'server', msg: { t: 'challenged', id: 'c1', to: 'a', expiresAt: 9 } })
    expect(sent.outgoing).toEqual({ id: 'c1', to: 'a', expiresAt: 9 })
    const declined = lobbyReducer(sent, { type: 'server', msg: { t: 'challenge-end', id: 'c1', reason: 'declined' } })
    expect(declined.outgoing).toBeNull()
    expect(declined.notice).toMatchObject({ kind: 'ended', reason: 'declined', to: { id: 'a' } })
    const withdrawn = lobbyReducer(sent, { type: 'server', msg: { t: 'challenge-end', id: 'c1', reason: 'cancelled' } })
    expect(withdrawn.notice).toBeNull()
  })

  it('start matches the players and clears the challenges; result goes back to the lobby', () => {
    const busy: LobbyState = { ...online, incoming: [{ id: 'c1', from: 'a', expiresAt: 1 }], outgoing: null }
    const started = lobbyReducer(busy, {
      type: 'server',
      msg: { t: 'start', room: 'r1', seed: 7, startAt: 100, slot: 1, opponent: player('a') }
    })
    expect(started.incoming).toEqual([])
    expect(started.match).toMatchObject({ room: 'r1', seed: 7, slot: 1 })
    const over = lobbyReducer(started, {
      type: 'server',
      msg: { t: 'result', winner: 'a', timeMs: 1, reason: 'finish' }
    })
    expect(over.match).toBeNull()
  })

  it('idle sets the deadline and answering clears it', () => {
    const idle = lobbyReducer(online, { type: 'server', msg: { t: 'idle', kickAt: 500 } })
    expect(idle.idleKickAt).toBe(500)
    expect(lobbyReducer(idle, { type: 'idle-answered' }).idleKickAt).toBeNull()
  })

  it('a kick closes the visit with its reason', () => {
    const kicked = lobbyReducer(online, { type: 'server', msg: { t: 'kick', reason: 'idle' } })
    expect(kicked).toMatchObject({ connection: 'closed', closedBecause: 'idle' })
  })

  it('lobby-full ends the visit, a plain refusal is a notice, resume-failed is ignored', () => {
    const joining = lobbyReducer(initialLobbyState, { type: 'connecting' })
    expect(lobbyReducer(joining, { type: 'server', msg: { t: 'error', code: 'lobby-full' } })).toMatchObject({
      connection: 'closed',
      closedBecause: 'lobby-full'
    })
    expect(lobbyReducer(online, { type: 'server', msg: { t: 'error', code: 'busy' } }).notice).toEqual({
      kind: 'error',
      code: 'busy'
    })
    expect(lobbyReducer(joining, { type: 'server', msg: { t: 'error', code: 'resume-failed' } })).toBe(joining)
  })

  it('rate-limited ends the visit only before the join (it is also the answer to a too early 🎲)', () => {
    expect(isFatalError('rate-limited', false)).toBe(true)
    expect(isFatalError('rate-limited', true)).toBe(false)
    expect(lobbyReducer(online, { type: 'server', msg: { t: 'error', code: 'rate-limited' } }).connection).toBe(
      'online'
    )
  })

  it('declining removes the card at once', () => {
    const asked: LobbyState = { ...online, incoming: [{ id: 'c1', from: 'a', expiresAt: 1 }] }
    expect(lobbyReducer(asked, { type: 'decline', id: 'c1' }).incoming).toEqual([])
  })
})

describe('helpers', () => {
  it('secondsLeft is clamped to 0…30 whatever the clock says', () => {
    expect(secondsLeft(10_000, 4_500)).toBe(6)
    expect(secondsLeft(10_000, 20_000)).toBe(0)
    expect(secondsLeft(1_000_000, 0)).toBe(30)
  })

  it('carLook falls back to a plain sedan for what the server let through', () => {
    expect(carLook({ body: 'sport', color: '#112233' })).toEqual({ body: 'sport', color: '#112233' })
    expect(carLook({ body: 'rocket', color: 'red' })).toEqual({ body: 'sedan', color: '#f2f2f2' })
    expect(carLook(null)).toEqual({ body: 'sedan', color: '#f2f2f2' })
  })

  it('sortedPlayers puts free players first and leaves the viewer out', () => {
    const list = [player('r', { status: 'racing' }), player('me'), player('c', { status: 'challenged' }), player('f')]
    expect(sortedPlayers(list, 'me').map(p => p.id)).toEqual(['f', 'c', 'r'])
  })
})
