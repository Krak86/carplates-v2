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
            {/* An SVG rect, not a styled div: the page CSP forbids inline style attributes. */}
            <svg className="bar" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <rect width={Math.max(1, (bar.n / max) * 100)} height="10" rx="5" />
            </svg>
            <span className="num">{formatted[i]}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}
