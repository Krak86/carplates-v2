import { Suspense, lazy, useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import LazySection from '@/components/LazySection'
import LoadErrorBoundary from '@/components/LoadErrorBoundary'
import PageSources from '@/components/PageSources'
import RelatedPages from '@/components/RelatedPages'
import SectionInfo from '@/components/SectionInfo'
import Card from '@/components/ui/Card'
import Skeleton from '@/components/ui/Skeleton'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cn } from '@/lib/cn'
import { toIntlLocale } from '@/lib/intl'
import { dataStatusQuery, statsQuery } from '@/lib/queries'
import { DATASETS } from '@/routes/data-status/datasets'
import { lastSync } from '@/routes/data-status/helpers'
import {
  dimensionHasYearColumn,
  dimensionRows,
  monthYearLabel,
  resolveStatsTab,
  yearRange
} from '@/routes/stats/helpers'
import { DEFAULT_MAP_MODE, MAP_MODES, parseMapMode } from '@/routes/stats/StatsMap.helpers'
import type { MapMode } from '@/routes/stats/StatsMap.helpers'
import RegionTopStrip from '@/routes/stats/RegionTopStrip'
import { DEFAULT_MAP_LEVEL, MAP_LEVELS, parseMapLevel } from '@/routes/stats/RaionMap.helpers'
import type { MapLevel } from '@/routes/stats/RaionMap.helpers'
import StatsMapSkeleton from '@/routes/stats/StatsMapSkeleton'
import StatsSkeleton from '@/routes/stats/StatsSkeleton'
import StatsTable from '@/routes/stats/StatsTable'
import TopStatsPanel from '@/routes/stats/TopStatsPanel'
import VdbStatsPanel from '@/routes/stats/VdbStatsPanel'
import WeightModelsPanel from '@/routes/stats/WeightModelsPanel'
import MonthlyTrendPanel from '@/routes/stats/MonthlyTrendPanel'
import AgeStatsPanel from '@/routes/stats/AgeStatsPanel'
import OriginStatsPanel from '@/routes/stats/OriginStatsPanel'
import OwnershipStatsPanel from '@/routes/stats/OwnershipStatsPanel'
import VinFlagsStatsPanel from '@/routes/stats/VinFlagsStatsPanel'
import SpecModelsPanel from '@/routes/stats/SpecModelsPanel'
import {
  DEFAULT_STATS_DIMENSION,
  DEFAULT_STATS_METRIC,
  DEFAULT_STATS_VIEW,
  DIMENSION_ICONS,
  METRIC_ICONS,
  STATS_DIMENSIONS,
  STATS_METRICS,
  STATS_TABS,
  STATS_VIEWS,
  TAB_ICONS
} from '@/routes/stats/types'
import type { StatsDimension, StatsMetric, StatsTab, StatsView } from '@/routes/stats/types'

const StatsMap = lazy(() => import('@/routes/stats/StatsMap'))
const RaionMap = lazy(() => import('@/routes/stats/RaionMap'))
// Below the fold and optional (hidden on a miss): their queries start when they scroll near.
const FinlandFleetPanel = lazy(() => import('@/routes/stats/FinlandFleetPanel'))
const LongevityPanel = lazy(() => import('@/routes/stats/LongevityPanel'))
const RealWorldBoardsPanel = lazy(() => import('@/routes/stats/RealWorldBoardsPanel'))
const PANEL_FALLBACK = <Skeleton className="mb-6 h-48 w-full rounded-xl" />

function parseDimension(value: string | null): StatsDimension {
  return (STATS_DIMENSIONS as readonly string[]).includes(value ?? '')
    ? (value as StatsDimension)
    : DEFAULT_STATS_DIMENSION
}

function parseMetric(value: string | null): StatsMetric {
  return (STATS_METRICS as readonly string[]).includes(value ?? '') ? (value as StatsMetric) : DEFAULT_STATS_METRIC
}

function parseView(value: string | null): StatsView {
  return (STATS_VIEWS as readonly string[]).includes(value ?? '') ? (value as StatsView) : DEFAULT_STATS_VIEW
}

// Lazy-loaded (see App.tsx).
export default function StatsRoute(): ReactNode {
  const { t, i18n } = useTranslation()
  const online = useOnlineStatus()
  const stats = useQuery(statsQuery())
  const dataStatus = useQuery(dataStatusQuery())
  const [searchParams, setSearchParams] = useSearchParams()
  // Captured once at mount, like ResultCard's `isSharedHistory` — a ResultCard badge deep
  // link (?dim=brand&highlight=VOLKSWAGEN, or ?highlightModel=VOLKSWAGEN::PASSAT for the
  // model panel, which has no dimension tab of its own) scrolls to and flashes that one row,
  // once, regardless of any tab/sort the user changes afterward.
  const [highlightLabel] = useState(() => searchParams.get('highlight') ?? undefined)
  const [highlightModel] = useState(() => {
    const raw = searchParams.get('highlightModel')
    if (!raw) return null
    const [brand, model] = raw.split('::')
    return brand && model ? { brand, model } : null
  })

  const dim = parseDimension(searchParams.get('dim'))
  const metric = parseMetric(searchParams.get('metric'))
  const view = parseView(searchParams.get('view'))
  const tab = resolveStatsTab(searchParams)
  // The new tab's content slides in from the side it sits on. Adjusted during render (not in an effect) so it also
  // follows back / forward navigation, which changes the URL without going through handleTabChange.
  const [shownTab, setShownTab] = useState(tab)
  const [tabFromRight, setTabFromRight] = useState(true)
  if (tab !== shownTab) {
    setShownTab(tab)
    setTabFromRight(STATS_TABS.indexOf(tab) > STATS_TABS.indexOf(shownTab))
  }
  const showLogos = searchParams.get('logos') === '1'
  const mapMode = parseMapMode(searchParams.get('mode'))
  const mapLevel = parseMapLevel(searchParams.get('level'))
  // The raion map has its own numbers (passenger cars by address): the dimension, metric and marker controls do not apply.
  const raionMap = view === 'map' && mapLevel === 'raions'
  const effectiveDim = view === 'map' ? 'region' : dim
  const visibleDimensions =
    view === 'map' ? (['region'] as const satisfies readonly StatsDimension[]) : STATS_DIMENSIONS

  const handleDimensionChange = (next: StatsDimension): void => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      params.set('dim', next)
      if (next !== 'region') params.delete('view')
      return params
    })
  }

  const handleMetricChange = (next: StatsMetric): void => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      params.set('metric', next)
      return params
    })
  }

  const handleTabChange = (next: StatsTab): void => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      params.set('tab', next)
      return params
    })
  }

  const handleViewChange = (next: StatsView): void => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      params.set('view', next)
      return params
    })
  }

  const handleMapModeChange = (next: MapMode): void => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      if (next === DEFAULT_MAP_MODE) params.delete('mode')
      else params.set('mode', next)
      return params
    })
  }

  const handleMapLevelChange = (next: MapLevel): void => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      if (next === DEFAULT_MAP_LEVEL) params.delete('level')
      else params.set('level', next)
      return params
    })
  }

  const handleLogosChange = (next: boolean): void => {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      if (next) params.set('logos', '1')
      else params.delete('logos')
      return params
    })
  }

  const numberFormat = new Intl.NumberFormat(toIntlLocale(i18n.language))
  const range = stats.data ? yearRange(stats.data) : null
  const lastDate = dataStatus.data?.registry.lastDate
  const dataEnd = lastDate ? monthYearLabel(lastDate, toIntlLocale(i18n.language)) : null
  const platesDataset = DATASETS.find(d => d.id === 'plates')
  const syncedAt = platesDataset ? lastSync(platesDataset, dataStatus.data?.jobs ?? []) : null
  const syncedLabel = syncedAt
    ? new Intl.DateTimeFormat(toIntlLocale(i18n.language), { dateStyle: 'medium' }).format(syncedAt)
    : null

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="inline-block rounded-lg bg-[var(--color-bg)]/85 px-3 py-1.5 text-2xl font-bold backdrop-blur-sm">
          {t('stats.title')}
        </h1>

        <SectionInfo section="statsSummary" title={t('stats.title')} />

        <Link
          viewTransition
          to="/wanted"
          className="inline-block rounded bg-[var(--color-bg)]/85 px-2 py-1 text-sm text-[var(--color-primary)] underline backdrop-blur-sm"
        >
          🚨 {t('wanted.stats.viewLink')}
        </Link>

        {stats.isSuccess && range && (
          <p className="inline-block rounded bg-[var(--color-bg)]/85 px-2 py-1 text-sm text-[var(--color-muted)] backdrop-blur-sm">
            {t('stats.yearRange', {
              min: range.min,
              max: dataEnd ?? range.max
            })}{' '}
            {syncedLabel && <>{t('dataStatus.synced', { date: syncedLabel })} </>}
            <Link viewTransition to="/data-status" className="text-primary underline">
              {t('dataStatus.link')}
            </Link>
          </p>
        )}
      </div>

      {!online && (
        <p className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-sm font-medium text-amber-800 dark:text-amber-300">
          {t('offline.needsConnection')}
        </p>
      )}

      {stats.isPending && stats.fetchStatus !== 'paused' && <StatsSkeleton variant="registry" />}

      {stats.isError && <p className="text-[var(--color-muted)]">{t('result.error')}</p>}

      {stats.isSuccess && (
        <>
          <PageSources
            sources={[
              { label: 'data.gov.ua', url: 'https://data.gov.ua', note: t('pageSources.stats.registry') },
              { label: 'NHTSA vPIC', url: 'https://vpic.nhtsa.dot.gov/api/', note: t('pageSources.stats.vin') }
            ]}
            lines={[t('pageSources.stats.counted')]}
          />

          <div className="mb-6 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 sm:grid-cols-4 [&_div]:break-words">
            <Card>
              <div className="text-xs text-[var(--color-muted)] uppercase">{t('stats.summary.totalRows')}</div>
              <div className="text-xl font-semibold">{numberFormat.format(stats.data.summary.totalRows)}</div>
            </Card>
            <Card>
              <div className="text-xs text-[var(--color-muted)] uppercase">{t('stats.summary.distinctPlates')}</div>
              <div className="text-xl font-semibold">{numberFormat.format(stats.data.summary.distinctPlates)}</div>
            </Card>
            <Card>
              <div className="text-xs text-[var(--color-muted)] uppercase">{t('stats.summary.distinctVins')}</div>
              <div className="text-xl font-semibold">{numberFormat.format(stats.data.summary.distinctVins)}</div>
            </Card>
            <Card>
              <div className="text-xs text-[var(--color-muted)] uppercase">{t('stats.summary.plateless')}</div>
              <div className="text-xl font-semibold">{numberFormat.format(stats.data.summary.plateless)}</div>
            </Card>
          </div>

          <div
            role="tablist"
            className="mb-4 flex flex-wrap gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1"
          >
            {STATS_TABS.map(tb => (
              <button
                key={tb}
                type="button"
                role="tab"
                aria-selected={tb === tab}
                onClick={() => handleTabChange(tb)}
                className={cn(
                  'flex-1 rounded-md border px-3 py-1.5 text-sm whitespace-nowrap transition-colors duration-200',
                  tb === tab
                    ? 'border-transparent bg-[var(--color-primary)] font-medium text-[var(--color-primary-fg)]'
                    : 'border-transparent text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-fg)]'
                )}
              >
                <span aria-hidden>{TAB_ICONS[tb]}</span> {t(`stats.tab.${tb}`)}
              </button>
            ))}
          </div>

          <div key={tab} className={tabFromRight ? 'animate-tab-from-right' : 'animate-tab-from-left'}>
            {tab === 'overview' && (
              <>
                <TopStatsPanel stats={stats.data} highlightModel={highlightModel} />

                <MonthlyTrendPanel />

                <AgeStatsPanel />

                <LazySection fallback={PANEL_FALLBACK}>
                  <FinlandFleetPanel />
                </LazySection>
              </>
            )}

            {tab === 'rankings' && (
              <>
                <WeightModelsPanel />

                <SpecModelsPanel />

                <LazySection fallback={PANEL_FALLBACK}>
                  <RealWorldBoardsPanel />
                </LazySection>

                <LazySection fallback={PANEL_FALLBACK}>
                  <LongevityPanel />
                </LazySection>
              </>
            )}

            {tab === 'origin' && (
              <>
                <OriginStatsPanel />

                <VdbStatsPanel />

                <VinFlagsStatsPanel />
              </>
            )}

            {tab === 'ownership' && <OwnershipStatsPanel />}

            {tab === 'registry' && (
              <>
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <div className="inline-flex gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
                    {STATS_VIEWS.map(v => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => handleViewChange(v)}
                        className={cn(
                          'rounded-md border px-3 py-1 text-sm transition-colors duration-200',
                          v === view
                            ? 'border-transparent bg-[var(--color-bg)] font-medium text-[var(--color-fg)] shadow-sm'
                            : 'border-[var(--color-border)]/50 bg-[var(--color-bg)]/50 text-[var(--color-muted)] hover:border-[var(--color-border)] hover:bg-[var(--color-bg)] hover:text-[var(--color-fg)]'
                        )}
                      >
                        {t(`stats.view.${v}`)}
                      </button>
                    ))}
                  </div>

                  <SectionInfo section="statsTable" title={t('stats.table.title')} />

                  {view === 'map' && (
                    <div
                      role="group"
                      aria-label={t('stats.map.level')}
                      className="inline-flex gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1"
                    >
                      {MAP_LEVELS.map(level => (
                        <button
                          key={level}
                          type="button"
                          aria-pressed={level === mapLevel}
                          onClick={() => handleMapLevelChange(level)}
                          className={cn(
                            'rounded-md border px-3 py-1 text-sm transition-colors duration-200',
                            level === mapLevel
                              ? 'border-transparent bg-[var(--color-primary)] text-[var(--color-primary-fg)]'
                              : 'border-transparent text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-fg)]'
                          )}
                        >
                          {t(`stats.map.level.${level}`)}
                        </button>
                      ))}
                    </div>
                  )}

                  {view === 'map' && !raionMap && (
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={showLogos}
                          onChange={e => handleLogosChange(e.target.checked)}
                          onKeyDown={e => {
                            // Native checkboxes toggle on Space only; Enter does too here.
                            if (e.key !== 'Enter') return
                            e.preventDefault()
                            handleLogosChange(!showLogos)
                          }}
                        />
                        {t('stats.map.logos')}
                      </label>

                      {showLogos && (
                        <select
                          aria-label={t('stats.map.mode')}
                          value={mapMode}
                          onChange={e => handleMapModeChange(parseMapMode(e.target.value))}
                          className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-sm"
                        >
                          {MAP_MODES.map(m => (
                            <option key={m} value={m}>
                              {t(`stats.map.mode.${m}`)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>

                <div className={cn('mb-4 flex flex-wrap items-center justify-between gap-2', raionMap && 'hidden')}>
                  <div className="flex flex-wrap gap-1 rounded-lg bg-[var(--color-bg)]/85 p-1 backdrop-blur-sm">
                    {visibleDimensions.map(d => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleDimensionChange(d)}
                        className={cn(
                          'rounded-md border px-3 py-1.5 text-sm transition-colors duration-200',
                          d === effectiveDim
                            ? 'border-transparent bg-[var(--color-primary)] text-[var(--color-primary-fg)]'
                            : 'border-[var(--color-border)]/50 bg-[var(--color-surface)]/50 text-[var(--color-muted)] hover:border-[var(--color-border)] hover:bg-[var(--color-surface)] hover:text-[var(--color-fg)]'
                        )}
                      >
                        <span aria-hidden>{DIMENSION_ICONS[d]}</span> {t(`stats.dimension.${d}`)}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
                    {STATS_METRICS.map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleMetricChange(m)}
                        className={cn(
                          'rounded-md border px-3 py-1 text-sm transition-colors duration-200',
                          m === metric
                            ? 'border-transparent bg-[var(--color-bg)] font-medium text-[var(--color-fg)] shadow-sm'
                            : 'border-[var(--color-border)]/50 bg-[var(--color-bg)]/50 text-[var(--color-muted)] hover:border-[var(--color-border)] hover:bg-[var(--color-bg)] hover:text-[var(--color-fg)]'
                        )}
                      >
                        <span aria-hidden>{METRIC_ICONS[m]}</span> {t(`stats.column.${m}`)}
                      </button>
                    ))}
                  </div>
                </div>

                <div key={`${view}-${mapLevel}-${effectiveDim}-${metric}`} className="animate-fade-in">
                  {raionMap ? (
                    <LoadErrorBoundary compact>
                      <Suspense fallback={<StatsMapSkeleton />}>
                        <RaionMap />
                      </Suspense>
                    </LoadErrorBoundary>
                  ) : view === 'map' ? (
                    <LoadErrorBoundary compact>
                      <Suspense fallback={<StatsMapSkeleton />}>
                        <StatsMap
                          logos={showLogos}
                          mode={mapMode}
                          rows={dimensionRows(stats.data, 'region').map(r => ({ label: r.label, value: r[metric] }))}
                        />
                      </Suspense>
                      <RegionTopStrip stats={stats.data} metric={metric} />
                      <p className="mt-2 text-sm">
                        <Link to="/play?game=region" className="text-[var(--color-primary)] hover:underline">
                          🎲 {t('play.quiz.region.title')}
                        </Link>
                      </p>
                    </LoadErrorBoundary>
                  ) : (
                    <StatsTable
                      rows={dimensionRows(stats.data, effectiveDim)}
                      labelHeader={t(`stats.dimension.${effectiveDim}`)}
                      showYearColumn={dimensionHasYearColumn(effectiveDim)}
                      defaultSortKey={metric}
                      highlightLabel={highlightLabel}
                      showColorSwatch={effectiveDim === 'color'}
                    />
                  )}
                </div>
              </>
            )}
          </div>

          <div className="mt-8">
            <RelatedPages page="stats" />
          </div>
        </>
      )}
    </div>
  )
}
