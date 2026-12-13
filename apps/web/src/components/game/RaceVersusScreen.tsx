import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import RaceCarGrid from '@/components/game/RaceCarGrid'
import RaceBotPanel from '@/components/game/RaceBotPanel'
import RaceCarThumb from '@/components/game/RaceCarThumb'
import RaceChallengeCard from '@/components/game/RaceChallengeCard'
import RaceIdleCard from '@/components/game/RaceIdleCard'
import RaceLobbyList from '@/components/game/RaceLobbyList'
import RaceLobbyNotice from '@/components/game/RaceLobbyNotice'
import RacePlayerBadge from '@/components/game/RacePlayerBadge'
import { carLook, sortedPlayers, toRaceCar } from '@/components/game/race-lobby.helpers'
import type { RaceLobby } from '@/components/game/use-race-lobby-actions'
import { useRacerLang } from '@/components/game/use-racer-lang'
import { racerDisplayName } from '@/lib/racer/names'
import type { CarBody, RacerConfig } from '@/lib/racer/config'
import type { CarPreset } from '@/lib/racer/presets'

type Props = {
  lobby: RaceLobby
  config: Pick<RacerConfig, 'body' | 'color'>
  onPick: (body: CarBody, preset: CarPreset) => void
  onPaint: (color: string) => void
  onRandomCar: () => void
  /** Leaves the lobby and returns to the intro. */
  onBack: () => void
  /** Joins again after the connection ended. */
  onRetry: () => void
}

/**
 * The versus screen: your car and name on the left, the opponent slot on the right (empty until a challenge is accepted),
 * the car tiles and paint row below, and the online players next to them. After a match is made it stays up (with both cars)
 * while the engine loads; the race itself is `RaceGameStage` + `RaceMatchOverlay`.
 */
export default function RaceVersusScreen({
  lobby,
  config,
  onPick,
  onPaint,
  onRandomCar,
  onBack,
  onRetry
}: Props): ReactNode {
  const { t } = useTranslation()
  const lang = useRacerLang()
  const { state, setCar } = lobby
  const { you, match, outgoing } = state
  const online = state.connection === 'online'
  const youCar = you?.car

  // the car (shown to the others) follows the tiles and the paint row
  useEffect(() => {
    if (!online || !youCar) return
    if (youCar.body === config.body && youCar.color === config.color) return
    setCar(toRaceCar(config))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `setCar` only reads refs
  }, [online, youCar?.body, youCar?.color, config.body, config.color])

  if (state.connection === 'closed') {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-8 text-center">
        <div aria-hidden className="text-5xl">
          🔌
        </div>
        <p role="alert">{t(`raceVs.closed.${state.closedBecause ?? 'lost'}`)}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer rounded-full bg-[var(--color-primary)] px-5 py-2 font-semibold text-[var(--color-primary-fg)]"
          >
            {t('raceVs.retry')}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="cursor-pointer rounded-full border border-[var(--color-border)] px-5 py-2 hover:border-[var(--color-primary)]"
          >
            {t('raceVs.back')}
          </button>
        </div>
      </div>
    )
  }

  if (!you) {
    return (
      <div className="flex flex-col items-center gap-3 py-10">
        <p role="status" className="text-center text-[var(--color-muted)]">
          {t('raceVs.connecting')}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="cursor-pointer rounded-full border border-[var(--color-border)] px-4 py-1 hover:border-[var(--color-primary)]"
        >
          {t('raceVs.back')}
        </button>
      </div>
    )
  }

  const mine = { body: config.body, color: config.color }
  const theirs = match ? carLook(match.opponent.car) : null
  const waitingFor = outgoing ? state.players.find(p => p.id === outgoing.to) : undefined
  const players = sortedPlayers(state.players, you.id)
  const count = Math.max(state.players.length, 1)

  return (
    <div className="space-y-4">
      {state.connection === 'reconnecting' && (
        <p role="status" className="rounded-lg bg-amber-500/20 px-3 py-2 text-sm">
          {t('raceVs.reconnecting')}
        </p>
      )}

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
        <div className="flex min-w-0 flex-col items-center gap-2">
          <span className="rounded bg-[var(--color-primary)] px-2 text-xs font-bold text-[var(--color-primary-fg)]">
            {t('raceVs.p1')}
          </span>
          <RaceCarThumb body={mine.body} color={mine.color} className="h-24 w-full max-w-48 sm:h-32" />
          <RacePlayerBadge player={you} large className="max-w-full" />
          <button
            type="button"
            onClick={lobby.reroll}
            title={t('raceVs.newNameHint')}
            className="cursor-pointer rounded-full border border-[var(--color-border)] px-3 py-0.5 text-sm hover:border-[var(--color-primary)]"
          >
            <span aria-hidden>🎲</span> {t('raceVs.newName')}
          </button>
        </div>

        <div aria-hidden className="text-3xl font-black text-red-600 italic sm:text-5xl">
          {t('raceVs.vs')}
        </div>

        <div className="flex min-w-0 flex-col items-center gap-2">
          {match && theirs ? (
            <>
              <span className="rounded bg-red-600 px-2 text-xs font-bold text-white">{t('raceVs.p2')}</span>
              <RaceCarThumb body={theirs.body} color={theirs.color} className="h-24 w-full max-w-48 sm:h-32" />
              <RacePlayerBadge player={match.opponent} large className="max-w-full" />
              <p role="status" className="text-center text-sm">
                {t('raceVs.matched', { name: racerDisplayName(match.opponent.name, lang) })}
              </p>
            </>
          ) : waitingFor ? (
            <>
              <span className="rounded bg-red-600 px-2 text-xs font-bold text-white">{t('raceVs.p2')}</span>
              <RaceCarThumb
                body={carLook(waitingFor.car).body}
                color={carLook(waitingFor.car).color}
                className="h-24 w-full max-w-48 opacity-70 sm:h-32"
              />
              <RacePlayerBadge player={waitingFor} large className="max-w-full opacity-70" />
              <p role="status" className="animate-pulse text-center text-sm text-[var(--color-muted)]">
                {t('raceVs.waiting', { name: racerDisplayName(waitingFor.name, lang) })}
              </p>
            </>
          ) : (
            <>
              <span aria-hidden className="invisible rounded px-2 text-xs font-bold">
                {t('raceVs.p2')}
              </span>
              <RaceCarThumb
                body={mine.body}
                color={mine.color}
                className="h-24 w-full max-w-48 opacity-25 brightness-0 sm:h-32 dark:invert"
              />
              <span className="flex min-w-0 flex-col items-center gap-2 text-center">
                <span
                  aria-hidden
                  className="flex size-24 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[var(--color-border)] text-4xl text-[var(--color-muted)]"
                >
                  ?
                </span>
                <span className="font-semibold text-[var(--color-muted)]">{t('raceVs.chooseOpponent')}</span>
              </span>
              <span aria-hidden className="invisible rounded-full border px-3 py-0.5 text-sm">
                {t('raceVs.newName')}
              </span>
            </>
          )}
        </div>
      </div>

      {state.idleKickAt !== null && <RaceIdleCard kickAt={state.idleKickAt} onHere={lobby.here} />}

      {state.incoming.map(challenge => {
        const challenger = state.players.find(p => p.id === challenge.from)
        if (!challenger) return null
        return (
          <RaceChallengeCard
            key={challenge.id}
            challenger={challenger}
            expiresAt={challenge.expiresAt}
            onAccept={() => lobby.accept(challenge.id)}
            onDecline={() => lobby.decline(challenge.id)}
          />
        )
      })}

      {state.notice && <RaceLobbyNotice notice={state.notice} onDismiss={lobby.dismissNotice} />}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <RaceCarGrid car={mine} opponent={theirs} onPick={onPick} onPaint={onPaint} onRandom={onRandomCar} />
        <div className="flex min-w-0 flex-col gap-4">
          <RaceBotPanel onPractice={lobby.practice} disabled={!!outgoing || !!match} lonely={players.length === 0} />
          <RaceLobbyList
            players={players}
            online={count}
            max={state.max}
            challengedId={outgoing?.to ?? null}
            canChallenge={!outgoing && !match}
            onChallenge={lobby.challenge}
            onCancel={() => outgoing && lobby.cancel(outgoing.id)}
            rttMs={state.rttMs}
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="cursor-pointer rounded-full border border-[var(--color-border)] px-4 py-1 hover:border-[var(--color-primary)]"
        >
          {t('raceVs.back')}
        </button>
        {match && <p className="text-sm text-[var(--color-muted)]">{t('raceVs.loadingTrack')}</p>}
      </div>
    </div>
  )
}
