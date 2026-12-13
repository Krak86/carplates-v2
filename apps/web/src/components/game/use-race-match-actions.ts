import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

import type { Racer } from '@/lib/racer/engine'

import { racerDisplayName } from '@/lib/racer/names'

import { carLook } from './race-lobby.helpers'
import type { RaceLobby } from './use-race-lobby-actions'
import { useRacerLang } from './use-racer-lang'

/**
 * Connects the running engine to the race server: a `start` message puts the engine into a match (the shared seed, the green
 * light, the opponent's car) and routes what the engine sends (state, bumps, finish, forfeit) to the socket and what the
 * opponent sends (state, bumps) back into the engine, without a React render per update. The `result` ends it.
 * Declared after the effect that creates the racer, so on the render that mounts the canvas the racer already exists.
 */
export function useRaceMatchActions(
  lobby: RaceLobby,
  racerRef: RefObject<Racer | null>,
  engine: unknown,
  canvas: HTMLCanvasElement | null
): void {
  const { match, result } = lobby.state
  const lang = useRacerLang()
  const lobbyRef = useRef(lobby)
  const langRef = useRef(lang)
  useEffect(() => {
    lobbyRef.current = lobby
    langRef.current = lang
  })

  const room = match?.room
  useEffect(() => {
    const racer = racerRef.current
    const current = lobbyRef.current.state.match
    if (!racer || !current || current.room !== room) return
    const send = (msg: Parameters<RaceLobby['sendRace']>[0]): void => lobbyRef.current.sendRace(msg)
    racer.setMatch(current.seed, {
      slot: current.slot,
      opponent: { ...carLook(current.opponent.car), name: racerDisplayName(current.opponent.name, langRef.current) },
      resume: current.resume,
      greenAt: current.greenAt,
      finishKm: current.finishKm,
      link: {
        state: s => send({ t: 'state', z: s.z, x: s.x, speed: s.speed }),
        hit: h => send({ t: 'hit', id: h.id, side: h.side, rear: h.rear }),
        finish: () => send({ t: 'finish' }),
        forfeit: wreck => send(wreck ? { t: 'forfeit', wreck: true } : { t: 'forfeit' })
      }
    })
    return lobbyRef.current.onRaceEvent(event => {
      if (event.t === 'opp-state')
        // `at` is server time: bring it to this device's clock for the extrapolation
        racer.oppState({ z: event.z, x: event.x, speed: event.speed }, event.at - lobbyRef.current.clockOffset())
      else racer.oppHit({ id: event.id, side: event.side, rear: event.rear })
    })
  }, [room, engine, canvas, racerRef])

  // the race is decided (or the connection was lost): the car coasts to a halt, nothing more is sent
  useEffect(() => {
    if (result) racerRef.current?.endMatch()
  }, [result, racerRef])
}
