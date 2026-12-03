import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  /** Names the table (also the visible summary context for screen readers). */
  caption: string
  /** Column headers; the first column is the row header. */
  columns: readonly string[]
  rows: readonly (readonly (string | number)[])[]
}

/** Text alternative for a chart or map (WCAG 1.1.1, 1.4.1): the same numbers as a real table, collapsed by default. */
export default function DataTableDisclosure({ caption, columns, rows }: Props): ReactNode {
  const { t } = useTranslation()
  if (rows.length === 0) return null

  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-[var(--color-primary-text)] underline-offset-2 hover:underline">
        {t('a11y.viewDataTable')}
      </summary>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard users need focus on the scroller to pan a long table (axe scrollable-region-focusable) */}
      <div role="region" aria-label={caption} tabIndex={0} className="mt-2 max-h-80 overflow-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-muted)]">
              {columns.map(c => (
                <th key={c} scope="col" className="py-1.5 pr-3 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="border-b border-[var(--color-border)] last:border-0">
                {row.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="py-1.5 pr-3 text-left font-normal">
                      {cell}
                    </th>
                  ) : (
                    <td key={i} className="py-1.5 pr-3 tabular-nums">
                      {cell}
                    </td>
                  )
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
