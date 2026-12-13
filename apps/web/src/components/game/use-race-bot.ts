import {
  AVATAR_COUNT,
  DEFAULT_RACE_LIMITS,
  RACER_NAME_COUNT,
  type ClientMessage,
  type RacePlayer,
  type ServerMessage
} from '@carplates/shared'
import { useEffect, useRef } from 'react'
import type { Dispatch } from 'react'

import { BUMP_WRECK } from '@/lib/racer/config'
import { BOT_ID_PREFIX, botLevelOf, createBot, randomBotCar, type BotLevel } from '@/lib/racer/bot'
import { randomSeed } from '@/lib/racer/rng'

import { PAINTS } from './race-lobby.helpers'
import type { LobbyAction, LobbyState } from './race-lobby.types'

/** Server's gap between the accept and the green light, kept so a practice race has the same VS splash and countdown. */
const START_DELAY_MS = DEFAULT_RACE_LIMITS.startDelayMs
const STEP_MS = 100

type OppState = Extract<ServerMessage, { t: 'opp-state' }>

/** The opponent a practice race starts with: a random nickname, portrait and car, `status: 'racing'` like a real opponent in a room. */
export function makeBotPlayer(level: BotLevel): RacePlayer {
  return {
    id: BOT_ID_PREFIX + level,
    name: { id: Math.floor(Math.random() * RACER_NAME_COUNT), n: 1 },
    avatar: Math.floor(Math.random() * AVATAR_COUNT),
    status: 'racing',
    car: randomBotCar(Math.random, PAINTS)
  }
}

/**
 * A practice race against a bot, played entirely in the browser: `start` puts a normal match in the lobby state (the bot is the
 * opponent, its id says so), a timer feeds the engine the bot's car ten times a second like `opp-state` from the server, and the
 * result is decided here (the engine's `finish` / `forfeit` are caught by `handleRace` instead of going to the socket).
 */
export function useRaceBot(
  state: LobbyState,
  dispatch: Dispatch<LobbyAction>,
  emit: (event: OppState) => void
): { start: (level: BotLevel) => void; handleRace: (msg: ClientMessage) => boolean } {
  const { match, result } = state
  const botLevel = match ? botLevelOf(match.opponent.id) : null
  const live = useRef<{
    room: string
    settle: (winner: 'you' | 'bot', reason: 'finish' | 'forfeit' | 'wreck') => void
    bump: () => void
  } | null>(null)
  const emitRef = useRef(emit)
  const room = match?.room
  const finished = !!result
  useEffect(() => {
    emitRef.current = emit
  })

  useEffect(() => {
    live.current = null
    if (!match || !botLevel || finished) return
    const bot = createBot(botLevel, match.seed, match.finishKm ? match.finishKm * 360_000 : DEFAULT_RACE_LIMITS.finishZ)
    // the result stops the timer (the effect re-runs); `settled` only guards the gap until it does
    let settled = false
    const settle = (winner: 'you' | 'bot', reason: 'finish' | 'forfeit' | 'wreck'): void => {
      if (settled) return
      settled = true
      dispatch({
        type: 'server',
        msg: {
          t: 'result',
          winner: winner === 'you' ? (state.you?.id ?? null) : match.opponent.id,
          timeMs: reason === 'finish' ? Math.max(0, Date.now() - match.greenAt) : null,
          reason
        }
      })
    }
    let last = match.greenAt
    const timer = setInterval(() => {
      const now = Date.now()
      if (now <= match.greenAt) return
      const s = bot.step((now - last) / 1000)
      last = now
      emitRef.current({ t: 'opp-state', z: s.z, x: s.x, speed: s.speed, bumps: s.bumps, at: now })
      if (s.bumps >= BUMP_WRECK)
        settle('you', 'wreck') // the bot is a wreck: same rule as the player
      else if (s.finished) settle('bot', 'finish')
    }, STEP_MS)
    live.current = { room: match.room, settle, bump: bot.bump }
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one timer per race: the room, the level and the end decide
  }, [room, botLevel, finished, dispatch])

  return {
    start: level => {
      const now = Date.now()
      dispatch({
        type: 'server',
        msg: {
          t: 'start',
          room: `${BOT_ID_PREFIX}${now}`,
          seed: randomSeed(),
          startAt: now + START_DELAY_MS,
          slot: 0,
          opponent: makeBotPlayer(level)
        }
      })
    },
    handleRace: msg => {
      const race = live.current
      if (!race) return !!botLevel && !finished // a bot race between two ticks of the effect: drop, never to the socket
      if (msg.t === 'finish') race.settle('you', 'finish')
      else if (msg.t === 'hit' && !msg.rear)
        race.bump() // side by side counts for both; the car in front did nothing wrong
      else if (msg.t === 'forfeit') race.settle('bot', msg.wreck ? 'wreck' : 'forfeit')
      return true
    }
  }
}
