import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import RaceDuelMarkers from '@/components/game/RaceDuelMarkers'
import { TEST_DRIVE_KM, driveProgress } from '@/lib/racer/config'

type Props = {
  /** Kilometres driven so far. */
  km: number
  className?: string
  /** In a race: the opponent's kilometres and the two car colours, drawn as a dot each; `total` is the race distance. */
  duel?: { opponentKm: number; youColor: string; opponentColor: string; total: number }
}

/** The test drive's progress: a line filling up to `TEST_DRIVE_KM`, with the percentage and the kilometres. */
export default function RaceProgress({ km, className, duel }: Props): ReactNode {
  const { t } = useTranslation()
  const total = duel?.total ?? TEST_DRIVE_KM
  const percent = duel ? Math.floor(Math.min(1, km / total) * 100) : Math.floor(driveProgress(km) * 100)

  return (
    <div className={className}>
      <div className="mb-1 flex justify-between text-xs text-[var(--color-muted)]">
        <span>{t('race.progress')}</span>
        <span className="tabular-nums">
          {percent}% · {Math.min(km, total).toFixed(1)} / {total} {t('race.progress.km')}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={t('race.progress')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="relative h-2 rounded-full bg-[var(--color-border)]"
      >
        <div className="h-full rounded-full bg-[var(--color-primary)]" style={{ width: `${percent}%` }} />
        {duel && (
          <RaceDuelMarkers
            you={{ km, color: duel.youColor }}
            opponent={{ km: duel.opponentKm, color: duel.opponentColor }}
            total={total}
          />
        )}
      </div>
    </div>
  )
}
