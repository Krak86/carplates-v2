import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SEMANTIC_LANGS, SEMANTIC_MAX_QUERY_LENGTH, SEMANTIC_SOURCES } from '@carplates/shared'
import type { AdminVectorsResponse, SemanticLang, SemanticSource } from '@carplates/shared'

import Card from '@/components/ui/Card'
import Spinner from '@/components/ui/Spinner'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/cn'
import IlikeList from './IlikeList'
import VectorHitsTable from './VectorHitsTable'
import VectorMissesList from './VectorMissesList'
import { canSearch, formatDistance, ilikeChunkIds } from './helpers'
import { useAdminVectorsActions } from './use-admin-vectors-actions'

const CONTROL = 'rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm'

type SummaryProps = { data: AdminVectorsResponse }

/** Announced politely (role="status") each time a new answer arrives. */
function Summary({ data }: SummaryProps): ReactNode {
  const { t } = useTranslation()
  const best = data.hits[0]
  return (
    <p role="status" className="text-sm">
      {t('admin.vectors.summary', {
        n: data.hits.length,
        best: best ? formatDistance(best.distance) : '-',
        cutoff: data.missDistance,
        model: data.model
      })}{' '}
      <strong className={cn(data.wouldMiss ? 'text-red-700 dark:text-red-400' : 'text-green-800 dark:text-green-400')}>
        {data.wouldMiss ? t('admin.vectors.wouldMiss') : t('admin.vectors.wouldHit')}
      </strong>
    </p>
  )
}

export default function AdminVectorsTab(): ReactNode {
  const { t } = useTranslation()
  const { filters, vectors, misses, setQuery, setSearch, setLang, setSource } = useAdminVectorsActions()
  const [draft, setDraft] = useState(filters.q)

  const data = vectors.data
  const body = ((): ReactNode => {
    if (!canSearch(filters.q)) return <p className="text-sm text-[var(--color-muted)]">{t('admin.vectors.hint')}</p>
    if (vectors.isError) {
      const busy = vectors.error instanceof ApiError && vectors.error.status === 503
      return (
        <p role="alert" className="text-red-600 dark:text-red-400">
          {busy ? t('admin.vectors.unavailable') : t('result.error')}
        </p>
      )
    }
    if (!data) return <Spinner />
    return (
      <div className="space-y-4">
        <Summary data={data} />
        {data.hits.length > 0 && (
          <VectorHitsTable hits={data.hits} cutoff={data.missDistance} ilikeIds={ilikeChunkIds(data.ilike)} />
        )}
        <IlikeList hits={data.ilike} vectorIds={new Set(data.hits.map(hit => hit.chunkId))} />
      </div>
    )
  })()

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={e => {
            e.preventDefault()
            setQuery(draft)
          }}
        >
          <input
            type="search"
            value={draft}
            maxLength={SEMANTIC_MAX_QUERY_LENGTH}
            onChange={e => setDraft(e.target.value)}
            placeholder={t('admin.vectors.search')}
            aria-label={t('admin.vectors.search')}
            className={cn(CONTROL, 'w-full sm:w-auto sm:min-w-64 sm:flex-1')}
          />
          <select
            aria-label={t('admin.vectors.lang')}
            value={filters.lang}
            onChange={e => setLang(e.target.value as SemanticLang)}
            className={CONTROL}
          >
            {SEMANTIC_LANGS.map(lang => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
          <select
            aria-label={t('admin.vectors.source')}
            value={filters.source ?? ''}
            onChange={e => setSource(e.target.value as SemanticSource | '')}
            className={CONTROL}
          >
            <option value="">{t('admin.vectors.allSources')}</option>
            {SEMANTIC_SOURCES.map(source => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!canSearch(draft)}
            className="rounded-lg border border-[var(--color-primary)] bg-primary/10 px-3 py-1.5 text-sm font-medium text-[var(--color-primary-text)] disabled:opacity-50"
          >
            {t('admin.vectors.run')}
          </button>
        </form>
      </Card>

      {body}

      <section aria-labelledby="vectors-misses-title" className="space-y-2">
        <h2 id="vectors-misses-title" className="text-base font-semibold">
          {t('admin.vectors.missesTitle')}
        </h2>
        {misses.isError && <p className="text-red-600 dark:text-red-400">{t('result.error')}</p>}
        {misses.data && (
          <VectorMissesList
            misses={misses.data.misses}
            onPick={miss => {
              setDraft(miss.queryNorm)
              setSearch(miss.queryNorm, miss.lang)
            }}
          />
        )}
        {!misses.data && !misses.isError && <Spinner />}
      </section>
      <p className="text-xs text-[var(--color-muted)]">{t('admin.vectors.note')}</p>
    </div>
  )
}
