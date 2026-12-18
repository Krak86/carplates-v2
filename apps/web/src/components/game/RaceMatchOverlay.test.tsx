import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { RaceResult } from '@carplates/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initialLobbyState } from '@/components/game/race-lobby.helpers'
import { player } from '@/components/game/race-lobby.test-utils'
import type { LobbyState, RaceMatch } from '@/components/game/race-lobby.types'
import type { RaceLobby } from '@/components/game/use-race-lobby-actions'
import { i18nReady } from '@/i18n'

await i18nReady

vi.mock(import('@/lib/racer/car-thumb'), () => ({ carThumb: vi.fn().mockResolvedValue(null) }))

import RaceMatchOverlay from '@/components/game/RaceMatchOverlay'

const me = player('me')
const rival = player('rival', { name: { id: 1, n: 1 } })
const GREEN = Date.parse('2026-12-13T12:00:06Z')
const match: RaceMatch = { room: 'r1', seed: 1, startAt: GREEN, greenAt: GREEN, slot: 0, opponent: rival }

function lobbyOf(over: Partial<LobbyState>): RaceLobby {
  return {
    state: { ...initialLobbyState, connection: 'online', you: me, players: [me, rival], match, ...over },
    join: vi.fn(),
    leave: vi.fn(),
    reroll: vi.fn(),
    setCar: vi.fn(),
    challenge: vi.fn(),
    cancel: vi.fn(),
    accept: vi.fn(),
    decline: vi.fn(),
    here: vi.fn(),
    dismissNotice: vi.fn(),
    sendRace: vi.fn(),
    onRaceEvent: vi.fn(() => () => undefined),
    clockOffset: () => 0,
    leaveMatch: vi.fn(),
    practice: vi.fn()
  }
}

const car = { body: 'sedan' as const, color: '#c4161c' }
const show = (lobby: RaceLobby, gap: number | null = null) =>
  render(<RaceMatchOverlay lobby={lobby} car={car} bumps={3} gap={gap} oppBumps={2} />)
const result = (r: Partial<RaceResult>): RaceResult => ({ winner: 'me', timeMs: 187_450, reason: 'finish', ...r })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('RaceMatchOverlay before the green light', () => {
  it('shows the VS splash first, then 3-2-1 from the server green light, then GO, then nothing', () => {
    show(lobbyOf({}))
    expect(screen.getByRole('status').getAttribute('aria-label')).toMatch(/start|старт/i) // the splash
    expect(screen.getAllByText('VS').length).toBeGreaterThan(0)

    act(() => void vi.advanceTimersByTime(3100)) // 2.9 s to go
    expect(screen.getByRole('status').textContent).toBe('3')
    act(() => void vi.advanceTimersByTime(1000))
    expect(screen.getByRole('status').textContent).toBe('2')
    act(() => void vi.advanceTimersByTime(1000))
    expect(screen.getByRole('status').textContent).toBe('1')
    act(() => void vi.advanceTimersByTime(1000))
    expect(screen.getByRole('status').textContent).toMatch(/GO|СТАРТ/)
    act(() => void vi.advanceTimersByTime(1000))
    expect(screen.queryByText(/GO|СТАРТ/)).toBeNull()
  })

  it('leaves GO for the race even when the last tick lands just before GO ends (ticks not aligned with the green light)', () => {
    vi.setSystemTime(new Date('2026-12-13T12:00:00.037Z')) // the 100 ms ticks run at .137, .237 ... .737: the last one is before GO ends
    show(lobbyOf({}))
    act(() => void vi.advanceTimersByTime(7500))
    expect(screen.queryByText(/GO|СТАРТ/)).toBeNull()
    expect(screen.getByRole('button', { name: /Leave the race|Вийти з гонки|Выйти из гонки/ })).toBeTruthy()
  })

  it('during the race shows the gap and a way out; the way out forfeits', () => {
    vi.setSystemTime(GREEN + 5000)
    const lobby = lobbyOf({})
    show(lobby, -42)
    expect(screen.getByRole('status').textContent).toMatch(/42/)
    fireEvent.click(screen.getByRole('button', { name: /Leave the race|Вийти з гонки|Выйти из гонки/ }))
    expect(lobby.sendRace).toHaveBeenCalledWith({ t: 'forfeit' })
  })
})

describe('RaceMatchOverlay results card', () => {
  const dialog = () => screen.getByRole('alertdialog')

  it('the winner sees the time and their bumps', () => {
    show(lobbyOf({ result: result({}) }))
    expect(dialog().textContent).toMatch(/You won|Ви перемогли|Вы победили/)
    expect(dialog().textContent).toContain('3:07.4')
    expect(dialog().textContent).toMatch(/3/)
  })

  it('the loser sees who won; a player who dropped out sees that', () => {
    const { unmount } = show(lobbyOf({ result: result({ winner: 'rival' }) }))
    expect(dialog().textContent).toMatch(/won|переміг|победил/i)
    unmount()
    show(lobbyOf({ result: result({ winner: 'rival', timeMs: null, reason: 'forfeit' }) }))
    expect(dialog().textContent).toMatch(/left the race|вийшли з гонки|вышли из гонки/)
  })

  it('a wreck says the car was wrecked, to the loser', () => {
    show(lobbyOf({ result: result({ winner: 'rival', timeMs: null, reason: 'wreck' }) }))
    expect(dialog().textContent).toMatch(/wrecked|розбито|разбита/)
  })

  it('an own lost connection has no winner and no rematch', () => {
    show(lobbyOf({ result: { winner: null, timeMs: null, reason: 'disconnect' } }))
    expect(dialog().textContent).toMatch(/Connection lost|З'єднання втрачено|Соединение потеряно/)
    expect(screen.queryByRole('button', { name: /Rematch|Реванш/ })).toBeNull()
  })

  it('Rematch challenges the opponent; while waiting it can be withdrawn; Back to lobby leaves', () => {
    const lobby = lobbyOf({ result: result({}) })
    const { unmount } = show(lobby)
    fireEvent.click(screen.getByRole('button', { name: /^(Rematch|Реванш)$/ }))
    expect(lobby.challenge).toHaveBeenCalledWith('rival')
    fireEvent.click(screen.getByRole('button', { name: /Back to lobby|У лобі|В лобби/ }))
    expect(lobby.leaveMatch).toHaveBeenCalled()
    unmount()

    const waiting = lobbyOf({
      result: result({}),
      outgoing: { id: 'c1', to: 'rival', expiresAt: GREEN + 30_000 }
    })
    show(waiting)
    expect((screen.getByRole('button', { name: /Waiting|Чекаємо|Ждём/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Withdraw|Відкликати|Отозвать/ }))
    expect(waiting.cancel).toHaveBeenCalledWith('c1')
  })

  it('a rematch asked by the opponent is accepted from the card', () => {
    const lobby = lobbyOf({
      result: result({ winner: 'rival' }),
      incoming: [{ id: 'c9', from: 'rival', expiresAt: GREEN + 30_000 }]
    })
    show(lobby)
    fireEvent.click(screen.getByRole('button', { name: /^(Accept|Прийняти|Принять)$/ }))
    expect(lobby.accept).toHaveBeenCalledWith('c9')
  })

  it('no Rematch once the opponent has left the lobby', () => {
    show(lobbyOf({ result: result({}), players: [me] }))
    expect(screen.queryByRole('button', { name: /^(Rematch|Реванш)$/ })).toBeNull()
  })
})
