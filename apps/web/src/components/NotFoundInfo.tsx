import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { isShortSeriesPlate, isSovietPlate, isUaPlate, normalizePlate } from '@carplates/shared'

import AskAssistantLink from '@/components/chat/AskAssistantLink'
import FavoriteButton from '@/components/FavoriteButton'
import NotFoundWhy from '@/components/NotFoundWhy'
import OtherSourcesFound from '@/components/OtherSourcesFound'
import PlateGuesses from '@/components/PlateGuesses'
import RiaCheckLink from '@/components/RiaCheckLink'
import { PLATES_PATH } from '@/routes/read/links'

type Props = {
  value: string
  /** An attached photo already fills the hero slot. */
  hasAttachedPhoto?: boolean
}

/** What we can still say about a plate with no registry match: its normalized form, region, and why it may be missing. */
export default function NotFoundInfo({ value, hasAttachedPhoto = false }: Props): ReactNode {
  const { t } = useTranslation()
  const plate = normalizePlate(value)
  const isPlate = isUaPlate(value)
  const isSoviet = !isPlate && isSovietPlate(value)

  return (
    <div
      data-scroll-edge
      className="relative w-full max-w-content rounded-md bg-[var(--color-surface)]/20 px-3 py-2 text-left"
    >
      {/* Saved without a registry match, so it is already in the user's list if a later data update adds it. */}
      <FavoriteButton kind="plate" value={plate} label={null} className="absolute top-1 right-1" />
      <p className="px-10 text-center text-[var(--color-muted)]">{t('result.noResults', { value })}</p>
      <PlateGuesses value={value} className="mt-2 text-center" />

      {/* Old-format plates are the likeliest to be in the wanted lists only, so Soviet shapes are looked up too.
          Its plate line and data list are drawn like the registry card. */}
      {(isPlate || isSoviet || isShortSeriesPlate(value)) && (
        <OtherSourcesFound plate={plate} showPlate={isPlate} hasAttachedPhoto={hasAttachedPhoto} />
      )}

      {isPlate ? (
        <NotFoundWhy />
      ) : (
        <p className="mt-2 text-sm text-[var(--color-muted)]">{t('result.notFound.hintFormat')}</p>
      )}

      {/* The question carries no plate or VIN: the generic wording is what the model can answer without the value. */}
      <AskAssistantLink question={t(isPlate ? 'chat.ask.q.notFound' : 'chat.ask.q.invalid')} className="mt-2" />

      {isSoviet && (
        <p className="mt-2 text-sm">
          {t('result.notFound.hintSoviet')}{' '}
          <Link to={`${PLATES_PATH}#legacy`} className="text-primary">
            {t('nav.readPlates')} →
          </Link>
        </p>
      )}

      {isPlate && <RiaCheckLink kind="plate" value={plate} />}
    </div>
  )
}
