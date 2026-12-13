import { act, cleanup, renderHook } from '@testing-library/react'
import type { ServerMessage } from '@carplates/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { player } from './race-lobby.test-utils'
import { HIDDEN_LEAVE_MS, RECONNECT_DELAYS_MS, useRaceLobbyActions } from './use-race-lobby-actions'

class FakeSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static instances: FakeSocket[] = []
  readyState = 0
  sent: unknown[] = []
  closedWith: [number | undefined, string | undefined] | null = null
  onopen: (() => void) | null = null
  onmessage: ((e: { data: unknown }) => void) | null = null
  onclose: ((e: { code: number }) => void) | null = null
  constructor(readonly url: string) {
    FakeSocket.instances.push(this)
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }
  close(code?: number, reason?: string): void {
    this.closedWith = [code, reason]
    this.readyState = 3
  }
  // test helpers
  open(): void {
    this.readyState = 1
    this.onopen?.()
  }
  receive(msg: ServerMessage | string): void {
    this.onmessage?.({ data: typeof msg === 'string' ? msg : JSON.stringify(msg) })
  }
  drop(code = 1006): void {
    this.readyState = 3
    this.onclose?.({ code })
  }
}

const CAR = { body: 'sedan', color: '#c4161c' }
const me = player('me')
const last = (): FakeSocket => FakeSocket.instances[FakeSocket.instances.length - 1]!

function setup() {
  const view = renderHook(() => useRaceLobbyActions())
  act(() => view.result.current.join(CAR))
  const ws = last()
  act(() => ws.open())
  return { view, ws }
}

const welcome = (token = 'token-12345'): ServerMessage => ({ t: 'welcome', you: me, token, max: 200 })

describe('useRaceLobbyActions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeSocket.instances = []
    vi.stubGlobal('WebSocket', FakeSocket)
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('connects to the race socket and says hello with the car', () => {
    const { view, ws } = setup()
    expect(ws.url).toMatch(/^wss?:\/\/.+\/api\/race\/ws$/)
    expect(ws.sent).toEqual([{ t: 'hello', car: CAR }])
    expect(view.result.current.state.connection).toBe('connecting')
    act(() => ws.receive(welcome()))
    expect(view.result.current.state).toMatchObject({ connection: 'online', you: me, max: 200 })
  })

  it('pings every 25 s', () => {
    const { ws } = setup()
    act(() => void vi.advanceTimersByTime(25_000))
    expect(ws.sent.at(-1)).toEqual({ t: 'ping' })
  })

  it('ignores frames that are not valid server messages', () => {
    const { view, ws } = setup()
    act(() => {
      ws.receive('not json')
      ws.receive('{"t":"nope"}')
    })
    expect(view.result.current.state.connection).toBe('connecting')
  })

  it('sends the lobby actions', () => {
    const { view, ws } = setup()
    act(() => ws.receive(welcome()))
    act(() => {
      view.result.current.reroll()
      view.result.current.challenge('a')
      view.result.current.cancel('c1')
      view.result.current.accept('c2')
      view.result.current.decline('c3')
      view.result.current.setCar({ body: 'sport', color: '#111111' })
    })
    expect(ws.sent.slice(1)).toEqual([
      { t: 'reroll' },
      { t: 'challenge', to: 'a' },
      { t: 'cancel', id: 'c1' },
      { t: 'accept', id: 'c2' },
      { t: 'decline', id: 'c3' },
      { t: 'car', car: { body: 'sport', color: '#111111' } }
    ])
  })

  it('answers "Still here?" with here and clears the card', () => {
    const { view, ws } = setup()
    act(() => ws.receive(welcome()))
    act(() => ws.receive({ t: 'idle', kickAt: Date.now() + 30_000 }))
    expect(view.result.current.state.idleKickAt).not.toBeNull()
    act(() => view.result.current.here())
    expect(ws.sent.at(-1)).toEqual({ t: 'here' })
    expect(view.result.current.state.idleKickAt).toBeNull()
  })

  it('reconnects with the resume token after a dropped socket', () => {
    const { view, ws } = setup()
    act(() => ws.receive(welcome('resume-token-1')))
    act(() => ws.drop(1006))
    expect(view.result.current.state.connection).toBe('reconnecting')
    act(() => void vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]!))
    const second = last()
    expect(second).not.toBe(ws)
    act(() => second.open())
    expect(second.sent[0]).toEqual({ t: 'hello', car: CAR, resume: 'resume-token-1' })
  })

  it('a failed resume joins again as a new player', () => {
    const { ws } = setup()
    act(() => ws.receive(welcome('resume-token-1')))
    act(() => ws.drop(1001))
    act(() => void vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]!))
    const second = last()
    act(() => second.open())
    act(() => second.receive({ t: 'error', code: 'resume-failed' }))
    expect(second.sent.at(-1)).toEqual({ t: 'hello', car: CAR })
  })

  it('gives up after the last back-off step', () => {
    const { view, ws } = setup()
    act(() => ws.receive(welcome()))
    act(() => ws.drop())
    for (const delay of RECONNECT_DELAYS_MS) {
      act(() => void vi.advanceTimersByTime(delay))
      act(() => last().drop())
    }
    expect(view.result.current.state).toMatchObject({ connection: 'closed', closedBecause: 'lost' })
  })

  it('does not reconnect after a kick', () => {
    const { view, ws } = setup()
    act(() => ws.receive(welcome()))
    act(() => ws.receive({ t: 'kick', reason: 'idle' }))
    act(() => ws.drop(1000))
    act(() => void vi.advanceTimersByTime(60_000))
    expect(FakeSocket.instances).toHaveLength(1)
    expect(view.result.current.state).toMatchObject({ connection: 'closed', closedBecause: 'idle' })
  })

  it('lobby full: shows it and does not retry', () => {
    const { view, ws } = setup()
    act(() => ws.receive({ t: 'error', code: 'lobby-full' }))
    act(() => ws.drop(1013))
    act(() => void vi.advanceTimersByTime(60_000))
    expect(FakeSocket.instances).toHaveLength(1)
    expect(view.result.current.state).toMatchObject({ connection: 'closed', closedBecause: 'lobby-full' })
  })

  it('leave closes the socket and resets', () => {
    const { view, ws } = setup()
    act(() => ws.receive(welcome()))
    act(() => view.result.current.leave())
    expect(ws.closedWith?.[0]).toBe(1000)
    expect(view.result.current.state.connection).toBe('idle')
    act(() => void vi.advanceTimersByTime(60_000))
    expect(FakeSocket.instances).toHaveLength(1)
  })

  it('unmounting closes the socket', () => {
    const { view, ws } = setup()
    view.unmount()
    expect(ws.closedWith).not.toBeNull()
  })

  it('a tab hidden for a minute leaves; coming back in time keeps the seat', () => {
    const { view, ws } = setup()
    act(() => ws.receive(welcome()))
    const setHidden = (hidden: boolean): void => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    act(() => setHidden(true))
    act(() => void vi.advanceTimersByTime(HIDDEN_LEAVE_MS - 1000))
    act(() => setHidden(false))
    act(() => void vi.advanceTimersByTime(HIDDEN_LEAVE_MS))
    expect(view.result.current.state.connection).toBe('online')
    act(() => setHidden(true))
    act(() => void vi.advanceTimersByTime(HIDDEN_LEAVE_MS))
    expect(view.result.current.state).toMatchObject({ connection: 'closed', closedBecause: 'hidden' })
    expect(ws.closedWith).not.toBeNull()
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
  })
})
