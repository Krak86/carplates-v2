import { useEffect, useState } from 'react'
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
import { parseFunCardsParams, prefillFromLookup } from './helpers'
import type { RenderInput } from './render'
import { decodeShare } from './share'
import { DOC_KINDS } from './types'
import { useFunCardActions } from './use-fun-card-actions'
import { useLookupPrefill } from './use-lookup-prefill'
import { usePhotoActions } from './use-photo-actions'

// Lazy-loaded (see App.tsx). A just-for-fun novelty generator: the watermark is part of every render and export.
export default function FunCardsRoute(): ReactNode {
  const { t } = useTranslation()
  const [search, setSearch] = useSearchParams()
  const params = parseFunCardsParams(search)
  const doc = params.doc ?? null
  const actions = useFunCardActions(doc, params.cat)
  // A share link (`c=`): look + text of this document and the chosen avatar. An uploaded photo never travels.
  const shared = decodeShare(params.c)
  const photo = usePhotoActions(actions.style.grayscale, shared?.avatar)
  const drunk = useUiStore(s => s.cardTiltEnabled)

  // A lookup (?plate= / ?vin=) fills the vehicle fields of every document once; person fields stay random.
  const lookup = useLookupPrefill(params)
  const [appliedKey, setAppliedKey] = useState('')
  if (lookup.status === 'ready' && lookup.key !== appliedKey) {
    setAppliedKey(lookup.key)
    for (const kind of DOC_KINDS) actions.merge(kind, prefillFromLookup(kind, lookup.source))
  }
  const [appliedShare, setAppliedShare] = useState('')
  if (doc && shared && params.c && params.c !== appliedShare) {
    setAppliedShare(params.c)
    actions.applyShared(doc, shared)
  }
  // Once applied, drop `c` from the address so the recipient's own edits survive a reload.
  useEffect(() => {
    if (!appliedShare || params.c !== appliedShare) return
    setSearch(
      prev => {
        const next = new URLSearchParams(prev)
        next.delete('c')
        return next
      },
      { replace: true }
    )
  }, [appliedShare, params.c, setSearch])
  const loading = lookup.status === 'loading' || (lookup.status === 'ready' && lookup.key !== appliedKey)
  const carry = params.plate ? `&plate=${params.plate}` : params.vin ? `&vin=${params.vin}` : ''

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
              to={`/fun-cards?doc=${kind}${carry}`}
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
          <div className="flex flex-col gap-3 lg:sticky lg:top-20 lg:self-start">
            {loading ? (
              <div
                role="status"
                aria-label={t('funCards.prefill.loading')}
                className="aspect-[1.586] w-full animate-pulse rounded-2xl bg-border"
              />
            ) : (
              <>
                <FunCardCanvas input={input} photo={photo.photo} drunk={drunk} />
                <FunCardExport input={input} photo={photo.photo} avatar={photo.avatarId} />
              </>
            )}
            {lookup.status === 'ready' && (
              <p className="text-center text-xs text-[var(--color-muted)]">{t('funCards.prefill.done')}</p>
            )}
            {lookup.status === 'missed' && (
              <p role="status" className="text-center text-xs text-[var(--color-muted)]">
                {t(lookup.offline ? 'funCards.prefill.offline' : 'funCards.prefill.missed')}
              </p>
            )}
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
