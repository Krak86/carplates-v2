import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import RaceChallengeCard from '@/components/game/RaceChallengeCard'
import RaceLobbyNotice from '@/components/game/RaceLobbyNotice'
import { formatRaceTime, raceOutcome } from '@/components/game/race-lobby.helpers'
import type { RaceLobby } from '@/components/game/use-race-lobby-actions'
import { useRacerLang } from '@/components/game/use-racer-lang'
import { isBotId } from '@/lib/racer/bot'
import { racerDisplayName } from '@/lib/racer/names'

type Props = {
  lobby: RaceLobby
  /** Collisions in this race. */
  bumps: number
}

/** The end of a race: who won and how, your bumps, then Rematch (the other player confirms with their own Accept) or Back to lobby. */
export default function RaceResultCard({ lobby, bumps }: Props): ReactNode {
  const { t } = useTranslation()
  const lang = useRacerLang()
  const { state } = lobby
  const { match, result, you } = state
  if (!match || !result) return null

  const opponent = match.opponent
  const name = racerDisplayName(opponent.name, lang)
  const outcome = raceOutcome(result, you?.id)
  const lost = result.reason === 'disconnect' && result.winner === null // our own connection
  const here = isBotId(opponent.id) || state.players.some(p => p.id === opponent.id)
  const asked = state.incoming.find(c => c.from === opponent.id)
  const waiting = state.outgoing?.to === opponent.id ? state.outgoing : null
  const others = state.incoming.filter(c => c.from !== opponent.id)

  const title = lost
    ? t('raceVs.result.lost')
    : outcome === 'win'
      ? t('raceVs.result.win')
      : outcome === 'lose'
        ? t('raceVs.result.lose', { name })
        : t('raceVs.result.none')
  // why it ended, from the viewer's side
  const why = lost
    ? t('raceVs.result.lostText')
    : result.reason === 'finish'
      ? result.timeMs !== null
        ? t('raceVs.result.time', { time: formatRaceTime(result.timeMs) })
        : null
      : outcome === 'lose'
        ? t(`raceVs.result.you.${result.reason}`, { defaultValue: t('raceVs.result.youDropped') })
        : t(`raceVs.result.reason.${result.reason}`, { name })

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-black/70 p-3">
      <div
        role="alertdialog"
        aria-label={title}
        className="w-full max-w-sm rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-5 text-center text-[var(--color-fg)] shadow-xl"
      >
        <div aria-hidden className="text-5xl">
          {outcome === 'win' ? '🏆' : lost ? '🔌' : outcome === 'lose' ? '🏁' : '⏱️'}
        </div>
        <h3 className="mt-2 text-lg font-bold">{title}</h3>
        {why && <p className="mt-1 text-sm">{why}</p>}
        <p className="mt-1 text-sm text-[var(--color-muted)]">{t('raceVs.result.bumps', { n: bumps })}</p>

        {asked && (
          <div className="mt-3 text-left">
            <RaceChallengeCard
              challenger={opponent}
              expiresAt={asked.expiresAt}
              onAccept={() => lobby.accept(asked.id)}
              onDecline={() => lobby.decline(asked.id)}
            />
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {!lost && !asked && here && (
            <button
              type="button"
              autoFocus
              disabled={!!waiting}
              onClick={() => lobby.challenge(opponent.id)}
              className="cursor-pointer rounded-full bg-[var(--color-primary)] px-5 py-2 font-semibold text-[var(--color-primary-fg)] disabled:cursor-wait disabled:border disabled:border-[var(--color-border)] disabled:bg-[var(--color-surface)] disabled:text-[var(--color-muted)]"
            >
              {waiting ? t('raceVs.rematchWaiting', { name }) : t('raceVs.rematch')}
            </button>
          )}
          {waiting && (
            <button
              type="button"
              onClick={() => lobby.cancel(waiting.id)}
              className="cursor-pointer rounded-full border border-[var(--color-border)] px-4 py-2 hover:border-[var(--color-primary)]"
            >
              {t('raceVs.withdraw')}
            </button>
          )}
          <button
            type="button"
            onClick={lobby.leaveMatch}
            className="cursor-pointer rounded-full border border-[var(--color-border)] px-4 py-2 hover:border-[var(--color-primary)]"
          >
            {t('raceVs.backToLobby')}
          </button>
        </div>
        {!lost && !here && (
          <p className="mt-2 text-xs text-[var(--color-muted)]">{t('raceVs.opponentLeft', { name })}</p>
        )}

        {others.length > 0 && <p className="mt-2 text-xs text-[var(--color-muted)]">{t('raceVs.otherChallenges')}</p>}
        {state.notice && (
          <div className="mt-3 text-left">
            <RaceLobbyNotice notice={state.notice} onDismiss={lobby.dismissNotice} />
          </div>
        )}
      </div>
    </div>
  )
}
