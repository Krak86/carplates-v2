import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import RaceCarThumb from '@/components/game/RaceCarThumb'
import { CAR_BODIES, type CarBody } from '@/lib/racer/config'
import { CAR_PRESETS, type CarPreset } from '@/lib/racer/presets'

import { PAINTS } from './race-lobby.helpers'

type Props = {
  /** The player's car (P1 frame) and the opponent's (P2 frame, once matched). */
  car: { body: CarBody; color: string }
  opponent: { body: CarBody; color: string } | null
  onPick: (body: CarBody, preset: CarPreset) => void
  onPaint: (color: string) => void
  onRandom: () => void
}

// Examples of one body in the same paint look identical: one tile per look.
const TILES = CAR_BODIES.flatMap(body =>
  CAR_PRESETS[body]
    .filter((preset, i, list) => list.findIndex(x => x.color === preset.color) === i)
    .map(preset => ({ body, preset }))
)

const firstMatch = (a: { body: CarBody; color: string }): number => TILES.findIndex(x => same(a, x.body, x.preset))

const same = (a: { body: CarBody; color: string }, body: CarBody, preset: CarPreset): boolean =>
  a.body === body && a.color.toLowerCase() === preset.color.toLowerCase()

/** The car tiles (every body of the game in its example paints), the paint row and the dice. */
export default function RaceCarGrid({ car, opponent, onPick, onPaint, onRandom }: Props): ReactNode {
  const { t } = useTranslation()
  const mineIndex = firstMatch(car)
  const theirsIndex = opponent ? firstMatch(opponent) : -1
  return (
    <section aria-label={t('raceVs.pickCar')} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{t('raceVs.pickCar')}</h3>
        <button
          type="button"
          onClick={onRandom}
          className="ml-auto cursor-pointer rounded-full border border-[var(--color-border)] px-3 py-0.5 text-sm hover:border-[var(--color-primary)]"
        >
          <span aria-hidden>🎲</span> {t('raceVs.randomCar')}
        </button>
      </div>

      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {TILES.map(({ body, preset }, index) => {
          const mine = index === mineIndex
          const theirs = index === theirsIndex
          return (
            <li key={`${body}-${preset.label}`} className="relative">
              <button
                type="button"
                onClick={() => onPick(body, preset)}
                aria-pressed={mine}
                title={preset.label}
                aria-label={preset.label}
                className={`block w-full cursor-pointer rounded-lg border-2 bg-[var(--color-surface)] p-1 ${mine ? 'border-[var(--color-primary)]' : 'border-[var(--color-border)] hover:border-[var(--color-primary)]'}`}
              >
                <RaceCarThumb body={body} color={preset.color} className="h-14 w-full" />
              </button>
              {mine && (
                <span className="pointer-events-none absolute top-1 left-1 rounded bg-[var(--color-primary)] px-1 text-[0.65rem] font-bold text-[var(--color-primary-fg)]">
                  {t('raceVs.p1')}
                </span>
              )}
              {theirs && (
                <span className="pointer-events-none absolute top-1 right-1 rounded bg-red-600 px-1 text-[0.65rem] font-bold text-white">
                  {t('raceVs.p2')}
                </span>
              )}
            </li>
          )
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('raceVs.paint')}>
        <span className="text-sm text-[var(--color-muted)]">{t('raceVs.paint')}</span>
        {PAINTS.map(paint => (
          <button
            key={paint}
            type="button"
            onClick={() => onPaint(paint)}
            aria-pressed={car.color.toLowerCase() === paint}
            aria-label={`${t('raceVs.paint')} ${paint}`}
            style={{ backgroundColor: paint }}
            className={`size-7 cursor-pointer rounded-full border-2 ${car.color.toLowerCase() === paint ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]' : 'border-[var(--color-border)]'}`}
          />
        ))}
      </div>
    </section>
  )
}
