import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { initialLobbyState } from '@/components/game/race-lobby.helpers'
import { player } from '@/components/game/race-lobby.test-utils'
import type { LobbyState } from '@/components/game/race-lobby.types'
import type { RaceLobby } from '@/components/game/use-race-lobby-actions'
import { i18nReady } from '@/i18n'

await i18nReady

vi.mock(import('@/lib/racer/car-thumb'), () => ({ carThumb: vi.fn().mockResolvedValue(null) }))

import RaceVersusScreen from '@/components/game/RaceVersusScreen'

const me = player('me', { name: { id: 0, n: 1 } })
const a = player('a', { name: { id: 1, n: 1 } })
const busy = player('b', { name: { id: 2, n: 1 }, status: 'racing' })

const online: LobbyState = {
  ...initialLobbyState,
  connection: 'online',
  you: me,
  token: 'token-12345',
  max: 200,
  players: [me, a, busy]
}

function lobbyOf(state: LobbyState): RaceLobby {
  return {
    state,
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

function renderScreen(state: LobbyState, over: Partial<Parameters<typeof RaceVersusScreen>[0]> = {}) {
  const lobby = lobbyOf(state)
  const props = {
    lobby,
    config: { body: 'sedan' as const, color: '#c4161c' },
    onPick: vi.fn(),
    onPaint: vi.fn(),
    onRandomCar: vi.fn(),
    onBack: vi.fn(),
    onRetry: vi.fn(),
    ...over
  }
  render(<RaceVersusScreen {...props} />)
  return { lobby, props }
}

describe('RaceVersusScreen', () => {
  afterEach(cleanup)

  it('shows the connecting state before the welcome', () => {
    renderScreen({ ...initialLobbyState, connection: 'connecting' })
    expect(screen.getByRole('status').textContent).toMatch(/Підключення|Connecting|Подключение/)
  })

  it('lists the other players with the online counter and greys out racers', () => {
    renderScreen(online)
    expect(screen.getByRole('heading', { name: /3 \/ 200/ })).toBeTruthy()
    const buttons = screen.getAllByRole('button', { name: /^(Challenge|Кинути виклик|Бросить вызов)/ })
    expect(buttons).toHaveLength(2)
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(false)
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(true)
  })

  it('challenges the clicked player', () => {
    const { lobby } = renderScreen(online)
    fireEvent.click(screen.getAllByRole('button', { name: /^(Challenge|Кинути виклик|Бросить вызов)/ })[0]!)
    expect(lobby.challenge).toHaveBeenCalledWith('a')
  })

  it('the dice asks for a new name', () => {
    const { lobby } = renderScreen(online)
    fireEvent.click(screen.getByRole('button', { name: /^(New name|Нове ім’я|Новое имя)$/ }))
    expect(lobby.reroll).toHaveBeenCalled()
  })

  it('an incoming challenge has Accept and Decline', () => {
    const { lobby } = renderScreen({ ...online, incoming: [{ id: 'c1', from: 'a', expiresAt: Date.now() + 20_000 }] })
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^(Accept|Прийняти|Принять)$/ }))
    expect(lobby.accept).toHaveBeenCalledWith('c1')
    fireEvent.click(screen.getByRole('button', { name: /^(Decline|Відхилити|Отклонить)$/ }))
    expect(lobby.decline).toHaveBeenCalledWith('c1')
  })

  it('an outgoing challenge can be withdrawn', () => {
    const { lobby } = renderScreen({ ...online, outgoing: { id: 'c9', to: 'a', expiresAt: Date.now() + 30_000 } })
    fireEvent.click(screen.getByRole('button', { name: /^(Withdraw|Скасувати|Отменить)$/ }))
    expect(lobby.cancel).toHaveBeenCalledWith('c9')
  })

  it('tells the challenger it was declined, and the notice can be dismissed', () => {
    const { lobby } = renderScreen({ ...online, notice: { kind: 'ended', reason: 'declined', to: a } })
    expect(screen.getByRole('status').textContent).toMatch(/declined|відхилив|отклонил/)
    fireEvent.click(screen.getByRole('button', { name: /✕|Dismiss|Закрити|Закрыть/ }))
    expect(lobby.dismissNotice).toHaveBeenCalled()
  })

  it('"Still here?" answers here', () => {
    const { lobby } = renderScreen({ ...online, idleKickAt: Date.now() + 30_000 })
    fireEvent.click(screen.getByRole('button', { name: /^(I am here|Я тут|Я здесь)$/ }))
    expect(lobby.here).toHaveBeenCalled()
  })

  it('a matched race shows the opponent in the P2 slot', () => {
    renderScreen({ ...online, match: { room: 'r', seed: 1, startAt: 1, greenAt: 1, slot: 0, opponent: a } })
    expect(screen.getAllByText('P2').length).toBeGreaterThan(0)
  })

  it('shows the lobby-full message with Try again', () => {
    const { props } = renderScreen({ ...initialLobbyState, connection: 'closed', closedBecause: 'lobby-full' })
    expect(screen.getByRole('alert').textContent).toMatch(/Lobby full|Лобі заповнене|Лобби заполнено/)
    fireEvent.click(screen.getByRole('button', { name: /Try again|Спробувати ще|Попробовать ещё/ }))
    expect(props.onRetry).toHaveBeenCalled()
  })

  it('tiles and paints report the picked car; Back leaves', () => {
    const { props } = renderScreen(online)
    fireEvent.click(screen.getByRole('button', { name: 'Porsche 911 (2019)' }))
    expect(props.onPick).toHaveBeenCalledWith('sport', expect.objectContaining({ label: 'Porsche 911 (2019)' }))
    fireEvent.click(screen.getAllByRole('button', { name: /#1d4e9e/ })[0]!)
    expect(props.onPaint).toHaveBeenCalledWith('#1d4e9e')
    fireEvent.click(screen.getByRole('button', { name: /^(Back|Назад)$/ }))
    expect(props.onBack).toHaveBeenCalled()
  })

  it('sends the new car when the paint differs from what the server has', () => {
    const { lobby } = renderScreen(online, { config: { body: 'sport', color: '#111111' } })
    expect(lobby.setCar).toHaveBeenCalledWith({ body: 'sport', color: '#111111' })
  })
})
