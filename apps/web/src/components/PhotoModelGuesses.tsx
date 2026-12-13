import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { PhotoModelCar } from '@carplates/shared'

type Props = {
  cars: PhotoModelCar[]
  /** Seconds the guess took; null hides the timing line. */
  secs?: number | null
}

const carPath = (g: { make: string; model: string }): string =>
  `/cars/${encodeURIComponent(g.make)}/${encodeURIComponent(g.model)}`

/** "Looks like" cards for a photo with no readable plate, one per detected car (a guess from the picture, never a firm identification). */
export default function PhotoModelGuesses({ cars, secs = null }: Props): ReactNode {
  const { t } = useTranslation()
  if (cars.length === 0) return null

  return (
    <ul className="flex w-full max-w-content flex-col gap-2">
      {cars.map((car, i) => {
        const [top, ...alternatives] = car.guesses
        if (!top) return null
        return (
          <li
            key={`${car.box.x}-${car.box.y}`}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]/20 px-3 py-2 text-left"
          >
            <p className="text-xs font-medium tracking-wide text-[var(--color-muted)] uppercase">
              {cars.length > 1 ? `${t('recognize.model.car', { n: i + 1 })} - ` : ''}
              {t('recognize.model.title')}
            </p>
            <h3 className="font-medium">
              <Link to={carPath(top)} className="text-primary underline hover:no-underline">
                {top.makeName} {top.modelName}
              </Link>
            </h3>
            {alternatives.length > 0 && (
              <p className="text-sm text-[var(--color-muted)]">
                {t('recognize.model.alt')}:{' '}
                {alternatives.map((g, j) => (
                  <span key={`${g.make}/${g.model}`}>
                    {j > 0 && ', '}
                    <Link to={carPath(g)} className="underline hover:no-underline">
                      {g.makeName} {g.modelName}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            <p className="mt-1 text-xs text-[var(--color-muted)]">{t('recognize.model.caveat')}</p>
            {secs != null && i === 0 && (
              <p className="text-xs text-[var(--color-muted)]">{t('photo.tookModel', { s: secs })}</p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
