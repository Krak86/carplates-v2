import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Timeline from '@/components/Timeline'
import { toIntlLocale } from '@/lib/intl'

import CompareMirrorHead from './CompareMirrorHead'
import CompareSectionHeading from './CompareSectionHeading'
import type { CurveSet, Gantt } from './extras'
import { SIDE_ALIGN, sideEdge } from './mirror'
import { SIDE_COLOR } from './visuals'

type Names = readonly [string, string]

const BOX = { width: 360, height: 190, left: 60, right: 10, top: 12, bottom: 28 }

function Curve({
  title,
  curves,
  names,
  yLabel,
  xLabel
}: {
  title: string
  curves: CurveSet
  names: Names
  yLabel: (v: number) => string
  xLabel: (v: number) => string
}): ReactNode {
  const { t } = useTranslation()
  const w = BOX.width - BOX.left - BOX.right
  const h = BOX.height - BOX.top - BOX.bottom
  const span = curves.xMax - curves.xMin || 1
  const px = (x: number): number => BOX.left + ((x - curves.xMin) / span) * w
  const py = (y: number): number => BOX.top + h - (y / (curves.yMax || 1)) * h
  const xs = [...new Set(curves.series.flatMap(s => s.map(p => p.x)))].sort((a, b) => a - b)
  const value = (side: 0 | 1, x: number): string => {
    const point = curves.series[side].find(p => p.x === x)
    return point ? yLabel(point.y) : '-'
  }
  const alt = `${title}: ${names.map((n, i) => `${n} (${curves.series[i]?.length || '-'})`).join(', ')}`

  return (
    <figure className="m-0">
      <figcaption className="mb-1 text-center text-sm text-[var(--color-muted)]">{title}</figcaption>
      <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} role="img" aria-label={alt} className="h-auto w-full">
        <line x1={BOX.left} x2={BOX.left} y1={BOX.top} y2={BOX.top + h} stroke="var(--color-border)" />
        <line x1={BOX.left} x2={BOX.left + w} y1={BOX.top + h} y2={BOX.top + h} stroke="var(--color-border)" />
        <text x={BOX.left - 4} y={BOX.top + 8} textAnchor="end" fontSize="10" fill="var(--color-muted)">
          {yLabel(curves.yMax)}
        </text>
        <text x={BOX.left - 4} y={BOX.top + h} textAnchor="end" fontSize="10" fill="var(--color-muted)">
          0
        </text>
        <text x={BOX.left} y={BOX.height - 8} fontSize="10" fill="var(--color-muted)">
          {xLabel(curves.xMin)}
        </text>
        <text x={BOX.left + w} y={BOX.height - 8} textAnchor="end" fontSize="10" fill="var(--color-muted)">
          {xLabel(curves.xMax)}
        </text>
        {([0, 1] as const).map(side => {
          const points = curves.series[side]
          if (points.length === 0) return null
          return (
            <g key={side}>
              <path
                d={points.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join('')}
                fill="none"
                stroke={SIDE_COLOR[side]}
                strokeWidth="2"
                strokeDasharray={side === 1 ? '5 3' : undefined}
              />
              {points.map(p => (
                <circle key={p.x} cx={px(p.x)} cy={py(p.y)} r="2.5" fill={SIDE_COLOR[side]} />
              ))}
            </g>
          )
        })}
      </svg>
      <details className="mt-1 text-sm">
        <summary className="cursor-pointer text-[var(--color-muted)]">{t('compare.radar.data')}</summary>
        <table className="mt-1 w-full table-fixed border-collapse">
          <caption className="sr-only">{title}</caption>
          <CompareMirrorHead names={names} middle={title} />
          <tbody>
            {xs.map(x => (
              <tr key={x} className="border-b border-[var(--color-border)]/50">
                <td className={SIDE_ALIGN[0]} style={sideEdge(0)}>
                  {value(0, x)}
                </td>
                <th scope="row" className="px-2 py-0.5 text-center font-normal text-[var(--color-muted)]">
                  {xLabel(x)}
                </th>
                <td className={SIDE_ALIGN[1]} style={sideEdge(1)}>
                  {value(1, x)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

/** Dutch new price by model year and the MOT fail rate by mileage, one line per car. */
export function Curves({
  price,
  mot,
  names
}: {
  price: CurveSet | null
  mot: CurveSet | null
  names: Names
}): ReactNode {
  const { t, i18n } = useTranslation()
  if (!price && !mot) return null
  const locale = toIntlLocale(i18n.language)

  return (
    <section aria-labelledby="compare-curves">
      <CompareSectionHeading section="curves" title={t('compare.curves.title')} />
      <p className="mb-3 text-sm text-[var(--color-muted)]">{t('compare.curves.note')}</p>
      <div className="grid gap-6 md:grid-cols-2">
        {price && (
          <Curve
            title={t('compare.curves.price')}
            curves={price}
            names={names}
            yLabel={v => `€${Math.round(v).toLocaleString(locale)}`}
            xLabel={v => String(v)}
          />
        )}
        {mot && (
          <Curve
            title={t('compare.curves.mot')}
            curves={mot}
            names={names}
            yLabel={v => `${Math.round(v)}%`}
            xLabel={v => `${v}k ${t('compare.curves.km')}`}
          />
        )}
      </div>
    </section>
  )
}

/** Generations of both models, one newest-first timeline per car; the compared car's own generation is marked. */
export function GenerationTimeline({ gantt, names }: { gantt: Gantt | null; names: Names }): ReactNode {
  const { t } = useTranslation()
  if (!gantt) return null

  return (
    <section aria-labelledby="compare-timeline">
      <CompareSectionHeading section="timeline" title={t('compare.timeline.title')} />
      <p className="mb-3 text-sm text-[var(--color-muted)]">{t('compare.timeline.note')}</p>
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        {([0, 1] as const).map(side => {
          const bars = gantt.bars.filter(b => b.side === side).sort((p, q) => q.yearFrom - p.yearFrom)
          if (bars.length === 0) return null
          return (
            <div key={side}>
              <h3
                className="mb-2 text-base font-semibold"
                style={{ borderLeft: `3px solid ${SIDE_COLOR[side]}`, paddingLeft: 8 }}
              >
                {names[side]}
              </h3>
              <Timeline
                arrows="up"
                items={bars.map(bar => ({
                  key: `${bar.label}-${bar.yearFrom}`,
                  highlight: bar.current,
                  content: (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-medium">
                          {bar.yearFrom}-{bar.ongoing ? '' : bar.yearTo}
                        </span>
                        {bar.current && (
                          <span className="rounded-full bg-[var(--color-primary)]/15 px-2 py-0.5 text-xs font-semibold text-[var(--color-primary-text)]">
                            {t('compare.timeline.current')}
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-[var(--color-muted)]">{bar.label}</div>
                    </>
                  )
                }))}
              />
            </div>
          )
        })}
      </div>
    </section>
  )
}
