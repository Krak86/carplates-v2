import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import RaceCarThumb from '@/components/game/RaceCarThumb'
import RacePlayerBadge from '@/components/game/RacePlayerBadge'
import RaceResultCard from '@/components/game/RaceResultCard'
import { carLook, matchPhase, GO_MS } from '@/components/game/race-lobby.helpers'
import type { RaceLobby } from '@/components/game/use-race-lobby-actions'
import { useRacerLang } from '@/components/game/use-racer-lang'
import { useNow } from '@/hooks/useNow'
import { racerDisplayName } from '@/lib/racer/names'
import type { CarBody } from '@/lib/racer/config'

type Props = {
  lobby: RaceLobby
  /** The viewer's own car (the lobby only knows the one last sent). */
  car: { body: CarBody; color: string }
  /** Collisions so far, for the results card. */
  bumps: number
  /** Metres ahead of the opponent (negative = behind); null before the first update. */
  gap: number | null
}

/** On top of the race canvas: the VS splash, the 3-2-1 and GO from the server's green light, and the results card at the end. */
export default function RaceMatchOverlay({ lobby, car, bumps, gap }: Props): ReactNode {
  const { t } = useTranslation()
  const lang = useRacerLang()
  const { match, result, you } = lobby.state
  // 100 ms ticks only while the show runs; after GO the clock stops (the stage keys this component by room, so a rematch starts over)
  const greenAt = match?.greenAt ?? 0
  const [over, setOver] = useState((): boolean => Date.now() > greenAt + GO_MS)
  useEffect(() => {
    const timer = setTimeout(() => setOver(true), Math.max(0, greenAt + GO_MS - Date.now()))
    return () => clearTimeout(timer)
  }, [greenAt])
  const now = useNow(!over, 100)
  if (!match || !you) return null

  if (result) return <RaceResultCard lobby={lobby} bumps={bumps} />

  // once `over` the clock has stopped, and its last tick may still be inside the GO window: the flag decides, not the stale `now`
  const phase = over ? ({ kind: 'race' } as const) : matchPhase(match.greenAt, now)
  if (phase.kind === 'race')
    return (
      <>
        {gap !== null && (
          <div
            role="status"
            className="pointer-events-none absolute inset-x-0 top-14 text-center font-mono text-sm font-bold text-white [text-shadow:0_1px_3px_#000]"
          >
            {gap >= 0 ? t('raceVs.gap.ahead', { m: gap }) : t('raceVs.gap.behind', { m: -gap })}
          </div>
        )}
        <button
          type="button"
          onClick={() => lobby.sendRace({ t: 'forfeit' })}
          title={t('raceVs.leaveRaceHint')}
          className="absolute right-2 bottom-2 cursor-pointer rounded-full bg-black/55 px-3 py-0.5 text-xs text-white hover:bg-red-700/80"
        >
          {t('raceVs.leaveRace')}
        </button>
      </>
    )

  if (phase.kind === 'splash') {
    const theirs = carLook(match.opponent.car)
    return (
      <div
        role="status"
        aria-label={t('raceVs.vsAria', { name: racerDisplayName(match.opponent.name, lang) })}
        className="absolute inset-0 grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-black/80 p-3 text-white"
      >
        <div className="flex min-w-0 flex-col items-center gap-2">
          <RaceCarThumb body={car.body} color={car.color} className="h-20 w-full max-w-40 sm:h-32" />
          <RacePlayerBadge player={you} className="max-w-full" />
        </div>
        <div aria-hidden className="text-4xl font-black text-red-500 italic sm:text-6xl">
          {t('raceVs.vs')}
        </div>
        <div className="flex min-w-0 flex-col items-center gap-2">
          <RaceCarThumb body={theirs.body} color={theirs.color} className="h-20 w-full max-w-40 sm:h-32" />
          <RacePlayerBadge player={match.opponent} className="max-w-full" />
        </div>
      </div>
    )
  }

  const text = phase.kind === 'go' ? t('raceVs.go') : String(phase.n)
  return (
    <div
      role="status"
      aria-label={phase.kind === 'go' ? t('raceVs.go') : t('raceVs.countdown', { n: phase.n })}
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <span
        aria-hidden
        className={`text-8xl font-black italic [text-shadow:0_4px_12px_#000] sm:text-9xl ${phase.kind === 'go' ? 'text-green-400' : 'text-white'}`}
      >
        {text}
      </span>
    </div>
  )
}
