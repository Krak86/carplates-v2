import { useId, useState } from 'react'

export type BrandBar = { make: string; name: string; n: number; href: string }

type Props = {
  bars: BrandBar[]
  title: string
  caption: string
  countLabel: string
  /** Fixed choices of "how many makes to show" (the island's one interaction). */
  steps: number[]
  /** Pre-formatted numbers, same order as `bars` (locale formatting happens at build time). */
  formatted: string[]
}

/** The page's single React island (`client:visible`): a horizontal bar chart of the biggest makes with a "how many" select. */
export default function BrandChart({ bars, title, caption, countLabel, steps, formatted }: Readonly<Props>) {
  const selectId = useId()
  const [count, setCount] = useState(() => Math.min(steps[0] ?? bars.length, bars.length))
  const shown = bars.slice(0, count)
  const max = Math.max(1, ...shown.map(b => b.n))

  return (
    <figure className="chart" aria-label={title}>
      <figcaption>
        <strong>{caption}</strong>
      </figcaption>
      <p>
        <label htmlFor={selectId}>
          {countLabel}
          <select id={selectId} value={count} onChange={e => setCount(Number(e.target.value))}>
            {steps
              .filter(s => s <= bars.length)
              .map(s => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
          </select>
        </label>
      </p>
      <ol className="chart-bars">
        {shown.map((bar, i) => (
          <li key={bar.make}>
            <a href={bar.href}>{bar.name}</a>
            {/* An SVG rect, not a styled div: the page CSP forbids inline style attributes. No viewBox: a stretched viewBox
                would squash the rounded ends, percentages scale only the width. */}
            <svg className="bar" width="100%" height="14" aria-hidden="true" focusable="false">
              <rect className="track" width="100%" height="100%" rx="4" />
              <rect className="fill" width={`${Math.max(0.5, (bar.n / max) * 100).toFixed(2)}%`} height="100%" rx="4" />
            </svg>
            <span className="num">{formatted[i]}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}
