import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { RacePlayer } from '@carplates/shared'

import RaceCarThumb from '@/components/game/RaceCarThumb'
import RaceInviteButton from '@/components/game/RaceInviteButton'
import RacePlayerBadge from '@/components/game/RacePlayerBadge'

import { carLook, connectionQuality } from './race-lobby.helpers'
import { useRacerLang } from './use-racer-lang'
import { racerDisplayName } from '@/lib/racer/names'

type Props = {
  /** Everybody but the viewer, free players first. */
  players: RacePlayer[]
  /** Connected players including the viewer, and the lobby limit. */
  online: number
  max: number
  /** The player the viewer has challenged, if any: one outgoing challenge at a time. */
  challengedId: string | null
  /** False while a challenge is out or a race is matched. */
  canChallenge: boolean
  onChallenge: (id: string) => void
  onCancel: () => void
  /** Median round trip to the server (ms), null until measured. */
  rttMs: number | null
}

/** The online players: portrait, nickname, car, status, and a Challenge button for the free ones. */
export default function RaceLobbyList({
  players,
  online,
  max,
  challengedId,
  canChallenge,
  onChallenge,
  onCancel,
  rttMs
}: Props): ReactNode {
  const { t } = useTranslation()
  const lang = useRacerLang()
  const quality = connectionQuality(rttMs)
  return (
    <section aria-label={t('raceVs.online', { n: online, max })} className="flex min-h-0 flex-col gap-2">
      <h3 className="font-semibold" aria-live="polite">
        {t('raceVs.online', { n: online, max })}
      </h3>
      {quality && (
        <p
          className={`text-xs ${quality === 'poor' ? 'text-[var(--color-danger,#c4161c)]' : 'text-[var(--color-muted)]'}`}
        >
          {t(`raceVs.net.${quality}`, { ms: rttMs })}
        </p>
      )}
      <RaceInviteButton />
      {players.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--color-border)] p-3 text-sm text-[var(--color-muted)]">
          {t('raceVs.empty')}
        </p>
      ) : (
        <ul className="max-h-96 divide-y divide-[var(--color-border)] overflow-y-auto rounded-lg border border-[var(--color-border)]">
          {players.map(player => {
            const { body, color } = carLook(player.car)
            const busy = player.status === 'racing'
            return (
              <li
                key={player.id}
                className={`flex flex-wrap items-center gap-x-2 gap-y-1 p-2 ${busy ? 'opacity-50' : ''}`}
              >
                <RacePlayerBadge player={player} className="min-w-40 flex-1 lg:basis-full" />
                <RaceCarThumb body={body} color={color} className="h-8 w-12 shrink-0" />
                <span className="min-w-0 flex-1 text-xs text-[var(--color-muted)] lg:text-sm">
                  {t(`raceVs.status.${player.status}`)}
                </span>
                {challengedId === player.id ? (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="shrink-0 cursor-pointer rounded-full border border-[var(--color-border)] px-3 py-0.5 text-sm hover:border-[var(--color-primary)]"
                  >
                    {t('raceVs.withdraw')}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canChallenge || player.status !== 'free'}
                    onClick={() => onChallenge(player.id)}
                    aria-label={t('raceVs.challengeName', { name: racerDisplayName(player.name, lang) })}
                    className="shrink-0 cursor-pointer rounded-full bg-[var(--color-primary)] px-3 py-0.5 text-sm font-semibold text-[var(--color-primary-fg)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {t('raceVs.challenge')}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
