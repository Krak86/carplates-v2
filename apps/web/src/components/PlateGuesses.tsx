import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { denormalizePlate, guessPlates, normalizePlate, type SpeechLang } from '@carplates/shared'

type Props = {
  /** The query that found nothing. */
  value: string
  className?: string
}

/** "Did you mean" links for a query that looks like a dictated or mistyped plate. */
export default function PlateGuesses({ value, className }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const lang: SpeechLang = i18n.language === 'ru' || i18n.language === 'en' ? i18n.language : 'ua'
  const plates = guessPlates(value, lang).filter(plate => plate !== normalizePlate(value))
  if (plates.length === 0) return null

  return (
    <p className={className}>
      {t('result.plateGuess')}{' '}
      {plates.map(plate => (
        <Link
          key={plate}
          viewTransition
          to={`/${denormalizePlate(plate)}`}
          className="mr-3 font-semibold text-[var(--color-primary)] underline hover:no-underline"
        >
          {plate}
        </Link>
      ))}
    </p>
  )
}
