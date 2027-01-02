import { useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { geoMercator, geoPath } from 'd3-geo'
import { useTranslation } from 'react-i18next'

import DataTableDisclosure from '@/components/charts/DataTableDisclosure'
import { toIntlLocale } from '@/lib/intl'
import { alarmGeographyQuery, raionStatsQuery } from '@/lib/queries'
import { localizeRegion } from '@/lib/region-label'
import { REGION_KEY_ATTR, useRovingRegions } from '@/lib/roving-regions'
import { regionOfOblast } from '@/routes/alarms/geo-match'
import type { AlarmGeoProperties } from '@/routes/alarms/geo-match'
import { choroplethColor } from '@/routes/stats/helpers'
import RaionDetails from '@/routes/stats/RaionDetails'
import { findRaion, indexRaionStats, logShade, raionKey } from '@/routes/stats/RaionMap.helpers'
import StatsMapSkeleton from '@/routes/stats/StatsMapSkeleton'
import { useUiStore } from '@/store/ui-store'

const MAP_WIDTH = 800
const MAP_HEIGHT = 520
const LEGEND_STEPS = 8
const MAX_ZOOM = 4
const ZOOM_STEP = 1

type Hover = { key: string; x: number; y: number }

/** Passenger cars per raion of the registration address (`/stats?level=raions`); a click or the list opens one raion. */
export default function RaionMap(): ReactNode {
  const { t, i18n } = useTranslation()
  const theme = useUiStore(s => s.theme)
  const geography = useQuery(alarmGeographyQuery('raions'))
  const outlines = useQuery(alarmGeographyQuery('oblasts'))
  const stats = useQuery(raionStatsQuery())
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const [zoom, setZoom] = useState(1)
  const [query, setQuery] = useState('')
  const suggestionsId = useId()
  const frameRef = useRef<HTMLDivElement>(null)

  const shapes = (geography.data?.features ?? []).map(feature => {
    const { o, n = '' } = feature.properties as unknown as AlarmGeoProperties
    return { feature, oblast: o, raion: n, key: raionKey(o, n) }
  })
  const roving = useRovingRegions(
    shapes.map(s => s.key),
    selected
  )
  const projection = useMemo(
    () => (geography.data ? geoMercator().fitSize([MAP_WIDTH, MAP_HEIGHT], geography.data) : undefined),
    [geography.data]
  )

  if (geography.isPending || stats.isPending) return <StatsMapSkeleton />
  if (geography.isError || stats.isError || !projection) {
    return <p className="text-[var(--color-muted)]">{t('result.error')}</p>
  }

  const path = geoPath(projection)
  const numberFormat = new Intl.NumberFormat(toIntlLocale(i18n.language))
  const byKey = indexRaionStats(stats.data.raions)
  const fleets = stats.data.raions.map(r => r.fleet).filter(n => n > 0)
  const min = fleets.length ? Math.min(...fleets) : 0
  const max = fleets.length ? Math.max(...fleets) : 0
  const oblastName = (oblast: string): string => {
    const region = regionOfOblast(oblast)
    return localizeRegion(region, i18n.language) ?? region
  }
  const valueText = (key: string): string => {
    const fleet = byKey.get(key)?.fleet ?? 0
    return fleet > 0 ? numberFormat.format(fleet) : t('stats.map.noData')
  }
  const pick = (key: string | null): void => {
    setSelected(key)
    setQuery('')
  }
  const searchOptions = shapes.map(s => ({ key: s.key, raion: s.raion, label: `${s.raion}, ${oblastName(s.oblast)}` }))
  const selectedShape = shapes.find(s => s.key === selected)
  const hovered = shapes.find(s => s.key === hover?.key)

  const handleZoom = (next: number): void => {
    const frame = frameRef.current
    const clamped = Math.min(MAX_ZOOM, Math.max(1, next))
    if (!frame || clamped === zoom) return
    // Keep the centre of the view fixed while the content grows or shrinks.
    const centreX = (frame.scrollLeft + frame.clientWidth / 2) / zoom
    const centreY = (frame.scrollTop + frame.clientHeight / 2) / zoom
    setZoom(clamped)
    requestAnimationFrame(() => {
      frame.scrollLeft = centreX * clamped - frame.clientWidth / 2
      frame.scrollTop = centreY * clamped - frame.clientHeight / 2
    })
  }

  const oblasts = [...new Set(shapes.map(s => s.oblast))].sort((a, b) =>
    oblastName(a).localeCompare(oblastName(b), toIntlLocale(i18n.language))
  )
  const tableRows = shapes
    .toSorted((a, b) => (byKey.get(b.key)?.fleet ?? 0) - (byKey.get(a.key)?.fleet ?? 0))
    .map(s => [s.raion, oblastName(s.oblast), valueText(s.key)])
  const legendStops = Array.from({ length: LEGEND_STEPS }, (_, i) => choroplethColor(i / (LEGEND_STEPS - 1), theme))
  const zoomClass =
    'size-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] text-lg leading-none disabled:opacity-40'

  return (
    <div>
      <p className="mb-2 rounded bg-[var(--color-bg)]/85 px-2 py-1 text-sm backdrop-blur-sm">
        {t('stats.raions.caption')}
      </p>

      <div className="relative rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2">
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-1">
          <button
            type="button"
            aria-label={t('stats.raions.zoomIn')}
            disabled={zoom >= MAX_ZOOM}
            onClick={() => handleZoom(zoom + ZOOM_STEP)}
            className={zoomClass}
          >
            +
          </button>
          <button
            type="button"
            aria-label={t('stats.raions.zoomOut')}
            disabled={zoom <= 1}
            onClick={() => handleZoom(zoom - ZOOM_STEP)}
            className={zoomClass}
          >
            -
          </button>
        </div>

        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- arrow keys bubble up from the focused raion (roving tabindex group) */}
        <div
          ref={frameRef}
          className="max-h-[70vh] overflow-auto"
          onKeyDown={roving.onKeyDown}
          onFocus={roving.onFocus}
        >
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="h-auto"
            style={{ width: `${zoom * 100}%`, maxHeight: zoom === 1 ? '70vh' : undefined }}
          >
            {shapes.map(shape => {
              const fleet = byKey.get(shape.key)?.fleet ?? 0
              const handlePick = (): void => pick(shape.key)
              return (
                <path
                  key={shape.key}
                  d={path(shape.feature) ?? undefined}
                  fill={fleet > 0 ? choroplethColor(logShade(fleet, min, max), theme) : 'var(--color-border)'}
                  stroke="var(--color-bg)"
                  strokeWidth={0.5 / zoom}
                  role="button"
                  aria-pressed={shape.key === selected}
                  aria-label={`${shape.raion}, ${oblastName(shape.oblast)}: ${valueText(shape.key)}`}
                  tabIndex={roving.tabIndexFor(shape.key)}
                  {...{ [REGION_KEY_ATTR]: shape.key }}
                  style={{ cursor: 'pointer' }}
                  onClick={handlePick}
                  onKeyDown={(e: KeyboardEvent<SVGPathElement>) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    handlePick()
                  }}
                  // A tap has no hover: it selects, and the panel below shows the numbers.
                  onPointerMove={(e: PointerEvent) => {
                    if (e.pointerType === 'mouse') setHover({ key: shape.key, x: e.clientX, y: e.clientY })
                  }}
                  onPointerLeave={() => setHover(null)}
                />
              )
            })}
            <g fill="none" pointerEvents="none" aria-hidden>
              {outlines.data?.features.map(feature => (
                <path
                  key={(feature.properties as unknown as AlarmGeoProperties).o}
                  d={path(feature) ?? undefined}
                  stroke="var(--color-muted)"
                  strokeWidth={1 / zoom}
                />
              ))}
              {selectedShape && (
                <path d={path(selectedShape.feature) ?? undefined} stroke="var(--color-fg)" strokeWidth={2.5 / zoom} />
              )}
            </g>
          </svg>
        </div>

        {hover && hovered && (
          <div
            className="pointer-events-none fixed z-50 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xs shadow-md"
            style={{ left: hover.x + 12, top: hover.y + 12 }}
          >
            <div className="font-medium">{hovered.raion}</div>
            <div className="text-[var(--color-muted)]">{oblastName(hovered.oblast)}</div>
            <div className="text-[var(--color-muted)]">{valueText(hovered.key)}</div>
          </div>
        )}
      </div>

      {/* The browser's own suggestion list does the search; nothing leaves the page. */}
      <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {t('stats.raions.search')}
        <input
          type="search"
          list={suggestionsId}
          value={query}
          placeholder={t('stats.raions.searchHint')}
          autoComplete="off"
          onChange={e => {
            const text = e.target.value
            const key = findRaion(searchOptions, text)
            setQuery(text)
            if (key) setSelected(key)
          }}
          className="min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5 text-base sm:max-w-sm sm:text-sm"
        />
      </label>
      <datalist id={suggestionsId}>
        {searchOptions.map(o => (
          <option key={o.key} value={o.label} />
        ))}
      </datalist>

      <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {t('stats.raions.select')}
        <select
          value={selected ?? ''}
          onChange={e => pick(e.target.value || null)}
          className="min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5 text-sm sm:flex-none"
        >
          <option value="">{t('stats.raions.choose')}</option>
          {oblasts.map(oblast => (
            <optgroup key={oblast} label={oblastName(oblast)}>
              {shapes
                .filter(s => s.oblast === oblast)
                .toSorted((a, b) => a.raion.localeCompare(b.raion, 'uk'))
                .map(s => (
                  <option key={s.key} value={s.key}>
                    {s.raion}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>

      <div aria-live="polite">
        {selectedShape && (
          <RaionDetails
            oblast={selectedShape.oblast}
            raion={selectedShape.raion}
            stats={byKey.get(selectedShape.key)}
            hazardYear={stats.data.hazardYear}
          />
        )}
      </div>

      <div className="mt-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
        <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
          <span>{numberFormat.format(min)}</span>
          <div
            className="h-2 flex-1 rounded-full"
            style={{ background: `linear-gradient(to right, ${legendStops.join(', ')})` }}
          />
          <span>{numberFormat.format(max)}</span>
        </div>
        <ul className="mt-2 list-disc pl-4 text-xs text-[var(--color-muted)]">
          <li>{t('stats.raions.noteAddress')}</li>
          <li>
            {t('stats.raions.noteUnplaced', { number: numberFormat.format(stats.data.unresolved + stats.data.noCode) })}
          </li>
          <li>{t('stats.raions.noteCells')}</li>
          <li>{t('stats.raions.noteGaps')}</li>
          <li>{t('stats.raions.noteScale')}</li>
        </ul>
        <p className="mt-2 text-xs text-[var(--color-muted)]">{t('stats.raions.attribution')}</p>
        <DataTableDisclosure
          caption={t('stats.raions.caption')}
          columns={[t('stats.raions.select'), t('stats.raions.oblast'), t('stats.raions.fleet')]}
          rows={tableRows}
        />
      </div>
    </div>
  )
}
