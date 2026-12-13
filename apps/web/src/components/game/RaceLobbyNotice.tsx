import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { racerDisplayName } from '@/lib/racer/names'

import type { LobbyNotice } from './race-lobby.types'
import { useRacerLang } from './use-racer-lang'

type Props = {
  notice: LobbyNotice
  onDismiss: () => void
}

/** "<name> declined", "did not answer", or why a request was refused. */
export default function RaceLobbyNotice({ notice, onDismiss }: Props): ReactNode {
  const { t } = useTranslation()
  const lang = useRacerLang()
  const text =
    notice.kind === 'error'
      ? t(`raceVs.error.${notice.code}`)
      : t(`raceVs.ended.${notice.reason}`, { name: notice.to ? racerDisplayName(notice.to.name, lang) : '…' })
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
    >
      <span className="min-w-0 flex-1">{text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('raceVs.dismiss')}
        className="shrink-0 cursor-pointer text-[var(--color-muted)] hover:text-[var(--color-fg)]"
      >
        ✕
      </button>
    </div>
  )
}
