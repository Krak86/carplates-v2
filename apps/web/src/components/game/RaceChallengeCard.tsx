import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { RacePlayer } from '@carplates/shared'

import RacePlayerBadge from '@/components/game/RacePlayerBadge'
import { useNow } from '@/hooks/useNow'
import { racerDisplayName } from '@/lib/racer/names'

import { secondsLeft } from './race-lobby.helpers'
import { useRacerLang } from './use-racer-lang'

type Props = {
  challenger: RacePlayer
  expiresAt: number
  onAccept: () => void
  onDecline: () => void
}

/** "<name> challenges you": Accept / Decline with the countdown (the server declines it for us at 0). */
export default function RaceChallengeCard({ challenger, expiresAt, onAccept, onDecline }: Props): ReactNode {
  const { t } = useTranslation()
  const lang = useRacerLang()
  const left = secondsLeft(expiresAt, useNow(true))
  return (
    <div
      role="alertdialog"
      aria-label={t('raceVs.incoming', { name: racerDisplayName(challenger.name, lang) })}
      className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-[var(--color-primary)] bg-[var(--color-surface)] p-3 shadow-lg"
    >
      <RacePlayerBadge player={challenger} className="min-w-40 flex-1" />
      <span className="text-sm">{t('raceVs.incomingText')}</span>
      <span className="font-mono text-lg font-bold tabular-nums" aria-label={t('raceVs.secondsLeft', { n: left })}>
        {left}
      </span>
      <button
        type="button"
        onClick={onAccept}
        className="cursor-pointer rounded-full bg-[var(--color-primary)] px-4 py-1 font-semibold text-[var(--color-primary-fg)]"
      >
        {t('raceVs.accept')}
      </button>
      <button
        type="button"
        onClick={onDecline}
        className="cursor-pointer rounded-full border border-[var(--color-border)] px-4 py-1 hover:border-[var(--color-primary)]"
      >
        {t('raceVs.decline')}
      </button>
    </div>
  )
}
