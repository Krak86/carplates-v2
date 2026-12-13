import { useEffect, useRef, useState } from 'react'

import type { RacerConfig, RacerHud } from '@/lib/racer/config'
import type { Racer, RacerInput } from '@/lib/racer/engine'
import type { MapView } from '@/lib/racer/minimap'

import type { RaceLobby } from './use-race-lobby-actions'
import { useRaceMatchActions } from './use-race-match-actions'

const LOADED_KEY = 'carplates.racer.loaded'

function readLoaded(): boolean {
  try {
    return localStorage.getItem(LOADED_KEY) === '1'
  } catch {
    return false
  }
}

type Phase = 'intro' | 'loading' | 'playing' | 'error'
type Engine = typeof import('@/lib/racer/engine')

/**
 * The game engine is its own lazy chunk: nothing is fetched until the viewer confirms on the intro screen. The canvas
 * only exists while playing; the racer is created when both the chunk and the canvas are there, applies setting
 * changes live, and is destroyed (RAF + key listeners) when the modal closes.
 */
export function useRaceGameActions(
  config: RacerConfig,
  sound: boolean,
  music: boolean,
  siren: boolean,
  paused: boolean,
  lobby: RaceLobby
) {
  // Once the chunk has been fetched on this device it is in the HTTP cache — the size warning would be noise.
  const [wasLoaded] = useState(readLoaded)
  const [phase, setPhase] = useState<Phase>('intro')
  const [engine, setEngine] = useState<Engine | null>(null)
  const [hud, setHud] = useState<RacerHud | null>(null)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const racerRef = useRef<Racer | null>(null)
  const configRef = useRef(config)
  const soundRef = useRef(sound)
  const musicRef = useRef(music)
  const sirenRef = useRef(siren)
  const pausedRef = useRef(paused)

  useEffect(() => {
    configRef.current = config
    racerRef.current?.setConfig(config)
  }, [config])

  useEffect(() => {
    soundRef.current = sound
    racerRef.current?.setSound(sound)
  }, [sound])

  useEffect(() => {
    musicRef.current = music
    racerRef.current?.setMusic(music)
  }, [music])

  useEffect(() => {
    sirenRef.current = siren
    racerRef.current?.setSiren(siren)
  }, [siren])

  useEffect(() => {
    pausedRef.current = paused
    racerRef.current?.setPaused(paused)
  }, [paused])

  useEffect(() => {
    if (!engine || !canvas) return
    const racer = engine.createRacer(canvas, configRef.current, setHud)
    racer.setSound(soundRef.current)
    racer.setMusic(musicRef.current)
    racer.setSiren(sirenRef.current)
    racer.setPaused(pausedRef.current)
    racerRef.current = racer
    return () => {
      racer.destroy()
      racerRef.current = null
    }
  }, [engine, canvas])

  // a race against another player: after the effect above, so the racer of this render exists
  useRaceMatchActions(lobby, racerRef, engine, canvas)

  const handleStart = (): void => {
    setPhase('loading')
    import('@/lib/racer/engine').then(
      async mod => {
        // the first frame already has the chosen photo backdrop (a failed fetch just keeps the generated one)
        await Promise.all([
          mod.preloadBackdrop(configRef.current.backdrop),
          mod.preloadBrandLogo(configRef.current.brand),
          mod.preloadRegionFlag(configRef.current.region)
        ])
        setEngine(mod)
        try {
          localStorage.setItem(LOADED_KEY, '1')
        } catch {
          // blocked storage: the intro just shows the size note again next time
        }
        setPhase('playing')
      },
      () => setPhase('error')
    )
  }

  /** Back to the intro (single or multiplayer): the canvas goes, which destroys the racer; the engine chunk stays loaded. */
  const handleExit = (): void => {
    setHud(null)
    setPhase('intro')
  }

  const handleRestart = (): void => racerRef.current?.restart()

  const handleInput = (input: Partial<RacerInput>): void => racerRef.current?.setInput(input)

  const handleCamera = (level: number): void => racerRef.current?.setCamera(level)

  const getMap = (): MapView | null => racerRef.current?.getMap() ?? null

  return {
    phase,
    hud,
    wasLoaded,
    handleStart,
    handleRestart,
    handleExit,
    handleInput,
    handleCamera,
    getMap,
    setCanvas
  }
}
