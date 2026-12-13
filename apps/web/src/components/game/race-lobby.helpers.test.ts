import { describe, expect, it } from 'vitest'

import {
  carLook,
  connectionQuality,
  formatRaceTime,
  initialLobbyState,
  isFatalError,
  lobbyReducer,
  matchPhase,
  medianRtt,
  raceOutcome,
  secondsLeft,
  serverClockOffset,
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

  const start = (room = 'r1', offset = 0) =>
    ({
      type: 'server',
      offset,
      msg: { t: 'start', room, seed: 7, startAt: 10_000, slot: 1, opponent: player('a') }
    }) as const

  it('start matches the players, clears the challenges and puts the green light on this device clock', () => {
    const busy: LobbyState = { ...online, incoming: [{ id: 'c1', from: 'a', expiresAt: 1 }], outgoing: null }
    const started = lobbyReducer(busy, start('r1', 2500)) // the server is 2.5 s ahead of this device
    expect(started.incoming).toEqual([])
    expect(started.match).toMatchObject({ room: 'r1', seed: 7, slot: 1, startAt: 10_000, greenAt: 7500 })
    expect(started.result).toBeNull()
  })

  it('the result keeps the race on screen (the results card) until the player goes back to the lobby', () => {
    const started = lobbyReducer(online, start())
    const over = lobbyReducer(started, {
      type: 'server',
      msg: { t: 'result', winner: 'a', timeMs: 1234, reason: 'finish' }
    })
    expect(over.match).not.toBeNull()
    expect(over.result).toEqual({ winner: 'a', timeMs: 1234, reason: 'finish' })
    const back = lobbyReducer(over, { type: 'leave-match' })
    expect(back.match).toBeNull()
    expect(back.result).toBeNull()
  })

  it('a rematch (a new start) replaces the match and the result; a resent start of the same race keeps the result', () => {
    const over = lobbyReducer(lobbyReducer(online, start('r1')), {
      type: 'server',
      msg: { t: 'result', winner: 'me', timeMs: 5, reason: 'finish' }
    })
    expect(lobbyReducer(over, start('r1')).result).not.toBeNull()
    const again = lobbyReducer(over, start('r2'))
    expect(again.match?.room).toBe('r2')
    expect(again.result).toBeNull()
  })

  it('opp-state and opp-hit change nothing (the hook feeds the engine directly)', () => {
    const racing = lobbyReducer(online, start())
    expect(lobbyReducer(racing, { type: 'server', msg: { t: 'opp-state', z: 1, x: 0, speed: 1, at: 1 } })).toBe(racing)
    expect(lobbyReducer(racing, { type: 'server', msg: { t: 'opp-hit', id: 1, side: 0, rear: true } })).toBe(racing)
  })

  it('race noise (not-in-room, a refused state) is not shown while racing, a refused rematch is shown after the result', () => {
    const racing = lobbyReducer(online, start())
    expect(lobbyReducer(racing, { type: 'server', msg: { t: 'error', code: 'rate-limited' } })).toBe(racing)
    expect(lobbyReducer(racing, { type: 'server', msg: { t: 'error', code: 'not-in-room' } })).toBe(racing)
    const over = lobbyReducer(racing, {
      type: 'server',
      msg: { t: 'result', winner: null, timeMs: null, reason: 'cap' }
    })
    expect(lobbyReducer(over, { type: 'server', msg: { t: 'error', code: 'busy' } }).notice).toEqual({
      kind: 'error',
      code: 'busy'
    })
    expect(lobbyReducer(over, { type: 'server', msg: { t: 'error', code: 'not-in-room' } })).toBe(over)
  })

  it('losing the connection mid-race ends it for us; a new identity after a failed resume has no race', () => {
    const racing = lobbyReducer(online, start())
    const lost = lobbyReducer(racing, { type: 'closed', because: 'lost' })
    expect(lost.result).toEqual({ winner: null, timeMs: null, reason: 'disconnect' })
    expect(lobbyReducer(online, { type: 'closed', because: 'lost' }).result).toBeNull() // no race, no result
    const joined = lobbyReducer(racing, {
      type: 'server',
      msg: { t: 'welcome', you: player('someone-else'), token: 'token-99999', max: 200 }
    })
    expect(joined.match).toBeNull()
    const resumed = lobbyReducer(racing, {
      type: 'server',
      msg: { t: 'welcome', you: me, token: 'token-12345', max: 200 }
    })
    expect(resumed.match).not.toBeNull()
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

describe('match helpers', () => {
  it('matchPhase: VS splash, 3-2-1, GO, then the race', () => {
    const green = 100_000
    expect(matchPhase(green, green - 5000)).toEqual({ kind: 'splash' })
    expect(matchPhase(green, green - 3000)).toEqual({ kind: 'count', n: 3 })
    expect(matchPhase(green, green - 2001)).toEqual({ kind: 'count', n: 3 })
    expect(matchPhase(green, green - 1500)).toEqual({ kind: 'count', n: 2 })
    expect(matchPhase(green, green - 1)).toEqual({ kind: 'count', n: 1 })
    expect(matchPhase(green, green)).toEqual({ kind: 'go' })
    expect(matchPhase(green, green + 799)).toEqual({ kind: 'go' })
    expect(matchPhase(green, green + 800)).toEqual({ kind: 'race' })
  })

  it('formatRaceTime: m:ss.t, plain seconds under a minute', () => {
    expect(formatRaceTime(42_190)).toBe('42.1')
    expect(formatRaceTime(187_450)).toBe('3:07.4')
    expect(formatRaceTime(60_000)).toBe('1:00.0')
  })

  it('raceOutcome reads the winner from the viewer side', () => {
    expect(raceOutcome({ winner: 'me', timeMs: 1, reason: 'finish' }, 'me')).toBe('win')
    expect(raceOutcome({ winner: 'a', timeMs: 1, reason: 'finish' }, 'me')).toBe('lose')
    expect(raceOutcome({ winner: null, timeMs: null, reason: 'cap' }, 'me')).toBe('none')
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

describe('serverClockOffset', () => {
  it('adds half of the median round trip: the server clock moved on while the message travelled', () => {
    expect(serverClockOffset(10_000, 9000, [])).toBe(1000)
    expect(serverClockOffset(10_000, 9000, [600, 400, 900])).toBe(1300) // median 600 / 2
  })

  it('is zero when the server sent no clock', () => {
    expect(serverClockOffset(undefined, 9000, [400])).toBe(0)
  })
})

describe('connectionQuality', () => {
  it('rates the median round trip', () => {
    expect(connectionQuality(null)).toBeNull()
    expect(connectionQuality(40)).toBe('good')
    expect(connectionQuality(100)).toBe('good')
    expect(connectionQuality(180)).toBe('ok')
    expect(connectionQuality(250)).toBe('ok')
    expect(connectionQuality(251)).toBe('poor')
  })

  it('takes the median of the samples, not a spike', () => {
    expect(medianRtt([])).toBeNull()
    expect(medianRtt([900, 40, 60, 50, 45])).toBe(50)
  })

  it('stores the round trip in the lobby state', () => {
    expect(lobbyReducer(initialLobbyState, { type: 'rtt', ms: 80 }).rttMs).toBe(80)
  })
})
