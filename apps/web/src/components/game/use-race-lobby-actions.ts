import {
  RACE_PING_SECONDS,
  serverMessageSchema,
  type ClientMessage,
  type RaceCar,
  type ServerMessage
} from '@carplates/shared'
import { useCallback, useEffect, useReducer, useRef } from 'react'

import { raceSocketUrl } from '@/lib/api'

import {
  initialLobbyState,
  isFatalError,
  lobbyReducer,
  medianRtt,
  RTT_SAMPLES,
  serverClockOffset
} from './race-lobby.helpers'
import type { LobbyState } from './race-lobby.types'
import { useRaceBot } from './use-race-bot'
import type { BotLevel } from '@/lib/racer/bot'
import { botLevelOf } from '@/lib/racer/bot'

/** Waits before the 1st, 2nd … reconnect after a dropped socket; after the last one the visit ends ("connection lost"). */
export const RECONNECT_DELAYS_MS = [300, 1000, 2000, 4000, 8000]
/** A hidden tab leaves the lobby after this long (the server would only keep a dead socket busy). */
export const HIDDEN_LEAVE_MS = 60_000

/** Close codes after which the server will not take us back: policy (rate / abuse / ip), try again later (lobby full), removed. */
const FINAL_CLOSE_CODES: readonly number[] = [1000, 1008, 1013]

/** What the opponent's car does: handed to the engine as it arrives, never through React state (ten a second). */
export type RaceEvent = Extract<ServerMessage, { t: 'opp-state' | 'opp-hit' }>
/** What the engine sends during a race. */
export type RaceSend = Extract<ClientMessage, { t: 'state' | 'hit' | 'finish' | 'forfeit' }>

export type RaceLobby = {
  state: LobbyState
  /** Connect and join with a random name; `car` is shown to the others. */
  join: (car: RaceCar) => void
  leave: () => void
  reroll: () => void
  setCar: (car: RaceCar) => void
  challenge: (to: string) => void
  cancel: (id: string) => void
  accept: (id: string) => void
  decline: (id: string) => void
  /** The answer to "Still here?". */
  here: () => void
  /** A race message from the engine (`state`, `hit`, `finish`, `forfeit`); dropped while the socket is not open. */
  sendRace: (msg: RaceSend) => void
  /** The opponent's `opp-state` / `opp-hit`; returns the unsubscribe. */
  onRaceEvent: (listener: (event: RaceEvent) => void) => () => void
  /** Server clock minus this device's clock in ms, from the last `start` (0 until then). */
  clockOffset: () => number
  /** A practice race against a bot of this level (in the browser, nothing goes to the server). */
  practice: (level: BotLevel) => void
  /** "Back to lobby" after a race. */
  leaveMatch: () => void
  dismissNotice: () => void
}

/**
 * The race lobby socket (browser WebSocket, URL in `lib/api.ts`): connects on `join`, says `hello` (with the resume token
 * after a drop), pings every 25 s so Cloudflare keeps the socket, and reconnects with a short back-off unless the server said
 * it will not take us back (kick, lobby full, limits). The pure state lives in `race-lobby.helpers.ts`. A tab hidden for
 * a minute leaves. Unmounting closes the socket.
 */
export function useRaceLobbyActions(): RaceLobby {
  const [state, dispatch] = useReducer(lobbyReducer, initialLobbyState)
  const socket = useRef<WebSocket | null>(null)
  const car = useRef<RaceCar | null>(null)
  const token = useRef<string | null>(null)
  const wanted = useRef(false)
  const attempt = useRef(0)
  const pingTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const hiddenTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const listeners = useRef(new Set<(event: RaceEvent) => void>())
  const offset = useRef(0)
  const pingSentAt = useRef(0)
  const rtts = useRef<number[]>([])
  const bot = useRaceBot(state, dispatch, event => {
    for (const listener of listeners.current) listener(event)
  })

  const send = (msg: ClientMessage): void => {
    const ws = socket.current
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
  }

  /** A ping the server answers at once: its round trip tells how late the server clock in a `start` message really is. */
  const measure = (): void => {
    pingSentAt.current = performance.now()
    send({ t: 'ping' })
  }

  const open = (): void => {
    const ws = new WebSocket(raceSocketUrl())
    socket.current = ws
    ws.onopen = () => {
      attempt.current = 0
      send({ t: 'hello', car: car.current, resume: token.current ?? undefined })
      clearInterval(pingTimer.current)
      pingTimer.current = setInterval(measure, RACE_PING_SECONDS * 1000)
    }
    ws.onmessage = event => {
      if (typeof event.data !== 'string') return
      let json: unknown
      try {
        json = JSON.parse(event.data)
      } catch {
        return
      }
      const parsed = serverMessageSchema.safeParse(json)
      if (!parsed.success) return
      const msg = parsed.data
      if (msg.t === 'welcome') {
        token.current = msg.token
        measure()
      }
      // a race may follow: refresh the latency estimate while there is time (the 6 s splash comes after the accept)
      if (msg.t === 'challenge' || msg.t === 'challenged') measure()
      if (msg.t === 'pong') {
        rtts.current = [...rtts.current, performance.now() - pingSentAt.current].slice(-RTT_SAMPLES)
        const median = medianRtt(rtts.current)
        if (median !== null) dispatch({ type: 'rtt', ms: Math.round(median) })
        return
      }
      if (msg.t === 'error' && msg.code === 'resume-failed') {
        // the 5 s resume window is over: a new visit with a new name
        token.current = null
        send({ t: 'hello', car: car.current })
      }
      if (msg.t === 'kick' || (msg.t === 'error' && isFatalError(msg.code, !!token.current))) wanted.current = false
      if (msg.t === 'opp-state' || msg.t === 'opp-hit') {
        for (const listener of listeners.current) listener(msg)
        return
      }
      if (msg.t === 'start') offset.current = serverClockOffset(msg.now, Date.now(), rtts.current)
      dispatch({ type: 'server', msg, offset: msg.t === 'start' ? offset.current : 0 })
    }
    ws.onclose = event => {
      if (socket.current !== ws) return // an older socket we replaced or left
      socket.current = null
      clearInterval(pingTimer.current)
      if (!wanted.current) return
      if (FINAL_CLOSE_CODES.includes(event.code)) {
        wanted.current = false
        dispatch({ type: 'closed', because: 'lost' })
        return
      }
      const delay = RECONNECT_DELAYS_MS[attempt.current]
      if (delay === undefined) {
        wanted.current = false
        dispatch({ type: 'closed', because: 'lost' })
        return
      }
      attempt.current += 1
      dispatch({ type: 'reconnecting' })
      retryTimer.current = setTimeout(open, delay)
    }
  }

  // stable (it only touches refs), so the effects below can depend on it
  const close = useCallback((): void => {
    wanted.current = false
    clearInterval(pingTimer.current)
    clearTimeout(retryTimer.current)
    const ws = socket.current
    socket.current = null
    ws?.close(1000, 'leave')
  }, [])

  const join = (next: RaceCar): void => {
    close()
    car.current = next
    token.current = null
    attempt.current = 0
    wanted.current = true
    dispatch({ type: 'connecting' })
    open()
  }

  const leave = (): void => {
    close()
    dispatch({ type: 'reset' })
  }

  // a hidden tab leaves after a minute; coming back in time keeps the seat
  useEffect(() => {
    const handleVisibility = (): void => {
      clearTimeout(hiddenTimer.current)
      if (!document.hidden || !wanted.current) return
      hiddenTimer.current = setTimeout(() => {
        close()
        dispatch({ type: 'closed', because: 'hidden' })
      }, HIDDEN_LEAVE_MS)
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      clearTimeout(hiddenTimer.current)
    }
  }, [close])

  // leaving the page closes the socket
  useEffect(() => close, [close])

  return {
    state,
    join,
    leave,
    reroll: () => send({ t: 'reroll' }),
    setCar: next => {
      car.current = next
      send({ t: 'car', car: next })
    },
    challenge: to => {
      // the rematch button of a practice race: the same bot again
      const level = botLevelOf(to)
      if (level) bot.start(level)
      else send({ t: 'challenge', to })
    },
    practice: bot.start,
    cancel: id => send({ t: 'cancel', id }),
    accept: id => send({ t: 'accept', id }),
    decline: id => {
      send({ t: 'decline', id })
      dispatch({ type: 'decline', id })
    },
    here: () => {
      send({ t: 'here' })
      dispatch({ type: 'idle-answered' })
    },
    dismissNotice: () => dispatch({ type: 'dismiss-notice' }),
    sendRace: msg => {
      if (!bot.handleRace(msg)) send(msg)
    },
    onRaceEvent: listener => {
      const set = listeners.current
      set.add(listener)
      return () => void set.delete(listener)
    },
    clockOffset: () => offset.current,
    leaveMatch: () => dispatch({ type: 'leave-match' })
  }
}
