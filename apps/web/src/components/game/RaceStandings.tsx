import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import RaceCarThumb from '@/components/game/RaceCarThumb'
import { carLook } from '@/components/game/race-lobby.helpers'
import type { RaceMatch } from '@/components/game/race-lobby.types'
import { useRacerLang } from '@/components/game/use-racer-lang'
import { BUMP_WARNING, BUMP_WRECK, type CarBody } from '@/lib/racer/config'
import { racerDisplayName } from '@/lib/racer/names'
import type { RacePlayer } from '@carplates/shared'

type Props = {
  you: RacePlayer
  /** The viewer's own car (the lobby only knows the one last sent). */
  car: { body: CarBody; color: string }
  opponent: RaceMatch['opponent']
  /** Metres ahead of the opponent (negative = behind); null before the first update. */
  gap: number | null
  /** Each car's damage so far; the opponent's is null until its first report. */
  bumps: number
  oppBumps: number | null
}

type Row = { id: string; name: string; you: boolean; look: { body: CarBody; color: string }; bumps: number | null }

/** Who is first and who is second right now, with each racer's car and a "you" tag, so the real opponent is told from the traffic. */
export default function RaceStandings({ you, car, opponent, gap, bumps, oppBumps }: Props): ReactNode {
  const { t } = useTranslation()
  const lang = useRacerLang()
  const mine: Row = { id: you.id, name: racerDisplayName(you.name, lang), you: true, look: car, bumps }
  const theirs: Row = {
    id: opponent.id,
    name: racerDisplayName(opponent.name, lang),
    you: false,
    look: carLook(opponent.car),
    bumps: oppBumps
  }
  const rows = gap === null || gap >= 0 ? [mine, theirs] : [theirs, mine]

  return (
    <div
      role="status"
      aria-label={t('raceVs.standings')}
      className="pointer-events-none absolute top-24 left-3 w-44 max-w-[40%] rounded-lg bg-black/65 p-1.5 text-xs text-white shadow-lg"
    >
      <ol className="flex flex-col gap-1">
        {rows.map((row, i) => (
          <li
            key={row.id}
            className={`flex items-center gap-1.5 rounded-md px-1.5 py-0.5 ${row.you ? 'bg-white/25 font-bold' : ''}`}
          >
            <span className="w-6 shrink-0 font-mono font-bold tabular-nums">{t(`raceVs.place.${i + 1}`)}</span>
            <RaceCarThumb body={row.look.body} color={row.look.color} className="h-5 w-8 shrink-0" />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{row.name}</span>
            {row.bumps !== null && (
              <span
                title={t('race.hud.bumps')}
                className={`shrink-0 font-mono tabular-nums ${row.bumps >= BUMP_WARNING ? 'text-red-400' : ''}`}
              >
                💥{row.bumps}/{BUMP_WRECK}
              </span>
            )}
            {row.you && (
              <span className="shrink-0 rounded bg-white px-1 text-[10px] font-bold text-black uppercase">
                {t('raceVs.you')}
              </span>
            )}
          </li>
        ))}
      </ol>
      {gap !== null && (
        <div className="mt-1 text-center font-mono font-bold tabular-nums">
          {gap >= 0 ? t('raceVs.gap.ahead', { m: gap }) : t('raceVs.gap.behind', { m: -gap })}
        </div>
      )}
    </div>
  )
}
