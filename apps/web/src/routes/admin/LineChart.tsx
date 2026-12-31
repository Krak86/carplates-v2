import { useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'

import Card from '@/components/ui/Card'
import { nearestIndex, type TimePoint } from './lineChart.helpers'

const CHART_W = 600
const CHART_H = 120

const formatTime = (at: number): string => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

type Props = { title: string; points: TimePoint[]; max: number; unit: string }

/** A time series with a read-out under the pointer; the arrow keys move it too. */
export default function LineChart({ title, points, max, unit }: Props): ReactNode {
  // The sample's time, not its index: new samples arrive and old ones drop off while it is shown.
  const [activeAt, setActiveAt] = useState<number | null>(null)
  const first = points[0]
  const last = points.at(-1)
  const span = first && last ? Math.max(1, last.at - first.at) : 1
  const xOf = (p: TimePoint): number => (p.at - (first?.at ?? 0)) / span
  const yOf = (p: TimePoint): number => 1 - Math.min(p.value, max) / max
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${(xOf(p) * CHART_W).toFixed(1)},${(yOf(p) * CHART_H).toFixed(1)}`)
    .join(' ')
  const active = activeAt == null ? undefined : points[nearestIndex(points, activeAt)]
  const format = (value: number): string => `${value.toFixed(1)} ${unit}`

  const readOut = (p: TimePoint): string => `${formatTime(p.at)} · ${format(p.value)}`
  const current = active ?? last

  const onPointer = (e: PointerEvent<HTMLDivElement>): void => {
    const box = e.currentTarget.getBoundingClientRect()
    if (!first || !box.width) return
    const fraction = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
    setActiveAt(points[nearestIndex(points, first.at + fraction * span)]?.at ?? null)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!step) return
    e.preventDefault()
    const from = activeAt == null ? points.length - 1 : nearestIndex(points, activeAt) + step
    setActiveAt(points[Math.min(points.length - 1, Math.max(0, from))]?.at ?? null)
  }

  return (
    <Card>
      <h2 className="mb-3 font-semibold">{title}</h2>
      <div
        role="slider"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={current?.value ?? 0}
        aria-valuetext={current && readOut(current)}
        tabIndex={0}
        className="relative h-32 cursor-crosshair touch-pan-y"
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setActiveAt(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setActiveAt(null)}
      >
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="h-full w-full"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {[0.25, 0.5, 0.75].map(f => (
            <line
              key={f}
              x1={0}
              x2={CHART_W}
              y1={CHART_H * f}
              y2={CHART_H * f}
              stroke="var(--color-border)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={path} fill="none" stroke="var(--color-primary)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
        {/* HTML, not SVG: the stretched viewBox would squash a circle and any text. */}
        {active && (
          <div className="pointer-events-none absolute inset-0">
            <div
              className="absolute inset-y-0 w-px bg-[var(--color-muted)]"
              style={{ left: `${xOf(active) * 100}%` }}
            />
            <div
              className="absolute size-2 -translate-1/2 rounded-full bg-[var(--color-primary)]"
              style={{ left: `${xOf(active) * 100}%`, top: `${yOf(active) * 100}%` }}
            />
            <div
              data-testid="chart-readout"
              className="absolute top-0 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs whitespace-nowrap tabular-nums shadow"
              // Slides from left-aligned to right-aligned along the chart, so it never leaves the card.
              style={{ left: `${xOf(active) * 100}%`, transform: `translateX(-${xOf(active) * 100}%)` }}
            >
              {readOut(active)}
            </div>
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-between text-xs text-[var(--color-muted)] tabular-nums">
        <span>{first && formatTime(first.at)}</span>
        <span>
          {last ? format(last.value) : ''} (max {max.toFixed(max < 10 ? 1 : 0)} {unit})
        </span>
        <span>{last && formatTime(last.at)}</span>
      </div>
    </Card>
  )
}
