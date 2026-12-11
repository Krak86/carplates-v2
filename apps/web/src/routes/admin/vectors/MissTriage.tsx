import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { MISS_FILTER_LABELS, SEMANTIC_LANGS, TRIAGE_LABELS } from '@carplates/shared'
import type { AdminVectorMiss } from '@carplates/shared'

import SortableHeader from '@/components/ui/SortableHeader'
import Spinner from '@/components/ui/Spinner'
import { cn } from '@/lib/cn'
import { formatDistance, formatSeen } from './helpers'
import MissPromoteForm from './MissPromoteForm'
import { canPromote, missKey } from './triage'
import { useMissTriageActions } from './use-miss-triage-actions'

type Props = {
  /** Fills the query field with a missed query (Enter / click on a row). */
  onPick: (miss: AdminVectorMiss) => void
}

const CONTROL = 'rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-sm'
const BUTTON =
  'rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs font-medium disabled:opacity-50'
const TD = 'px-2 py-1 align-top'

/** Keyboard-first triage queue over `app.search_misses` (B3a). Roving focus on the rows, one handler on the grid. */
export default function MissTriage({ onPick }: Props): ReactNode {
  const { t } = useTranslation()
  const triage = useMissTriageActions({ onOpen: onPick })
  const { filters, misses, rows, focus, selected, promoting } = triage
  const gridRef = useRef<HTMLTableSectionElement>(null)

  // DOM focus follows the focused row, but only while the grid already holds it (never steal focus on load).
  useEffect(() => {
    const body = gridRef.current
    if (body?.contains(document.activeElement)) body.querySelectorAll<HTMLElement>('tr')[focus]?.focus()
  }, [focus])

  const labelName = (label: string): string => t(`admin.vectors.triage.label.${label}`)
  const filterName = (value: string): string =>
    value === 'all' || value === 'unlabeled' ? t(`admin.vectors.triage.filter.${value}`) : labelName(value)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={t('admin.vectors.triage.filterLabel')}
          value={filters.label}
          onChange={e => triage.setLabelFilter(e.target.value)}
          className={CONTROL}
        >
          {MISS_FILTER_LABELS.map(value => (
            <option key={value} value={value}>
              {filterName(value)}
            </option>
          ))}
        </select>
        <select
          aria-label={t('admin.vectors.lang')}
          value={filters.lang ?? ''}
          onChange={e => triage.setLangFilter(e.target.value)}
          className={CONTROL}
        >
          <option value="">{t('admin.vectors.triage.anyLang')}</option>
          {SEMANTIC_LANGS.map(lang => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm">
          {t('admin.vectors.triage.minHits')}
          <input
            type="number"
            min={1}
            value={filters.minHits}
            onChange={e => triage.setMinHits(e.target.value)}
            className={cn(CONTROL, 'w-20')}
          />
        </label>
      </div>

      <div
        role="toolbar"
        aria-label={t('admin.vectors.triage.toolbar')}
        className="flex flex-wrap items-center gap-1.5"
      >
        {TRIAGE_LABELS.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={rows.length === 0}
            onClick={() => void triage.label(label)}
            className={BUTTON}
          >
            <kbd className="mr-1 font-mono">{i + 1}</kbd>
            {labelName(label)}
          </button>
        ))}
        <button type="button" disabled={rows.length === 0} onClick={() => void triage.label(null)} className={BUTTON}>
          <kbd className="mr-1 font-mono">0</kbd>
          {t('admin.vectors.triage.clear')}
        </button>
        <button type="button" disabled={!triage.canUndo} onClick={() => void triage.undo()} className={BUTTON}>
          <kbd className="mr-1 font-mono">Ctrl+Z</kbd>
          {t('admin.vectors.triage.undo')}
        </button>
        {selected.size > 0 && (
          <span className="text-xs text-[var(--color-muted)]">
            {t('admin.vectors.triage.selected', { n: selected.size })}
          </span>
        )}
      </div>

      {triage.failed && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('admin.vectors.triage.failed')}
        </p>
      )}
      {promoting && (
        <MissPromoteForm
          key={missKey(promoting)}
          miss={promoting}
          onSave={expect => void triage.promote(expect)}
          onRemove={() => void triage.promote(null)}
          onCancel={triage.cancelPromote}
        />
      )}

      {misses.isError && <p className="text-red-600 dark:text-red-400">{t('result.error')}</p>}
      {!misses.data && !misses.isError && <Spinner />}
      {misses.data && rows.length === 0 && (
        <p className="text-sm text-[var(--color-muted)]">{t('admin.vectors.missesEmpty')}</p>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
          <table
            role="grid"
            onKeyDown={triage.onKeyDown}
            aria-multiselectable="true"
            aria-describedby="triage-keys"
            className="w-full text-sm"
          >
            <caption className="sr-only">{t('admin.vectors.missesTitle')}</caption>
            <thead className="bg-[var(--color-bg)] text-xs">
              <tr>
                <th scope="col" className="w-8 px-2 py-1">
                  <span className="sr-only">{t('admin.vectors.triage.select')}</span>
                </th>
                <th scope="col" className="px-2 py-1 text-left font-medium">
                  {t('admin.vectors.colQuery')}
                </th>
                <th scope="col" className="px-2 py-1 text-left font-medium">
                  {t('admin.vectors.colLang')}
                </th>
                <SortableHeader
                  sorted={filters.sort === 'hits' && 'desc'}
                  onToggle={() => triage.setSort(filters.sort === 'hits' ? 'seen' : 'hits')}
                >
                  {t('admin.vectors.colCount')}
                </SortableHeader>
                <SortableHeader
                  sorted={filters.sort === 'best' && 'asc'}
                  onToggle={() => triage.setSort(filters.sort === 'best' ? 'seen' : 'best')}
                >
                  {t('admin.vectors.colBest')}
                </SortableHeader>
                <SortableHeader sorted={filters.sort === 'seen' && 'desc'} onToggle={() => triage.setSort('seen')}>
                  {t('admin.vectors.colSeen')}
                </SortableHeader>
                <th scope="col" className="px-2 py-1 text-left font-medium">
                  {t('admin.vectors.triage.colLabel')}
                </th>
              </tr>
            </thead>
            <tbody ref={gridRef}>
              {rows.map((miss, i) => {
                const key = missKey(miss)
                const isSelected = selected.has(key)
                return (
                  <tr
                    key={key}
                    tabIndex={i === focus ? 0 : -1}
                    aria-selected={isSelected}
                    onFocus={() => i !== focus && triage.focusRow(i)}
                    className={cn(
                      'border-t border-[var(--color-border)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-primary)]',
                      i === focus && 'bg-primary/5',
                      isSelected && 'bg-primary/10'
                    )}
                  >
                    <td className={TD}>
                      <input
                        type="checkbox"
                        tabIndex={-1}
                        checked={isSelected}
                        onChange={() => triage.toggle(key, i)}
                        aria-label={t('admin.vectors.triage.selectRow', { q: miss.queryNorm })}
                      />
                    </td>
                    <td className={TD}>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => onPick(miss)}
                        className="text-left font-medium break-all text-[var(--color-primary)]"
                      >
                        {miss.queryNorm}
                      </button>
                    </td>
                    <td className={TD}>{miss.lang}</td>
                    <td className={TD + ' tabular-nums'}>{miss.hits}</td>
                    <td className={TD + ' font-mono tabular-nums'}>
                      {miss.bestScore === null ? '-' : formatDistance(miss.bestScore)}
                    </td>
                    <td className={TD + ' whitespace-nowrap tabular-nums'}>{formatSeen(miss.lastSeen)}</td>
                    <td className={TD}>
                      {miss.triageLabel ? (
                        labelName(miss.triageLabel)
                      ) : (
                        <span className="text-[var(--color-muted)]">-</span>
                      )}
                      {miss.promotedAt && (
                        <span className="ml-2 text-xs">{t('admin.vectors.triage.promotedMark')}</span>
                      )}
                      {canPromote(miss) && (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => triage.startPromote(miss)}
                          className="ml-2 text-xs text-[var(--color-primary)] underline"
                        >
                          {t('admin.vectors.triage.promote')}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p id="triage-keys" className="text-xs text-[var(--color-muted)]">
        {t('admin.vectors.triage.keys')}
      </p>
    </div>
  )
}
