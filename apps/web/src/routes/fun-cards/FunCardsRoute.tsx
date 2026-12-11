import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useSearchParams } from 'react-router'

import CardTiltToggle from '@/components/CardTiltToggle'
import Card from '@/components/ui/Card'
import ReadGuideLink from '@/components/ReadGuideLink'
import { cn } from '@/lib/cn'
import { DRIVER_DOCS_PATH } from '@/routes/read/links'
import { useUiStore } from '@/store/ui-store'

import FunCardCanvas from './FunCardCanvas'
import FunCardEditor from './FunCardEditor'
import FunCardExport from './FunCardExport'
import FunCardsHub from './FunCardsHub'
import { parseFunCardsParams } from './helpers'
import type { RenderInput } from './render'
import { DOC_KINDS } from './types'
import { useFunCardActions } from './use-fun-card-actions'
import { usePhotoActions } from './use-photo-actions'

// Lazy-loaded (see App.tsx). A just-for-fun novelty generator: the watermark is part of every render and export.
export default function FunCardsRoute(): ReactNode {
  const { t } = useTranslation()
  const [search] = useSearchParams()
  const params = parseFunCardsParams(search)
  const doc = params.doc ?? null
  const actions = useFunCardActions(doc, params.cat)
  const photo = usePhotoActions(actions.style.grayscale)
  const drunk = useUiStore(s => s.cardTiltEnabled)

  const input: RenderInput | null = doc ? { doc, fields: actions.fields, style: actions.style } : null

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{t('funCards.title')}</h1>
            <p className="mt-1 text-[var(--color-muted)]">{t('funCards.intro')}</p>
          </div>
          {doc && <CardTiltToggle />}
        </div>
        <nav aria-label={t('funCards.docs')} className="mt-3 flex flex-wrap gap-2">
          {DOC_KINDS.map(kind => (
            <NavLink
              key={kind}
              to={`/fun-cards?doc=${kind}`}
              viewTransition
              aria-current={kind === doc ? 'page' : undefined}
              className={cn(
                'rounded-full border px-3 py-1 text-sm transition-colors',
                kind === doc
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 text-[var(--color-primary-text)]'
                  : 'border-[var(--color-border)] hover:border-[var(--color-primary)]'
              )}
            >
              {t(`funCards.doc.${kind}`)}
            </NavLink>
          ))}
        </nav>
        <ReadGuideLink guide={DRIVER_DOCS_PATH} href={doc ? `${DRIVER_DOCS_PATH}#${doc}` : DRIVER_DOCS_PATH} />
      </Card>

      {doc && input ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
            <FunCardCanvas input={input} photo={photo.photo} drunk={drunk} />
            <FunCardExport input={input} photo={photo.photo} />
            <p className="text-center text-xs text-[var(--color-muted)]">{t('funCards.novelty')}</p>
            <p className="text-center text-xs text-[var(--color-muted)]">
              {t(actions.synced ? 'funCards.save.account' : 'funCards.save.guest')}
            </p>
          </div>
          <FunCardEditor doc={doc} actions={actions} photo={photo} />
        </div>
      ) : (
        <FunCardsHub />
      )}
    </div>
  )
}
