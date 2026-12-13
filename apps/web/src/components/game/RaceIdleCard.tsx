import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '@/hooks/useNow'

type Props = {
  /** Server time the player is disconnected at. */
  kickAt: number
  onHere: () => void
}

/** "Still here?" after minutes without any action; no answer and the server drops the seat. */
export default function RaceIdleCard({ kickAt, onHere }: Props): ReactNode {
  const { t } = useTranslation()
  const left = Math.max(0, Math.min(60, Math.ceil((kickAt - useNow(true)) / 1000)))
  return (
    <div
      role="alertdialog"
      aria-label={t('raceVs.idleTitle')}
      className="rounded-xl border-2 border-amber-500 bg-[var(--color-surface)] p-3 text-center shadow-lg"
    >
      <p className="font-semibold">{t('raceVs.idleTitle')}</p>
      <p className="text-sm text-[var(--color-muted)]">{t('raceVs.idleText', { n: left })}</p>
      <button
        type="button"
        autoFocus
        onClick={onHere}
        className="mt-2 cursor-pointer rounded-full bg-[var(--color-primary)] px-4 py-1 font-semibold text-[var(--color-primary-fg)]"
      >
        {t('raceVs.idleHere')}
      </button>
    </div>
  )
}
